from datetime import timedelta

import pytest

from app import create_app
from app.config import TestingConfig
from app.constants import APPLICATION_STATUS, DEFICIENCY_STATUS, DOCUMENT_CHECK_RESULT, ROLES
from app.extensions import db
from app.models import AuditLog, DocumentFinding, Notification, User
from app.utils.time import utcnow


@pytest.fixture()
def app():
    test_app = create_app(TestingConfig)
    with test_app.app_context():
        db.create_all()
        rev = User(
            id="usr-rev-s3",
            email="rev@stage3.in",
            name="Stage3 Reviewer",
            role=ROLES.REVIEWER,
            is_active=True,
        )
        rev.set_password("password123")
        db.session.add(rev)
        db.session.commit()
        yield test_app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def _register_and_headers(client, email: str, inst_name: str):
    res = client.post(
        "/api/auth/register",
        json={
            "institution_name": inst_name,
            "contact_person": "Desk Contact",
            "state": "Karnataka",
            "email": email,
            "password": "password123",
        },
    )
    assert res.status_code == 201
    data = res.get_json()
    return data["user"], {"Authorization": f"Bearer {data['token']}"}


def _reviewer_headers(client):
    res = client.post("/api/auth/login", json={"email": "rev@stage3.in", "password": "password123"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.get_json()['token']}"}


def test_profile_and_password_and_preferences(client):
    _, h_col = _register_and_headers(client, "prof@test.in", "Profile College")

    prof = client.get("/api/profile", headers=h_col)
    assert prof.status_code == 200
    assert prof.get_json()["email"] == "prof@test.in"

    upd = client.patch("/api/profile", headers=h_col, json={"name": "Dr. Kavya Menon", "phone": "+91 99999 00001"})
    assert upd.status_code == 200
    assert upd.get_json()["name"] == "Dr. Kavya Menon"
    assert upd.get_json()["phone"] == "+91 99999 00001"

    prefs = client.put(
        "/api/profile/notification-preferences",
        headers=h_col,
        json={"in_app": True, "email": False, "types": {"Deadline": True, "Query": True, "Status": False}},
    )
    assert prefs.status_code == 200
    assert prefs.get_json()["email"] is False

    pwd = client.post(
        "/api/profile/change-password",
        headers=h_col,
        json={"current_password": "password123", "new_password": "StrongNewPassword!9"},
    )
    assert pwd.status_code == 200
    assert client.post("/api/auth/login", json={"email": "prof@test.in", "password": "StrongNewPassword!9"}).status_code == 200


def test_reviewer_assign_deficiency_query_approve_reject_and_notes(app, client):
    col_user, h_col = _register_and_headers(client, "col1@stage3.in", "Stage3 College")
    _, h_col2 = _register_and_headers(client, "col2@stage3.in", "Other Stage3 College")
    h_rev = _reviewer_headers(client)

    # College creates & submits application
    app_id = client.post("/api/applications", headers=h_col, json={"type": "B.Tech Intake Revision"}).get_json()[
        "application"
    ]["id"]
    client.post(f"/api/applications/{app_id}/submit", headers=h_col, json={})

    # College cannot access reviewer queue or assign
    assert client.get("/api/reviewer/queue", headers=h_col).status_code == 403
    assert client.post(f"/api/reviewer/applications/{app_id}/assign", headers=h_col, json={}).status_code == 403

    # Reviewer sees in queue and assigns to self -> Under Review
    q_res = client.get("/api/reviewer/queue", headers=h_rev)
    assert q_res.status_code == 200
    assert any(a["id"] == app_id for a in q_res.get_json()["items"])

    assign_res = client.post(f"/api/reviewer/applications/{app_id}/assign", headers=h_rev, json={})
    assert assign_res.status_code == 200
    assert assign_res.get_json()["application"]["status"] == APPLICATION_STATUS.UNDER_REVIEW

    # Reviewer adds a deficiency
    due_iso = (utcnow() + timedelta(days=5)).isoformat().replace("+00:00", "Z")
    def_res = client.post(
        f"/api/reviewer/applications/{app_id}/deficiencies",
        headers=h_rev,
        json={
            "title": "Fire NOC block B stamp missing",
            "document_name": "Fire Safety Certificate",
            "due_date": due_iso,
            "remarks": "Re-upload stamped copy",
        },
    )
    assert def_res.status_code == 201
    def_id = def_res.get_json()["deficiency"]["id"]

    # College 2 cannot submit fix for College 1's deficiency; College 1 can
    assert (
        client.post(
            f"/api/deficiencies/{def_id}/submit-fix",
            headers=h_col2,
            json={"resolution_note": "Trying unauthorized fix"},
        ).status_code
        == 403
    )
    fix_res = client.post(
        f"/api/deficiencies/{def_id}/submit-fix",
        headers=h_col,
        json={"resolution_note": "Uploaded municipal stamped NOC"},
    )
    assert fix_res.status_code == 200
    assert fix_res.get_json()["deficiency"]["status"] == DEFICIENCY_STATUS.FIX_SUBMITTED

    # College cannot close deficiency; reviewer can
    assert client.post(f"/api/deficiencies/{def_id}/close", headers=h_col, json={}).status_code == 403
    close_res = client.post(f"/api/deficiencies/{def_id}/close", headers=h_rev, json={"resolution_note": "Verified"})
    assert close_res.status_code == 200
    assert close_res.get_json()["deficiency"]["status"] == DEFICIENCY_STATUS.CLOSED

    # Reviewer raises query -> status moves to Query Raised and notifies college
    qry_res = client.post(
        f"/api/reviewer/applications/{app_id}/query",
        headers=h_rev,
        json={"message": "Clarify faculty PhD ratio for CSE"},
    )
    assert qry_res.status_code == 201
    assert qry_res.get_json()["application"]["status"] == APPLICATION_STATUS.QUERY_RAISED
    qry_id = qry_res.get_json()["query"]["id"]

    # College replies on thread, reviewer resolves
    reply_res = client.post(
        f"/api/applications/{app_id}/queries",
        headers=h_col,
        json={"message": "Updated faculty list attached"},
    )
    assert reply_res.status_code == 201
    assert client.patch(f"/api/queries/{qry_id}/resolve", headers=h_rev).status_code == 200

    # Notifications created for college, ownership enforced, mark read + mark all read work
    ntf_list = client.get("/api/notifications", headers=h_col).get_json()
    assert ntf_list["pagination"]["total"] >= 2
    first_ntf_id = ntf_list["items"][0]["id"]
    assert client.patch(f"/api/notifications/{first_ntf_id}/read", headers=h_col2).status_code == 403
    assert client.patch(f"/api/notifications/{first_ntf_id}/read", headers=h_col).status_code == 200
    assert client.post("/api/notifications/mark-all-read", headers=h_col).status_code == 200
    assert client.get("/api/notifications?unreadOnly=true", headers=h_col).get_json()["pagination"]["total"] == 0

    # Reviewer private notes hidden from college
    assert client.get(f"/api/reviewer/applications/{app_id}/notes", headers=h_col).status_code == 403
    note_res = client.post(
        f"/api/reviewer/applications/{app_id}/notes",
        headers=h_rev,
        json={"note": "Internal check: verify trust deed date"},
    )
    assert note_res.status_code == 201

    # Approve application
    app_ok = client.post(f"/api/reviewer/applications/{app_id}/approve", headers=h_rev, json={"reason": "All verified"})
    assert app_ok.status_code == 200
    assert app_ok.get_json()["application"]["status"] == APPLICATION_STATUS.APPROVED

    # Cannot reject already approved application
    bad_rej = client.post(
        f"/api/reviewer/applications/{app_id}/reject",
        headers=h_rev,
        json={"reason": "Too late"},
    )
    assert bad_rej.status_code == 400
    assert bad_rej.get_json()["code"] == "INVALID_STATUS_TRANSITION"

    with app.app_context():
        assert AuditLog.query.filter_by(target_id=app_id).count() >= 4
        assert Notification.query.filter_by(user_id=col_user["id"]).count() >= 2


def test_override_finding_requires_min_10_chars_reason(app, client):
    _, h_col = _register_and_headers(client, "col_fnd@stage3.in", "Finding College")
    h_rev = _reviewer_headers(client)
    app_id = client.post("/api/applications", headers=h_col, json={"type": "B.Tech Intake Revision"}).get_json()[
        "application"
    ]["id"]
    client.post(f"/api/applications/{app_id}/submit", headers=h_col, json={})

    with app.app_context():
        finding = DocumentFinding(
            id="fnd-test-01",
            application_id=app_id,
            document_type="Fire Safety Certificate",
            result=DOCUMENT_CHECK_RESULT.MISMATCH,
            confidence_score=64.0,
            explanation="Validity date mismatch in rule check.",
        )
        db.session.add(finding)
        db.session.commit()

    short_res = client.post(
        "/api/reviewer/findings/fnd-test-01/decision",
        headers=h_rev,
        json={"decision": "overridden", "override_reason": "too short"},
    )
    assert short_res.status_code == 400
    assert short_res.get_json()["code"] == "OVERRIDE_REASON_TOO_SHORT"

    ok_res = client.post(
        "/api/reviewer/findings/fnd-test-01/decision",
        headers=h_rev,
        json={"decision": "overridden", "override_reason": "Physical certificate verified with municipal portal"},
    )
    assert ok_res.status_code == 200
    assert ok_res.get_json()["finding"]["reviewer_decision"] == "overridden"
