import pytest
from flask import jsonify

from app import create_app
from app.config import TestingConfig
from app.constants import ROLES
from app.extensions import db
from app.models import AlertRule, Application, ChecklistRule, Deficiency, Institution, Notification, User
from app.utils.auth import role_required
from seed import run_seed


@pytest.fixture()
def app():
    test_app = create_app(TestingConfig)

    @test_app.get("/api/_test/admin-only")
    @role_required(ROLES.ADMIN)
    def _admin_only():
        return jsonify({"ok": True}), 200

    with test_app.app_context():
        db.create_all()
        yield test_app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json()["status"] == "ok"


def test_register_login_and_me(client):
    reg_res = client.post(
        "/api/auth/register",
        json={
            "institution_name": "Horizon Demo College",
            "contact_person": "Rohan Verma",
            "state": "Karnataka",
            "email": "rohan@horizon.edu.in",
            "password": "password123",
        },
    )
    assert reg_res.status_code == 201
    reg_data = reg_res.get_json()
    assert reg_data["token"]
    assert reg_data["user"]["role"] == ROLES.COLLEGE
    assert reg_data["user"]["institution_name"] == "Horizon Demo College"

    login_res = client.post(
        "/api/auth/login",
        json={"email": "rohan@horizon.edu.in", "password": "password123"},
    )
    assert login_res.status_code == 200
    token = login_res.get_json()["token"]

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.get_json()["user"]["email"] == "rohan@horizon.edu.in"


def test_role_decorator_blocks_wrong_role(client):
    reg_res = client.post(
        "/api/auth/register",
        json={
            "institution_name": "Role Check College",
            "contact_person": "Asha Nair",
            "state": "Kerala",
            "email": "asha@rolecheck.edu.in",
            "password": "password123",
        },
    )
    token = reg_res.get_json()["token"]

    res = client.get("/api/_test/admin-only", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403
    assert res.get_json()["code"] == "FORBIDDEN"


def test_invalid_login_returns_standard_error(client):
    res = client.post("/api/auth/login", json={"email": "nobody@demo.in", "password": "wrong"})
    assert res.status_code == 401
    body = res.get_json()
    assert body["status"] == 401
    assert body["code"] == "INVALID_CREDENTIALS"
    assert body["message"] == "Invalid email or password"


def test_me_requires_jwt(client):
    res = client.get("/api/auth/me")
    assert res.status_code == 401
    assert res.get_json()["code"] == "UNAUTHORIZED"


def test_seed_creates_expected_counts(app):
    with app.app_context():
        run_seed(reset=False)
        assert Institution.query.count() == 25
        assert User.query.filter_by(role=ROLES.COLLEGE).count() == 25
        assert User.query.filter_by(role=ROLES.REVIEWER).count() >= 1
        assert User.query.filter_by(role=ROLES.ADMIN).count() >= 1
        assert Application.query.count() == 40
        assert Deficiency.query.count() == 60
        assert ChecklistRule.query.count() > 0
        assert AlertRule.query.count() >= 3
        assert Notification.query.count() >= 5
