from datetime import timedelta

import pytest

from app import create_app
from app.config import TestingConfig
from app.constants import APPLICATION_STATUS, DEFICIENCY_STATUS, ROLES
from app.extensions import db
from app.jobs.scheduler import run_all_scheduled_jobs
from app.models import AlertRule, Application, Deficiency, Institution, Notification, SentAlert, User
from app.models.application import ApplicationStatusHistory
from app.utils.time import utcnow


@pytest.fixture()
def app():
    test_app = create_app(TestingConfig)
    with test_app.app_context():
        db.create_all()

        adm = User(id="usr-adm-s4", email="adm@s4.in", name="Admin S4", role=ROLES.ADMIN, is_active=True)
        adm.set_password("password123")
        rev = User(id="usr-rev-s4", email="rev@s4.in", name="Reviewer S4", role=ROLES.REVIEWER, is_active=True)
        rev.set_password("password123")
        inst = Institution(
            id="inst-s4",
            name="Stage4 Demo College",
            code="CD-S4-01",
            state="Karnataka",
            contact_person="Dean S4",
            contact_email="col@s4.in",
        )
        col = User(
            id="usr-col-s4",
            email="col@s4.in",
            name="Dean S4",
            role=ROLES.COLLEGE,
            institution_id="inst-s4",
            state="Karnataka",
            is_active=True,
        )
        col.set_password("password123")

        db.session.add_all([adm, rev, inst, col])
        db.session.flush()

        app_rec = Application(
            id="APP-2026-9001",
            institution_id="inst-s4",
            college_user_id="usr-col-s4",
            reviewer_id="usr-rev-s4",
            type="B.Tech Intake Revision",
            status=APPLICATION_STATUS.UNDER_REVIEW,
            risk="high",
        )
        db.session.add(app_rec)
        db.session.flush()

        now = utcnow()
        # One expired Open deficiency (should become Overdue) and one upcoming Open deficiency (due in 3 days)
        d_expired = Deficiency(
            id="DEF-S4-EXPIRED",
            application_id="APP-2026-9001",
            title="Expired Fire NOC",
            document_name="Fire Safety Certificate",
            status=DEFICIENCY_STATUS.OPEN,
            due_date=now - timedelta(days=2),
        )
        d_upcoming = Deficiency(
            id="DEF-S4-SOON",
            application_id="APP-2026-9001",
            title="Upcoming Faculty List",
            document_name="Faculty List",
            status=DEFICIENCY_STATUS.OPEN,
            due_date=now + timedelta(days=3),
        )
        r_upcoming = AlertRule(
            id="rule-s4-upcoming",
            name="7-day Upcoming Rule",
            trigger_type="deadline_upcoming",
            days_before_due=7,
            channels=["in_app"],
            target_role=ROLES.COLLEGE,
            is_active=True,
        )
        r_overdue = AlertRule(
            id="rule-s4-overdue",
            name="Overdue Admin Rule",
            trigger_type="overdue",
            days_before_due=0,
            channels=["in_app"],
            target_role=ROLES.ADMIN,
            is_active=True,
        )
        db.session.add_all([d_expired, d_upcoming, r_upcoming, r_overdue])
        db.session.commit()
        yield test_app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def _login_headers(client, email):
    res = client.post("/api/auth/login", json={"email": email, "password": "password123"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.get_json()['token']}"}


def test_admin_endpoints_enforce_admin_role(client):
    h_col = _login_headers(client, "col@s4.in")
    h_rev = _login_headers(client, "rev@s4.in")

    assert client.get("/api/admin/stats", headers=h_col).status_code == 403
    assert client.get("/api/admin/stats", headers=h_rev).status_code == 403
    assert client.get("/api/admin/users", headers=h_rev).status_code == 403


def test_reviewer_endpoints_exclude_draft_applications(client):
    h_col = _login_headers(client, "col@s4.in")
    h_rev = _login_headers(client, "rev@s4.in")
    created = client.post(
        "/api/applications",
        headers=h_col,
        json={"type": "Draft application"},
    )
    app_id = created.get_json()["application"]["id"]

    queue = client.get("/api/reviewer/queue?status=Draft", headers=h_rev)
    assert queue.status_code == 200
    assert queue.get_json()["pagination"]["total"] == 0
    assert client.get(f"/api/applications/{app_id}", headers=h_rev).status_code == 404
    assert client.get(f"/api/reviewer/applications/{app_id}/notes", headers=h_rev).status_code == 404
    assert client.post(f"/api/reviewer/applications/{app_id}/assign", headers=h_rev, json={}).status_code == 404


def test_reviewer_queue_can_select_next_unassigned_application(client, app):
    with app.app_context():
        db.session.add(Application(
            id="APP-2026-9002",
            institution_id="inst-s4",
            college_user_id="usr-col-s4",
            type="Unassigned application",
            status=APPLICATION_STATUS.SUBMITTED,
        ))
        db.session.commit()

    h_rev = _login_headers(client, "rev@s4.in")
    response = client.get("/api/reviewer/queue?unassigned=true&page_size=1", headers=h_rev)

    assert response.status_code == 200
    assert response.get_json()["pagination"]["total"] == 1
    assert response.get_json()["items"][0]["id"] == "APP-2026-9002"


def test_admin_email_reminder_skips_unconfigured_smtp_and_keeps_in_app(client, app):
    app.config["SMTP_HOST"] = ""
    app.config["SMTP_FROM_ADDRESS"] = ""
    h_adm = _login_headers(client, "adm@s4.in")

    response = client.post(
        "/api/admin/reminders",
        headers=h_adm,
        json={
            "institution_id": "inst-s4",
            "message": "Review {college} deadline {deadline} ({days_left} days).",
            "channels": ["in_app", "email"],
        },
    )
    assert response.status_code == 200
    assert response.get_json()["email_skipped"] is True
    assert response.get_json()["sent_count"] == 1
    assert Notification.query.count() == 1
    assert "Stage4 Demo College" in Notification.query.first().message


def test_admin_college_details_include_applications_deficiencies_and_timeline(client, app):
    with app.app_context():
        db.session.add(ApplicationStatusHistory(
            application_id="APP-2026-9001",
            from_status=APPLICATION_STATUS.SUBMITTED,
            to_status=APPLICATION_STATUS.UNDER_REVIEW,
            changed_by_id="usr-rev-s4",
            reason="Review started",
        ))
        db.session.commit()

    h_adm = _login_headers(client, "adm@s4.in")
    response = client.get("/api/admin/institutions/inst-s4", headers=h_adm)

    assert response.status_code == 200
    payload = response.get_json()
    assert [item["id"] for item in payload["applications"]] == ["APP-2026-9001"]
    assert {item["id"] for item in payload["deficiencies"]} == {"DEF-S4-EXPIRED", "DEF-S4-SOON"}
    assert payload["timeline"][0]["to_status"] == APPLICATION_STATUS.UNDER_REVIEW


def test_admin_dashboard_crud_users_audit_and_reports(client):
    h_adm = _login_headers(client, "adm@s4.in")

    stats = client.get("/api/admin/stats", headers=h_adm)
    assert stats.status_code == 200
    assert stats.get_json()["institutions_total"] == 1
    assert stats.get_json()["applications_total"] == 1

    heatmap = client.get("/api/admin/risk-heatmap", headers=h_adm)
    assert heatmap.status_code == 200
    assert heatmap.get_json()["items"][0]["state"] == "Karnataka"

    comp = client.get("/api/admin/compliance?search=Stage4", headers=h_adm)
    assert comp.status_code == 200
    assert comp.get_json()["items"][0]["institution_name"] == "Stage4 Demo College"

    rem = client.post("/api/admin/reminders", headers=h_adm, json={"message": "Submit pending Fire NOC"})
    assert rem.status_code == 200
    assert rem.get_json()["sent_count"] == 1

    # Alert Rules CRUD
    ar_create = client.post(
        "/api/admin/alert-rules",
        headers=h_adm,
        json={"name": "2-day Ping", "trigger_type": "deadline_upcoming", "days_before_due": 2, "channels": ["in_app"]},
    )
    assert ar_create.status_code == 201
    ar_id = ar_create.get_json()["rule"]["id"]
    assert client.patch(f"/api/admin/alert-rules/{ar_id}", headers=h_adm, json={"is_active": False}).status_code == 200
    assert client.delete(f"/api/admin/alert-rules/{ar_id}", headers=h_adm).status_code == 200

    # Checklist Rules CRUD
    cr_create = client.post(
        "/api/admin/checklists",
        headers=h_adm,
        json={"application_type": "B.Tech Intake Revision", "document_type": "Fire Safety Certificate"},
    )
    assert cr_create.status_code == 201
    cr_id = cr_create.get_json()["rule"]["id"]
    assert client.patch(f"/api/admin/checklists/{cr_id}", headers=h_adm, json={"validity_days": 180}).status_code == 200
    assert client.delete(f"/api/admin/checklists/{cr_id}", headers=h_adm).status_code == 200

    # Users management & self-protection
    assert client.patch("/api/admin/users/usr-adm-s4", headers=h_adm, json={"is_active": False}).status_code == 400
    u_upd = client.patch("/api/admin/users/usr-rev-s4", headers=h_adm, json={"name": "Updated Reviewer"})
    assert u_upd.status_code == 200
    assert u_upd.get_json()["user"]["name"] == "Updated Reviewer"

    # Audit Logs
    logs = client.get("/api/admin/audit-logs?action=user.updated", headers=h_adm)
    assert logs.status_code == 200
    assert logs.get_json()["pagination"]["total"] == 1

    # Reports JSON & CSV
    rep_json = client.get("/api/admin/reports?report_type=compliance", headers=h_adm)
    assert rep_json.status_code == 200
    assert rep_json.get_json()["total_rows"] == 1

    rep_csv = client.get("/api/admin/reports?report_type=applications&format=csv", headers=h_adm)
    assert rep_csv.status_code == 200
    assert "text/csv" in rep_csv.content_type
    assert b"APP-2026-9001" in rep_csv.data

    audit = client.get("/api/admin/audit-logs?page_size=100", headers=h_adm).get_json()
    actions = {entry["action"] for entry in audit["items"]}
    assert {
        "admin.reminder_sent",
        "alert_rule.created",
        "alert_rule.updated",
        "alert_rule.deleted",
        "checklist_rule.created",
        "checklist_rule.updated",
        "checklist_rule.deleted",
        "user.updated",
    }.issubset(actions)


def test_scheduler_overdue_marking_and_alert_idempotency(app):
    with app.app_context():
        first_run = run_all_scheduled_jobs()
        assert first_run["marked_overdue"] == 1
        assert first_run["reminders_sent"] == 1
        assert first_run["escalations_sent"] == 1

        assert Deficiency.query.filter_by(id="DEF-S4-EXPIRED").first().status == DEFICIENCY_STATUS.OVERDUE
        assert SentAlert.query.count() == 2
        ntf_count_after_first = Notification.query.count()
        assert ntf_count_after_first == 2

        # Second run must NOT duplicate alerts or notifications
        second_run = run_all_scheduled_jobs()
        assert second_run["marked_overdue"] == 0
        assert second_run["reminders_sent"] == 0
        assert second_run["escalations_sent"] == 0
        assert SentAlert.query.count() == 2
        assert Notification.query.count() == ntf_count_after_first
