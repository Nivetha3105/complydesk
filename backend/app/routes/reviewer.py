import uuid

from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from ..constants import APPLICATION_STATUS, DEFICIENCY_STATUS, NOTIFICATION_TYPE, ROLES
from ..extensions import db
from ..models.application import Application
from ..models.document import Document, DocumentFinding
from ..models.institution import Institution
from ..models.user import User
from ..models.workflow import Deficiency, ReviewerNote
from ..schemas.applications import serialize_application, serialize_deficiency
from ..schemas.workflow import (
    AddDeficiencySchema,
    ApproveApplicationSchema,
    AssignReviewerSchema,
    CreateQuerySchema,
    FindingDecisionSchema,
    RejectApplicationSchema,
    ReviewerNoteSchema,
)
from ..services.notifications import create_notification
from ..services.queries import create_query_message, serialize_query
from ..services.status_machine import serialize_status_history, transition_application_status
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError
from ..utils.pagination import paginate_query, parse_pagination_args
from ..utils.time import to_iso_utc, utcnow

reviewer_bp = Blueprint("reviewer", __name__, url_prefix="/reviewer")

_assign_schema = AssignReviewerSchema()
_finding_decision_schema = FindingDecisionSchema()
_add_deficiency_schema = AddDeficiencySchema()
_create_query_schema = CreateQuerySchema()
_approve_schema = ApproveApplicationSchema()
_reject_schema = RejectApplicationSchema()
_note_schema = ReviewerNoteSchema()


def _get_reviewable_application(app_id: str) -> Application:
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec or app_rec.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    return app_rec


def serialize_finding(finding: DocumentFinding) -> dict:
    matched_fields = finding.matched_fields or []
    missing_fields = finding.missing_fields or []

    def field_value(*keys):
        return next(
            (
                field.get("value")
                for field in matched_fields
                if isinstance(field, dict) and field.get("key") in keys
            ),
            None,
        )

    signature_keys = {"signature", "principal_signature"}
    has_signature = any(
        isinstance(field, dict) and field.get("key") in signature_keys
        for field in matched_fields
    )
    signature_missing = any(
        isinstance(field, dict) and field.get("key") in signature_keys
        for field in missing_fields
    )
    return {
        "id": finding.id,
        "application_id": finding.application_id,
        "document_id": finding.document_id,
        "document_type": finding.document_type,
        "result": finding.result,
        "confidence_score": finding.confidence_score,
        "explanation": finding.explanation,
        "matched_fields": matched_fields,
        "missing_fields": missing_fields,
        "extracted_fields": {
            "name": field_value("institution_name"),
            "date": field_value("document_date", "issue_date", "registration_date", "sworn_date", "valid_until"),
            "signature_present": True if has_signature else False if signature_missing else None,
        },
        "reviewer_decision": finding.reviewer_decision,
        "override_reason": finding.override_reason,
        "reviewed_by_id": finding.reviewed_by_id,
        "reviewed_at": to_iso_utc(finding.reviewed_at),
    }


def serialize_reviewer_note(note: ReviewerNote) -> dict:
    return {
        "id": note.id,
        "application_id": note.application_id,
        "reviewer_id": note.reviewer_id,
        "reviewer_name": note.reviewer.name if note.reviewer else "",
        "note": note.note,
        "created_at": to_iso_utc(note.created_at),
        "updated_at": to_iso_utc(note.updated_at),
    }


@reviewer_bp.get("/queue")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def review_queue():
    user = get_current_user_record()
    query = Application.query.join(Institution, Application.institution_id == Institution.id).filter(
        Application.status != APPLICATION_STATUS.DRAFT
    )

    status_filter = request.args.get("status", "").strip()
    if status_filter:
        query = query.filter(Application.status == status_filter)
    else:
        query = query.filter(
            Application.status.in_(
                [
                    APPLICATION_STATUS.SUBMITTED,
                    APPLICATION_STATUS.AI_VALIDATION,
                    APPLICATION_STATUS.UNDER_REVIEW,
                    APPLICATION_STATUS.QUERY_RAISED,
                ]
            )
        )

    risk_filter = request.args.get("risk", "").strip()
    if risk_filter:
        query = query.filter(Application.risk == risk_filter)

    if request.args.get("assigned_to_me", "").strip().lower() in ("true", "1"):
        query = query.filter(Application.reviewer_id == user.id)
    if request.args.get("unassigned", "").strip().lower() in ("true", "1"):
        query = query.filter(Application.reviewer_id.is_(None))

    search = request.args.get("search", "").strip()
    if search:
        like = f"%{search}%"
        query = query.filter(
            or_(
                Application.id.ilike(like),
                Application.type.ilike(like),
                Institution.name.ilike(like),
                Institution.state.ilike(like),
            )
        )

    sort_param = request.args.get("sort", "deadline_at").strip()
    desc = sort_param.startswith("-")
    field = sort_param[1:] if desc else sort_param
    sort_col = {
        "deadline_at": Application.deadline_at,
        "submitted_at": Application.submitted_at,
        "risk": Application.risk,
        "status": Application.status,
    }.get(field, Application.deadline_at)
    query = query.order_by(sort_col.desc() if desc else sort_col.asc())

    page, page_size = parse_pagination_args(request.args)
    return jsonify(paginate_query(query, page, page_size, serialize_application)), 200


