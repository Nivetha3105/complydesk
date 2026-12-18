import uuid

from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token

from ..constants import DEFAULT_NOTIFICATION_PREFERENCES, ROLES
from ..extensions import db
from ..models.institution import Institution
from ..models.user import User
from ..schemas.auth import ForgotPasswordSchema, LoginSchema, RegisterSchema
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError
from ..utils.time import utcnow

auth_bp = Blueprint("auth", __name__, url_prefix="/auth")

_register_schema = RegisterSchema()
_login_schema = LoginSchema()
_forgot_schema = ForgotPasswordSchema()


def _issue_session(user: User) -> dict:
    token = create_access_token(identity=user.id, additional_claims={"role": user.role})
    return {
        "token": token,
        "user": user.to_dict(include_preferences=False),
    }


@auth_bp.post("/register")
def register():
    payload = _register_schema.load(request.get_json(silent=True) or {})
    email = payload["email"].strip().lower()

    if User.query.filter(db.func.lower(User.email) == email).first():
        raise ApiError("An account with this email already exists", status=409, code="EMAIL_EXISTS")

    inst_name = payload["institution_name"].strip()
    existing_inst = Institution.query.filter(db.func.lower(Institution.name) == inst_name.lower()).first()
    if existing_inst:
        raise ApiError("Institution is already registered", status=409, code="INSTITUTION_EXISTS")

    institution = Institution(
        id=f"inst-{uuid.uuid4().hex[:10]}",
        name=inst_name,
        code=f"AICTE-DEMO-{uuid.uuid4().hex[:6].upper()}",
        state=payload["state"].strip(),
        contact_person=payload["contact_person"].strip(),
        contact_email=email,
        contact_phone=payload.get("phone", "").strip(),
    )
    db.session.add(institution)
    db.session.flush()

    user = User(
        id=f"usr-col-{uuid.uuid4().hex[:8]}",
        email=email,
        name=payload["contact_person"].strip(),
        phone=payload.get("phone", "").strip(),
        role=ROLES.COLLEGE,
        institution_id=institution.id,
        state=payload["state"].strip(),
        is_active=True,
        notification_preferences=dict(DEFAULT_NOTIFICATION_PREFERENCES),
        last_login=utcnow(),
    )
    user.set_password(payload["password"])
    db.session.add(user)

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="auth.register_college",
        target_type="user",
        target_id=user.id,
        before_state=None,
        after_state={"email": user.email, "institution_id": institution.id, "role": user.role},
    )
    db.session.commit()

    return jsonify(_issue_session(user)), 201


@auth_bp.post("/login")
def login():
    payload = _login_schema.load(request.get_json(silent=True) or {})
    email = payload["email"].strip().lower()

    user = User.query.filter(db.func.lower(User.email) == email).first()
    if not user or not user.check_password(payload["password"]):
        raise ApiError("Invalid email or password", status=401, code="INVALID_CREDENTIALS")

    if not user.is_active:
        raise ApiError("This account has been deactivated", status=403, code="ACCOUNT_DISABLED")

    user.last_login = utcnow()
    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="auth.login",
        target_type="user",
        target_id=user.id,
        before_state=None,
        after_state={"last_login": user.to_dict()["last_login"]},
    )
    db.session.commit()

    return jsonify(_issue_session(user)), 200


@auth_bp.get("/me")
@role_required()
def me():
    user = get_current_user_record()
    return jsonify({"user": user.to_dict(include_preferences=True)}), 200


@auth_bp.post("/forgot-password")
def forgot_password():
    payload = _forgot_schema.load(request.get_json(silent=True) or {})
    return jsonify({"ok": True, "email": payload["email"].strip().lower()}), 200
