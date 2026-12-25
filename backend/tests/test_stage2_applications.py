import io
from pathlib import Path

import pytest

from app import create_app
from app.config import TestingConfig
from app.constants import APPLICATION_STATUS, ROLES
from app.extensions import db
from app.models import Application, ApplicationStatusHistory, AuditLog, Document, User
from app.services.status_machine import transition_application_status
from app.utils.errors import ApiError


@pytest.fixture()
def app(tmp_path):
    class TempUploadTestConfig(TestingConfig):
        UPLOAD_FOLDER = str(tmp_path / "uploads")

    test_app = create_app(TempUploadTestConfig)
    with test_app.app_context():
        db.create_all()
        yield test_app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def _register_college(client, idx: int):
    res = client.post(
        "/api/auth/register",
        json={
            "institution_name": f"Demo College {idx}",
            "contact_person": f"Principal {idx}",
            "state": "Karnataka" if idx == 1 else "Maharashtra",
            "email": f"college{idx}@test.edu.in",
            "password": "password123",
        },
    )
    assert res.status_code == 201
    return res.get_json()


def _create_reviewer(app):
    with app.app_context():
        rev = User(
            id="usr-rev-test",
            email="rev@test.in",
            name="Test Reviewer",
            role=ROLES.REVIEWER,
            is_active=True,
        )
        rev.set_password("password123")
        db.session.add(rev)
        db.session.commit()


def test_create_draft_edit_submit_and_history(client):
    col1 = _register_college(client, 1)
    headers = {"Authorization": f"Bearer {col1['token']}"}

    create_res = client.post(
        "/api/applications",
        headers=headers,
        json={"type": "B.Tech Intake Revision", "academic_year": "2026-27"},
    )
    assert create_res.status_code == 201
    app_id = create_res.get_json()["application"]["id"]
    assert create_res.get_json()["application"]["status"] == APPLICATION_STATUS.DRAFT

    patch_res = client.patch(
        f"/api/applications/{app_id}",
        headers=headers,
        json={"type": "Extension of Approval"},
    )
    assert patch_res.status_code == 200
    assert patch_res.get_json()["application"]["type"] == "Extension of Approval"

    submit_res = client.post(f"/api/applications/{app_id}/submit", headers=headers, json={})
    assert submit_res.status_code == 200
    assert submit_res.get_json()["application"]["status"] == APPLICATION_STATUS.SUBMITTED

    # Cannot edit once submitted
    patch_after = client.patch(
        f"/api/applications/{app_id}",
        headers=headers,
        json={"type": "Changed"},
    )
    assert patch_after.status_code == 400
    assert patch_after.get_json()["code"] == "DRAFT_ONLY"

    hist_res = client.get(f"/api/applications/{app_id}/history", headers=headers)
    assert hist_res.status_code == 200
    history = hist_res.get_json()["items"]
    assert len(history) == 2
    assert history[0]["to_status"] == APPLICATION_STATUS.DRAFT
    assert history[1]["from_status"] == APPLICATION_STATUS.DRAFT
    assert history[1]["to_status"] == APPLICATION_STATUS.SUBMITTED


