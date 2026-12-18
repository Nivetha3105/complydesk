from functools import wraps

from flask import request
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request

from ..models.user import User
from .errors import ApiError


def get_current_user_record() -> User:
    user_id = get_jwt_identity()
    cached = getattr(request, "_current_user", None)
    if cached is not None and cached.id == user_id:
        return cached

    user = User.query.filter_by(id=user_id).first()
    if not user or not user.is_active:
        raise ApiError("Account is inactive or not found", status=401, code="UNAUTHORIZED")
    request._current_user = user
    return user


def role_required(*allowed_roles: str):
    """Verify JWT, ensure user exists and is active, and enforce role membership."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            claims = get_jwt()
            user = get_current_user_record()
            effective_role = claims.get("role") or user.role
            if effective_role != user.role:
                raise ApiError("Token role mismatch", status=401, code="UNAUTHORIZED")
            if allowed_roles and user.role not in allowed_roles:
                raise ApiError("Not authorized", status=403, code="FORBIDDEN")
            return fn(*args, **kwargs)

        return wrapper

    return decorator
