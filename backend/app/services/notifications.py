import uuid

from ..extensions import db
from ..models.rules_alerts import Notification
from ..utils.time import to_iso_utc, utcnow


def serialize_notification(ntf: Notification) -> dict:
    return {
        "id": ntf.id,
        "type": ntf.type,
        "title": ntf.title,
        "message": ntf.message,
        "read": bool(ntf.is_read),
        "target_type": ntf.target_type,
        "application_id": ntf.application_id,
        "deficiency_id": ntf.deficiency_id,
        "created_at": to_iso_utc(ntf.created_at),
    }


def create_notification(
    *,
    user_id: str,
    ntype: str,
    title: str,
    message: str,
    target_type: str = "application",
    application_id: str | None = None,
    deficiency_id: str | None = None,
) -> Notification:
    ntf = Notification(
        id=f"ntf-{uuid.uuid4().hex[:10]}",
        user_id=user_id,
        type=ntype,
        title=title,
        message=message,
        is_read=False,
        target_type=target_type,
        application_id=application_id,
        deficiency_id=deficiency_id,
        created_at=utcnow(),
    )
    db.session.add(ntf)
    return ntf