def test_withdraw_draft_only_for_owner(client, app):
    col1 = _register_college(client, 1)
    col2 = _register_college(client, 2)
    h1 = {"Authorization": f"Bearer {col1['token']}"}
    h2 = {"Authorization": f"Bearer {col2['token']}"}
    app_id = client.post(
        "/api/applications",
        headers=h1,
        json={"type": "B.Tech Intake Revision"},
    ).get_json()["application"]["id"]
    uploaded = client.post(
        f"/api/applications/{app_id}/documents",
        headers=h1,
        data={
            "document_type": "Supporting Document",
            "file": (io.BytesIO(b"%PDF-1.4 draft attachment"), "draft.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert uploaded.status_code == 201
    with app.app_context():
        document = Document.query.filter_by(id=uploaded.get_json()["document"]["id"]).first()
        stored_path = Path(app.config["UPLOAD_FOLDER"]) / document.stored_name
        assert stored_path.exists()

    forbidden = client.delete(f"/api/applications/{app_id}", headers=h2)
    assert forbidden.status_code == 403

    withdrawn = client.delete(f"/api/applications/{app_id}", headers=h1)
    assert withdrawn.status_code == 200
    assert withdrawn.get_json() == {"ok": True, "id": app_id}
    assert not stored_path.exists()
    assert client.get(f"/api/applications/{app_id}", headers=h1).status_code == 404


def test_withdraw_rejects_submitted_application(client):
    result = _register_college(client, 1)
    headers = {"Authorization": f"Bearer {result['token']}"}
    app_id = client.post(
        "/api/applications",
        headers=headers,
        json={"type": "B.Tech Intake Revision"},
    ).get_json()["application"]["id"]
    client.post(f"/api/applications/{app_id}/submit", headers=headers, json={})

    response = client.delete(f"/api/applications/{app_id}", headers=headers)
    assert response.status_code == 400
    assert response.get_json()["code"] == "DRAFT_ONLY"


def test_ownership_isolation_and_list_filters(client, app):
    col1 = _register_college(client, 1)
    col2 = _register_college(client, 2)
    _create_reviewer(app)

    h1 = {"Authorization": f"Bearer {col1['token']}"}
    h2 = {"Authorization": f"Bearer {col2['token']}"}

    app1_id = client.post("/api/applications", headers=h1, json={"type": "B.Tech Intake Revision"}).get_json()[
        "application"
    ]["id"]
    app2_id = client.post("/api/applications", headers=h2, json={"type": "Diploma Course Addition"}).get_json()[
        "application"
    ]["id"]
    client.post(f"/api/applications/{app2_id}/submit", headers=h2, json={})

    # College 1 sees only its own application
    list1 = client.get("/api/applications?page=1&page_size=10", headers=h1).get_json()
    assert list1["pagination"]["total"] == 1
    assert list1["items"][0]["id"] == app1_id

    # College 1 cannot read College 2 detail
    forbidden_res = client.get(f"/api/applications/{app2_id}", headers=h1)
    assert forbidden_res.status_code == 403

    # Reviewer sees all applications and can filter by search
    rev_login = client.post("/api/auth/login", json={"email": "rev@test.in", "password": "password123"}).get_json()
    h_rev = {"Authorization": f"Bearer {rev_login['token']}"}

    rev_list = client.get("/api/applications?search=Diploma&page=1&page_size=5", headers=h_rev).get_json()
    assert rev_list["pagination"]["total"] == 1
    assert rev_list["items"][0]["id"] == app2_id

    search_res = client.get("/api/search?q=Demo%20College%202", headers=h_rev).get_json()
    assert any(a["id"] == app2_id for a in search_res["applications"])
    assert all(a["id"] != app1_id for a in search_res["applications"])


def test_upload_validation_and_download_ownership(client):
    col1 = _register_college(client, 1)
    col2 = _register_college(client, 2)
    h1 = {"Authorization": f"Bearer {col1['token']}"}
    h2 = {"Authorization": f"Bearer {col2['token']}"}

    app1_id = client.post("/api/applications", headers=h1, json={"type": "B.Tech Intake Revision"}).get_json()[
        "application"
    ]["id"]

    # Invalid extension rejected
    bad_res = client.post(
        "/api/uploads",
        headers=h1,
        data={
            "application_id": app1_id,
            "document_type": "Fire Safety Certificate",
            "file": (io.BytesIO(b"malware"), "script.exe"),
        },
        content_type="multipart/form-data",
    )
    assert bad_res.status_code == 400
    assert bad_res.get_json()["code"] == "INVALID_FILE_TYPE"

    # Valid PDF upload succeeds
    up_res = client.post(
        "/api/uploads",
        headers=h1,
        data={
            "application_id": app1_id,
            "document_type": "Fire Safety Certificate",
            "file": (io.BytesIO(b"%PDF-1.4 sample content"), "fire_noc.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert up_res.status_code == 201
    doc = up_res.get_json()["document"]
    assert doc["file_name"] == "fire_noc.pdf"
    doc_id = doc["id"]

    # College 2 cannot download College 1 document
    dl_forbidden = client.get(f"/api/documents/{doc_id}/download", headers=h2)
    assert dl_forbidden.status_code == 403

    # College 1 downloads its own document
    dl_ok = client.get(f"/api/documents/{doc_id}/download", headers=h1)
    assert dl_ok.status_code == 200
    assert dl_ok.data == b"%PDF-1.4 sample content"


def test_state_machine_rejects_invalid_and_requires_reason_on_reject(app, client):
    col1 = _register_college(client, 1)
    h1 = {"Authorization": f"Bearer {col1['token']}"}
    app_id = client.post("/api/applications", headers=h1, json={"type": "B.Tech Intake Revision"}).get_json()[
        "application"
    ]["id"]

    with app.app_context():
        app_rec = Application.query.filter_by(id=app_id).first()
        actor = User.query.filter_by(id=col1["user"]["id"]).first()

        # Draft -> Approved is invalid
        with pytest.raises(ApiError) as exc_info:
            transition_application_status(app_rec, APPLICATION_STATUS.APPROVED, actor=actor)
        assert exc_info.value.code == "INVALID_STATUS_TRANSITION"

        # Valid transitions: Draft -> Submitted -> Under Review
        transition_application_status(app_rec, APPLICATION_STATUS.SUBMITTED, actor=actor, reason="Submitted")
        transition_application_status(app_rec, APPLICATION_STATUS.UNDER_REVIEW, actor=actor, reason="Assigned")

        # Reject without reason fails
        with pytest.raises(ApiError) as reject_err:
            transition_application_status(app_rec, APPLICATION_STATUS.REJECTED, actor=actor, reason="  ")
        assert reject_err.value.code == "REJECTION_REASON_REQUIRED"

        # Reject with reason succeeds and writes history + audit log
        transition_application_status(
            app_rec,
            APPLICATION_STATUS.REJECTED,
            actor=actor,
            reason="Missing statutory fire clearance",
        )
        db.session.commit()

        assert app_rec.rejection_reason == "Missing statutory fire clearance"
        assert ApplicationStatusHistory.query.filter_by(application_id=app_id).count() == 4
        assert AuditLog.query.filter_by(target_id=app_id, action="application.status_changed").count() == 3
