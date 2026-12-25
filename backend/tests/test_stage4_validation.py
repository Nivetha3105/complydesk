import io
from datetime import date, timedelta

import pytest

from app import create_app
from app.config import TestingConfig
from app.constants import APPLICATION_STATUS, ROLES
from app.extensions import db
from app.models import Document, DocumentFinding, User
from app.validation.extraction import extract_document_text
from app.validation.rules import load_document_rules


@pytest.fixture()
def app(tmp_path):
    class TempValidationConfig(TestingConfig):
        UPLOAD_FOLDER = str(tmp_path / "uploads")
        LLM_API_KEY = ""

    test_app = create_app(TempValidationConfig)
    with test_app.app_context():
        db.create_all()
        reviewer = User(
            id="usr-validation-reviewer",
            email="reviewer@validation.test",
            name="Validation Reviewer",
            role=ROLES.REVIEWER,
            is_active=True,
        )
        reviewer.set_password("password123")
        db.session.add(reviewer)
        db.session.commit()
        yield test_app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def _register_college(client, email="college@validation.test", institution="Northridge Institute of Technology"):
    response = client.post(
        "/api/auth/register",
        json={
            "institution_name": institution,
            "contact_person": "Validation Contact",
            "state": "Karnataka",
            "email": email,
            "password": "password123",
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    return payload, {"Authorization": f"Bearer {payload['token']}"}


def _create_application(client, headers):
    response = client.post("/api/applications", headers=headers, json={"type": "B.Tech Intake Revision"})
    assert response.status_code == 201
    return response.get_json()["application"]["id"]


def _upload_document(client, headers, application_id, document_type, name="document.pdf", contents=b"%PDF-1.4 fake"):
    response = client.post(
        f"/api/applications/{application_id}/documents",
        headers=headers,
        data={
            "document_type": document_type,
            "file": (io.BytesIO(contents), name),
        },
        content_type="multipart/form-data",
    )
    assert response.status_code == 201
    return response.get_json()["document"]["id"]


def _document_text(rule, institution_name, validity_date=None, document_date=None):
    document_date = document_date or date.today()
    validity_date = validity_date or (date.today() + timedelta(days=90))
    lines = []
    for field in rule["field_definitions"]:
        key = field["key"]
        alias = field["aliases"][0]
        if key == "institution_name":
            value = institution_name
        elif key in ("document_date", "issue_date", "registration_date", "sworn_date"):
            value = document_date.isoformat()
        elif key == "valid_until":
            value = validity_date.isoformat()
        else:
            value = f"sample {field['label'].lower()}"
        lines.append(f"{alias}: {value}")
    return "\n".join(lines)


def _set_extracted_text(app, document_id, text):
    with app.app_context():
        document = Document.query.filter_by(id=document_id).first()
        document.extracted_text = text
        db.session.commit()


def _reviewer_headers(client):
    response = client.post(
        "/api/auth/login",
        json={"email": "reviewer@validation.test", "password": "password123"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.get_json()['token']}"}


def _searchable_pdf(text):
    stream = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream",
    ]
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for index, content in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{index} 0 obj\n".encode() + content + b"\nendobj\n")
    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode())
    pdf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF".encode()
    )
    return bytes(pdf)


def test_pdfplumber_extracts_searchable_pdf_text(tmp_path):
    pdf_path = tmp_path / "searchable.pdf"
    pdf_path.write_bytes(_searchable_pdf("Completeness test text"))

    assert "Completeness test text" in extract_document_text(pdf_path, "application/pdf")


def test_complete_document_package_passes_and_revalidation_updates_findings(app, client):
    college, headers = _register_college(client)
    application_id = _create_application(client, headers)
    rules = load_document_rules()["documents"]
    uploaded_ids = []
    for rule in rules:
        document_id = _upload_document(client, headers, application_id, rule["document_type"])
        _set_extracted_text(app, document_id, _document_text(rule, college["user"]["institution_name"]))
        uploaded_ids.append(document_id)

    response = client.post(f"/api/applications/{application_id}/validate", headers=headers, json={})
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["passed"] is True
    assert payload["application"]["status"] == APPLICATION_STATUS.DRAFT
    assert len(payload["findings"]) == len(rules)
    assert {finding["result"] for finding in payload["findings"]} == {"Found"}

    submitted = client.post(f"/api/applications/{application_id}/submit", headers=headers, json={})
    assert submitted.get_json()["application"]["status"] == APPLICATION_STATUS.AI_VALIDATION

    rerun = client.post(f"/api/applications/{application_id}/validate", headers=headers, json={})
    assert rerun.status_code == 200
    assert len(rerun.get_json()["findings"]) == len(rules)
    assert client.get(f"/api/applications/{application_id}/findings", headers=headers).get_json()["items"]
    with app.app_context():
        assert DocumentFinding.query.filter_by(application_id=application_id).count() == len(rules)


