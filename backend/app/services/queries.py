import uuid

from ..constants import APPLICATION_STATUS, NOTIFICATION_TYPE, ROLES
from ..extensions import db
from ..models.application import Application
from ..models.workflow import Deficiency, QueryMessage
from ..services.notifications import create_notification
from ..services.status_machine import transition_application_status
from ..utils.audit import record_audit
from ..utils.errors import ApiError
from ..utils.time import to_iso_utc, utcnow


def serialize_query(q: QueryMessage) -> dict:
    return {
        "id": q.id,
        "application_id": q.application_id,
        "deficiency_id": q.deficiency_id,
        "sender_id": q.sender_id,
        "sender_name": q.sender.name if q.sender else "",
        "sender_role": q.sender_role,
        "message": q.message,
        "is_resolved": bool(q.is_resolved),
        "created_at": to_iso_utc(q.created_at),
    }


def create_query_message(
    *,
    application: Application,
    actor,
    message: str,
    deficiency_id: str | None = None,
) -> QueryMessage:
    clean_msg = (message or "").strip()
    if not clean_msg:
        raise ApiError("Message is required", status=400, code="VALIDATION_ERROR", details={"message": "Required"})

    if deficiency_id:
        def_rec = Deficiency.query.filter_by(id=deficiency_id, application_id=application.id).first()
        if not def_rec:
            raise ApiError("Deficiency not found for this application", status=404, code="DEFICIENCY_NOT_FOUND")

    if actor.role in (ROLES.REVIEWER, ROLES.ADMIN) and application.status in (
        APPLICATION_STATUS.SUBMITTED,
        APPLICATION_STATUS.AI_VALIDATION,
        APPLICATION_STATUS.UNDER_REVIEW,
    ):
        transition_application_status(
            application,
            APPLICATION_STATUS.QUERY_RAISED,
            actor=actor,
            reason="Query raised for college clarification",
        )

    qry = QueryMessage(
        id=f"qry-{uuid.uuid4().hex[:10]}",
        application_id=application.id,
        deficiency_id=deficiency_id,
        sender_id=actor.id,
        sender_role=actor.role,
        message=clean_msg,
        is_resolved=False,
        created_at=utcnow(),
    )
    db.session.add(qry)

    record_audit(
        user_id=actor.id,
        user_role=actor.role,
        action="query.created",
        target_type="application",
        target_id=application.id,
        before_state=None,
        after_state={"query_id": qry.id, "deficiency_id": deficiency_id},
    )

    if actor.role in (ROLES.REVIEWER, ROLES.ADMIN):
        create_notification(
            user_id=application.college_user_id,
            ntype=NOTIFICATION_TYPE.QUERY,
            title=f"New query raised on {application.id}",
            message=clean_msg[:220],
            target_type="application",
            application_id=application.id,
            deficiency_id=deficiency_id,
        )
    elif application.reviewer_id:
        create_notification(
            user_id=application.reviewer_id,
            ntype=NOTIFICATION_TYPE.QUERY,
            title=f"College replied on {application.id}",
            message=clean_msg[:220],
            target_type="application",
            application_id=application.id,
            deficiency_id=deficiency_id,
        )

    return qry