@reviewer_bp.post("/applications/<string:app_id>/assign")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def assign_application(app_id: str):
    user = get_current_user_record()
    app_rec = _get_reviewable_application(app_id)

    payload = _assign_schema.load(request.get_json(silent=True) or {})
    target_reviewer_id = payload.get("reviewer_id") or user.id

    reviewer = User.query.filter_by(id=target_reviewer_id).first()
    if not reviewer or reviewer.role not in (ROLES.REVIEWER, ROLES.ADMIN) or not reviewer.is_active:
        raise ApiError("Target reviewer user not found or ineligible", status=404, code="REVIEWER_NOT_FOUND")

    before = {"reviewer_id": app_rec.reviewer_id, "status": app_rec.status}
    app_rec.reviewer_id = reviewer.id

    if app_rec.status in (APPLICATION_STATUS.SUBMITTED, APPLICATION_STATUS.AI_VALIDATION):
        transition_application_status(
            app_rec,
            APPLICATION_STATUS.UNDER_REVIEW,
            actor=user,
            reason=f"Assigned to reviewer {reviewer.name}",
        )

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="application.assigned",
        target_type="application",
        target_id=app_rec.id,
        before_state=before,
        after_state={"reviewer_id": app_rec.reviewer_id, "status": app_rec.status},
    )
    db.session.commit()
    return jsonify({"application": serialize_application(app_rec)}), 200


@reviewer_bp.post("/findings/<string:finding_id>/decision")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def decide_finding(finding_id: str):
    user = get_current_user_record()
    finding = DocumentFinding.query.filter_by(id=finding_id).first()
    if not finding:
        raise ApiError("Finding not found", status=404, code="NOT_FOUND")
    if not finding.application or finding.application.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Finding not found", status=404, code="NOT_FOUND")

    payload = _finding_decision_schema.load(request.get_json(silent=True) or {})
    decision = payload["decision"]
    override_reason = (payload.get("override_reason") or "").strip()

    if decision == "overridden" and len(override_reason) < 10:
        raise ApiError(
            "Override reason must be at least 10 characters",
            status=400,
            code="OVERRIDE_REASON_TOO_SHORT",
            details={"override_reason": "Minimum 10 characters required"},
        )

    before = {
        "reviewer_decision": finding.reviewer_decision,
        "override_reason": finding.override_reason,
    }
    finding.reviewer_decision = decision
    finding.override_reason = override_reason if decision == "overridden" else None
    finding.reviewed_by_id = user.id
    finding.reviewed_at = utcnow()

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action=f"finding.{decision}",
        target_type="document_finding",
        target_id=finding.id,
        before_state=before,
        after_state={
            "reviewer_decision": finding.reviewer_decision,
            "override_reason": finding.override_reason,
        },
    )
    db.session.commit()
    return jsonify({"finding": serialize_finding(finding)}), 200


@reviewer_bp.post("/applications/<string:app_id>/deficiencies")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def add_deficiency(app_id: str):
    user = get_current_user_record()
    app_rec = _get_reviewable_application(app_id)

    payload = _add_deficiency_schema.load(request.get_json(silent=True) or {})
    doc_id = payload.get("document_id")
    if doc_id:
        doc = Document.query.filter_by(id=doc_id, application_id=app_rec.id).first()
        if not doc:
            raise ApiError("Document not found for this application", status=404, code="DOCUMENT_NOT_FOUND")

    def_rec = Deficiency(
        id=f"DEF-{utcnow().year}-{uuid.uuid4().hex[:6].upper()}",
        application_id=app_rec.id,
        document_id=doc_id,
        raised_by_id=user.id,
        title=payload["title"].strip(),
        document_name=payload["document_name"].strip(),
        status=DEFICIENCY_STATUS.OPEN,
        due_date=payload["due_date"],
        remarks=(payload.get("remarks") or "").strip(),
    )
    db.session.add(def_rec)
    db.session.flush()

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="deficiency.created",
        target_type="deficiency",
        target_id=def_rec.id,
        before_state=None,
        after_state={
            "application_id": app_rec.id,
            "title": def_rec.title,
            "document_name": def_rec.document_name,
            "status": def_rec.status,
        },
    )

    create_notification(
        user_id=app_rec.college_user_id,
        ntype=NOTIFICATION_TYPE.DEADLINE,
        title=f"New deficiency raised on {app_rec.id}",
        message=f"{def_rec.document_name}: {def_rec.title}",
        target_type="deficiency",
        application_id=app_rec.id,
        deficiency_id=def_rec.id,
    )

    db.session.commit()
    return jsonify({"deficiency": serialize_deficiency(def_rec)}), 201


