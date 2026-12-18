from flask import Blueprint, jsonify, request

from ..extensions import db
from ..schemas.workflow import ChangePasswordSchema, NotificationPreferencesSchema, UpdateProfileSchema
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError

profile_bp = Blueprint("profile", __name__, url_prefix="/profile")

_update_profile_schema = UpdateProfileSchema()
_change_password_schema = ChangePasswordSchema()
_prefs_schema = NotificationPreferencesSchema()


@profile_bp.get("")
@role_required()
def get_profile():
    user = get_current_user_record()
    return jsonify(user.to_dict(include_preferences=True)), 200


@profile_bp.patch("")
@role_required()
def update_profile():
    user = get_current_user_record()
    payload = _update_profile_schema.load(request.get_json(silent=True) or {})

    before = {"name": user.name, "phone": user.phone or ""}
    user.name = payload["name"].strip()
    user.phone = (payload.get("phone") or "").strip()

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="profile.updated",
        target_type="user",
        target_id=user.id,
        before_state=before,
        after_state={"name": user.name, "phone": user.phone},
    )
    db.session.commit()
    return jsonify(user.to_dict(include_preferences=True)), 200


@profile_bp.post("/change-password")
@role_required()
def change_password():
    user = get_current_user_record()
    payload = _change_password_schema.load(request.get_json(silent=True) or {})

    if not user.check_password(payload["current_password"]):
        raise ApiError("Current password is incorrect", status=400, code="INVALID_PASSWORD")
    if payload["current_password"] == payload["new_password"]:
        raise ApiError("New password must differ from current password", status=400, code="SAME_PASSWORD")

    user.set_password(payload["new_password"])
    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="profile.password_changed",
        target_type="user",
        target_id=user.id,
        before_state=None,
        after_state={"password_changed": True},
    )
    db.session.commit()
    return jsonify({"ok": True}), 200


@profile_bp.put("/notification-preferences")
@role_required()
def update_notification_preferences():
    user = get_current_user_record()
    payload = _prefs_schema.load(request.get_json(silent=True) or {})

    before = user.notification_preferences
    user.notification_preferences = {
        "in_app": bool(payload["in_app"]),
        "email": bool(payload["email"]),
        "types": dict(payload["types"]),
    }
    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="profile.notification_preferences_updated",
        target_type="user",
        target_id=user.id,
        before_state=before,
        after_state=user.notification_preferences,
    )
    db.session.commit()
    return jsonify(user.notification_preferences), 200
