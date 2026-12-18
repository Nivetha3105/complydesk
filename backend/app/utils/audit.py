from flask import request

from ..extensions import db
from ..models.audit_log import AuditLog
from .time import utcnow


def record_audit(
    *,
    user_id: str | None,
    user_role: str | None,
    action: str,
    target_type: str,
    target_id: str,
    before_state=None,
    after_state=None,
):
    ip = None
    try:
        ip = request.remote_addr
    except RuntimeError:
        ip = None

    entry = AuditLog(
        user_id=user_id,
        user_role=user_role,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        before_state=before_state,
        after_state=after_state,
        ip_address=ip,
        created_at=utcnow(),
    )
    db.session.add(entry)
    return entry
