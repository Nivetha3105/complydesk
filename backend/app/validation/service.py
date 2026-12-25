import uuid
from pathlib import Path

from flask import current_app

from ..constants import APPLICATION_STATUS
from ..extensions import db
from ..models.document import DocumentFinding
from ..services.status_machine import transition_application_status
from ..utils.errors import ApiError
from .engine import evaluate_document_text
from .explainer import explain_result
from .extraction import extract_document_text
from .rules import load_document_rules


def _normalized_type(value: str) -> str:
    return " ".join(value.casefold().split())


def _finding_key(document_id, document_type):
    return document_id, _normalized_type(document_type)


def _get_or_create_finding(existing, application_id, document_id, document_type):
    key = _finding_key(document_id, document_type)
    finding = existing.pop(key, None)
    if finding:
        return finding
    return DocumentFinding(
        id=f"fnd-{uuid.uuid4().hex[:10]}",
        application_id=application_id,
        document_id=document_id,
        document_type=document_type,
    )


def _update_finding(finding, result, explanation):
    if finding.result and finding.result != result["result"]:
        finding.reviewer_decision = None
        finding.override_reason = None
        finding.reviewed_by_id = None
        finding.reviewed_at = None
    finding.result = result["result"]
    finding.confidence_score = result["confidence_score"]
    finding.explanation = explanation
    finding.matched_fields = result["matched_fields"]
    finding.missing_fields = result["missing_fields"]


def run_application_validation(application, actor):
    rules = load_document_rules()
    document_rules = rules["documents"]
    documents_by_type = {}
    for document in application.documents:
        documents_by_type.setdefault(_normalized_type(document.document_type), []).append(document)

    existing = {}
    for finding in DocumentFinding.query.filter_by(application_id=application.id).all():
        key = _finding_key(finding.document_id, finding.document_type)
        if key in existing:
            db.session.delete(finding)
        else:
            existing[key] = finding

    findings = []
    for rule in document_rules:
        document_type = rule["document_type"]
        documents = documents_by_type.get(_normalized_type(document_type), [])
        if not documents:
            if not rule.get("is_required", True):
                continue
            finding = _get_or_create_finding(existing, application.id, None, document_type)
            result = {
                "result": "Missing",
                "confidence_score": 100,
                "matched_fields": [],
                "missing_fields": [
                    {"key": field["key"], "label": field["label"]}
                    for field in rule.get("field_definitions", [])
                ],
                "explanation_facts": ["Required document was not uploaded."],
            }
            _update_finding(finding, result, explain_result(result, document_type, current_app.config))
            db.session.add(finding)
            findings.append(finding)
            continue

        for document in documents:
            if document.extracted_text is None:
                document_path = Path(current_app.config["UPLOAD_FOLDER"]) / document.stored_name
                if not document_path.is_file():
                    raise ApiError(
                        "Stored document file is missing",
                        status=404,
                        code="FILE_MISSING",
                        details={"document_id": document.id},
                    )
                document.extracted_text = extract_document_text(document_path, document.mime_type)
            result = evaluate_document_text(
                rule,
                document.extracted_text or "",
                application.institution.name if application.institution else "",
            )
            finding = _get_or_create_finding(existing, application.id, document.id, document_type)
            _update_finding(finding, result, explain_result(result, document_type, current_app.config))
            db.session.add(finding)
            findings.append(finding)

    for stale_finding in existing.values():
        db.session.delete(stale_finding)

    if application.status == APPLICATION_STATUS.SUBMITTED:
        transition_application_status(
            application,
            APPLICATION_STATUS.AI_VALIDATION,
            actor=actor,
            reason="Completeness and consistency checks completed",
        )

    db.session.flush()
    passed = bool(findings) and all(finding.result == "Found" for finding in findings)
    return findings, passed
