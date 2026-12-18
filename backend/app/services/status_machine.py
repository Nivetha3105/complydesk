from ..constants import ALLOWED_APPLICATION_TRANSITIONS, APPLICATION_STATUS
from ..extensions import db
from ..models.application import Application, ApplicationStatusHistory
from ..utils.audit import record_audit
from ..utils.errors import ApiError
from ..utils.time import to_iso_utc, utcnow


def serialize_status_history(entry: ApplicationStatusHistory) -> dict:
    return {
        "id": entry.id,
        "application_id": entry.application_id,
        "from_status": entry.from_status,
        "to_status": entry.to_status,
        "changed_by_id": entry.changed_by_id,
        "changed_by_name": entry.changed_by.name if entry.changed_by else None,
        "reason": entry.reason,
        "created_at": to_iso_utc(entry.created_at),
    }


def transition_application_status(
    application: Application,
    to_status: str,
    *,
    actor,
    reason: str | None = None,
) -> ApplicationStatusHistory:
    """Single canonical state-machine function for every application status transition."""
    if to_status not in APPLICATION_STATUS.ALL:
        raise ApiError(f"Unknown application status '{to_status}'", status=400, code="INVALID_STATUS")

    from_status = application.status
    allowed = ALLOWED_APPLICATION_TRANSITIONS.get(from_status, ())
    if to_status not in allowed:
        raise ApiError(
            f"Invalid status transition from '{from_status}' to '{to_status}'",
            status=400,
            code="INVALID_STATUS_TRANSITION",
            details={"from_status": from_status, "to_status": to_status, "allowed": list(allowed)},
        )

    clean_reason = (reason or "").strip() or None
    if to_status == APPLICATION_STATUS.REJECTED and not clean_reason:
        raise ApiError(
            "A rejection reason is required when rejecting an application",
            status=400,
            code="REJECTION_REASON_REQUIRED",
            details={"reason": "Required"},
        )

    application.status = to_status
    if to_status == APPLICATION_STATUS.SUBMITTED and application.submitted_at is None:
        application.submitted_at = utcnow()
    if to_status == APPLICATION_STATUS.REJECTED:
        application.rejection_reason = clean_reason

    history = ApplicationStatusHistory(
        application_id=application.id,
        from_status=from_status,
        to_status=to_status,
        changed_by_id=actor.id if actor else None,
        reason=clean_reason,
        created_at=utcnow(),
    )
    db.session.add(history)

    record_audit(
        user_id=actor.id if actor else None,
        user_role=actor.role if actor else None,
        action="application.status_changed",
        target_type="application",
        target_id=application.id,
        before_state={"status": from_status},
        after_state={"status": to_status, "reason": clean_reason},
    )
    return history