@reviewer_bp.post("/applications/<string:app_id>/query")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def raise_application_query(app_id: str):
    user = get_current_user_record()
    app_rec = _get_reviewable_application(app_id)

    payload = _create_query_schema.load(request.get_json(silent=True) or {})
    qry = create_query_message(
        application=app_rec,
        actor=user,
        message=payload["message"],
        deficiency_id=payload.get("deficiency_id"),
    )
    db.session.commit()
    return jsonify({"query": serialize_query(qry), "application": serialize_application(app_rec)}), 201


@reviewer_bp.post("/applications/<string:app_id>/approve")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def approve_application(app_id: str):
    user = get_current_user_record()
    app_rec = _get_reviewable_application(app_id)

    payload = _approve_schema.load(request.get_json(silent=True) or {})
    history = transition_application_status(
        app_rec,
        APPLICATION_STATUS.APPROVED,
        actor=user,
        reason=payload.get("reason") or "Approved after review",
    )

    create_notification(
        user_id=app_rec.college_user_id,
        ntype=NOTIFICATION_TYPE.STATUS,
        title=f"{app_rec.id} approved",
        message=f"Application {app_rec.id} ({app_rec.type}) has been approved.",
        target_type="application",
        application_id=app_rec.id,
    )
    db.session.commit()
    return (
        jsonify(
            {
                "application": serialize_application(app_rec),
                "history_entry": serialize_status_history(history),
            }
        ),
        200,
    )


@reviewer_bp.post("/applications/<string:app_id>/reject")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def reject_application(app_id: str):
    user = get_current_user_record()
    app_rec = _get_reviewable_application(app_id)

    payload = _reject_schema.load(request.get_json(silent=True) or {})
    history = transition_application_status(
        app_rec,
        APPLICATION_STATUS.REJECTED,
        actor=user,
        reason=payload["reason"],
    )

    create_notification(
        user_id=app_rec.college_user_id,
        ntype=NOTIFICATION_TYPE.STATUS,
        title=f"{app_rec.id} rejected",
        message=f"Application {app_rec.id} was rejected: {payload['reason']}",
        target_type="application",
        application_id=app_rec.id,
    )
    db.session.commit()
    return (
        jsonify(
            {
                "application": serialize_application(app_rec),
                "history_entry": serialize_status_history(history),
            }
        ),
        200,
    )


@reviewer_bp.get("/applications/<string:app_id>/notes")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def list_reviewer_notes(app_id: str):
    app_rec = _get_reviewable_application(app_id)

    notes = (
        ReviewerNote.query.filter_by(application_id=app_id)
        .order_by(ReviewerNote.created_at.desc())
        .all()
    )
    return jsonify({"items": [serialize_reviewer_note(n) for n in notes]}), 200


@reviewer_bp.post("/applications/<string:app_id>/notes")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def add_reviewer_note(app_id: str):
    user = get_current_user_record()
    app_rec = _get_reviewable_application(app_id)

    payload = _note_schema.load(request.get_json(silent=True) or {})
    note = ReviewerNote(
        id=f"note-{uuid.uuid4().hex[:10]}",
        application_id=app_rec.id,
        reviewer_id=user.id,
        note=payload["note"].strip(),
    )
    db.session.add(note)
    db.session.flush()

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="reviewer_note.created",
        target_type="reviewer_note",
        target_id=note.id,
        before_state=None,
        after_state={"application_id": app_rec.id},
    )
    db.session.commit()
    return jsonify({"note": serialize_reviewer_note(note)}), 201


@reviewer_bp.patch("/notes/<string:note_id>")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def update_reviewer_note(note_id: str):
    user = get_current_user_record()
    note = ReviewerNote.query.filter_by(id=note_id).first()
    if not note:
        raise ApiError("Reviewer note not found", status=404, code="NOT_FOUND")
    if not note.application or note.application.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Reviewer note not found", status=404, code="NOT_FOUND")
    if user.role == ROLES.REVIEWER and note.reviewer_id != user.id:
        raise ApiError("Not authorized", status=403, code="FORBIDDEN")

    payload = _note_schema.load(request.get_json(silent=True) or {})
    before = {"note": note.note}
    note.note = payload["note"].strip()
    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="reviewer_note.updated",
        target_type="reviewer_note",
        target_id=note.id,
        before_state=before,
        after_state={"note": note.note},
    )
    db.session.commit()
    return jsonify({"note": serialize_reviewer_note(note)}), 200