def test_missing_required_document_is_saved_as_missing(client):
    _, headers = _register_college(client)
    application_id = _create_application(client, headers)
    submitted = client.post(f"/api/applications/{application_id}/submit", headers=headers, json={})
    assert submitted.get_json()["application"]["status"] == APPLICATION_STATUS.SUBMITTED

    response = client.post(f"/api/applications/{application_id}/validate", headers=headers, json={})
    assert response.status_code == 200
    findings = response.get_json()["findings"]
    assert response.get_json()["application"]["status"] == APPLICATION_STATUS.AI_VALIDATION
    assert len(findings) == len(load_document_rules()["documents"])
    assert all(finding["result"] == "Missing" for finding in findings)
    assert all(finding["document_id"] is None for finding in findings)


def test_expired_fire_certificate_is_a_mismatch(app, client):
    college, headers = _register_college(client)
    application_id = _create_application(client, headers)
    rule = next(
        rule for rule in load_document_rules()["documents"]
        if rule["document_type"] == "Fire Safety Certificate"
    )
    document_id = _upload_document(client, headers, application_id, rule["document_type"])
    _set_extracted_text(
        app,
        document_id,
        _document_text(rule, college["user"]["institution_name"], validity_date=date.today() - timedelta(days=1)),
    )

    response = client.post(f"/api/applications/{application_id}/validate", headers=headers, json={})
    finding = next(
        item for item in response.get_json()["findings"]
        if item["document_type"] == "Fire Safety Certificate"
    )
    assert response.status_code == 200
    assert finding["result"] == "Mismatch"
    assert "expired" in finding["explanation"].casefold()


def test_institution_name_mismatch_is_a_mismatch(app, client):
    college, headers = _register_college(client)
    application_id = _create_application(client, headers)
    rule = next(
        rule for rule in load_document_rules()["documents"]
        if rule["document_type"] == "Fire Safety Certificate"
    )
    document_id = _upload_document(client, headers, application_id, rule["document_type"])
    _set_extracted_text(app, document_id, _document_text(rule, "Unrelated Demo College"))

    response = client.post(f"/api/applications/{application_id}/validate", headers=headers, json={})
    finding = next(
        item for item in response.get_json()["findings"]
        if item["document_type"] == "Fire Safety Certificate"
    )
    assert response.status_code == 200
    assert finding["result"] == "Mismatch"
    assert "does not match" in finding["explanation"]


def test_empty_or_scanned_pdf_returns_missing_without_failing_validation(client):
    _, headers = _register_college(client)
    application_id = _create_application(client, headers)
    rule = next(
        rule for rule in load_document_rules()["documents"]
        if rule["document_type"] == "Fire Safety Certificate"
    )
    _upload_document(
        client,
        headers,
        application_id,
        rule["document_type"],
        contents=b"%PDF-1.4\n%%EOF",
    )

    response = client.post(f"/api/applications/{application_id}/validate", headers=headers, json={})
    assert response.status_code == 200
    finding = next(
        item for item in response.get_json()["findings"]
        if item["document_type"] == "Fire Safety Certificate"
    )
    assert finding["result"] == "Missing"
    assert "No readable text" in finding["explanation"]


def test_generated_finding_override_still_requires_a_reason(app, client):
    college, headers = _register_college(client)
    application_id = _create_application(client, headers)
    rule = next(
        rule for rule in load_document_rules()["documents"]
        if rule["document_type"] == "Fire Safety Certificate"
    )
    document_id = _upload_document(client, headers, application_id, rule["document_type"])
    _set_extracted_text(app, document_id, _document_text(rule, "Unrelated Demo College"))
    validation = client.post(f"/api/applications/{application_id}/validate", headers=headers, json={})
    finding_id = next(
        item["id"] for item in validation.get_json()["findings"]
        if item["document_type"] == "Fire Safety Certificate"
    )
    client.post(f"/api/applications/{application_id}/submit", headers=headers, json={})
    reviewer_headers = _reviewer_headers(client)

    short_reason = client.post(
        f"/api/reviewer/findings/{finding_id}/decision",
        headers=reviewer_headers,
        json={"decision": "overridden", "override_reason": "No"},
    )
    assert short_reason.status_code == 400
    assert short_reason.get_json()["code"] == "OVERRIDE_REASON_TOO_SHORT"

    valid_reason = client.post(
        f"/api/reviewer/findings/{finding_id}/decision",
        headers=reviewer_headers,
        json={"decision": "overridden", "override_reason": "Verified with issuing authority"},
    )
    assert valid_reason.status_code == 200
    assert valid_reason.get_json()["finding"]["reviewer_decision"] == "overridden"


def test_findings_are_scoped_to_college_owner(client):
    _, first_headers = _register_college(client, "first@validation.test", "First Demo College")
    _, second_headers = _register_college(client, "second@validation.test", "Second Demo College")
    application_id = _create_application(client, first_headers)

    forbidden = client.get(f"/api/applications/{application_id}/findings", headers=second_headers)
    assert forbidden.status_code == 403
