from flask import Blueprint, jsonify
from sqlalchemy import text

from ..extensions import db
from ..utils.errors import ApiError

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def health_check():
    try:
        db.session.execute(text("SELECT 1"))
    except Exception as exc:
        raise ApiError("Database connectivity check failed", status=503, code="DB_UNAVAILABLE") from exc

    return jsonify({"status": "ok", "database": "ok"}), 200
