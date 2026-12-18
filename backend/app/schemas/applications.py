from datetime import datetime, timezone

from marshmallow import Schema, fields, validate

from ..constants import APPLICATION_STATUS, RISK_LEVEL


def _valid_iso_or_none(value):
    if value is None:
        return None
    return value


class CreateApplicationSchema(Schema):
    type = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    academic_year = fields.Str(load_default="2026-27", validate=validate.Length(min=4, max=20))
    deadline_at = fields.DateTime(load_default=None, allow_none=True)


class UpdateDraftSchema(Schema):
    type = fields.Str(validate=validate.Length(min=2, max=120))
    academic_year = fields.Str(validate=validate.Length(min=4, max=20))
    deadline_at = fields.DateTime(allow_none=True)


class SubmitApplicationSchema(Schema):
    reason = fields.Str(load_default="Submitted by college", validate=validate.Length(max=500))


class StatusTransitionSchema(Schema):
    to_status = fields.Str(required=True, validate=validate.OneOf(APPLICATION_STATUS.ALL))
    reason = fields.Str(load_default=None, allow_none=True, validate=validate.Length(max=1000))


def serialize_application(app) -> dict:
    from ..utils.time import to_iso_utc

    def_count = len(app.deficiencies) if app.deficiencies is not None else 0
    return {
        "id": app.id,
        "college_user_id": app.college_user_id,
        "institution_id": app.institution_id,
        "college_name": app.institution.name if app.institution else "",
        "state": app.institution.state if app.institution else "",
        "type": app.type,
        "academic_year": app.academic_year,
        "status": app.status,
        "risk": app.risk or RISK_LEVEL.LOW,
        "ai_score": app.ai_score,
        "rejection_reason": app.rejection_reason,
        "submitted_at": to_iso_utc(app.submitted_at),
        "deadline_at": to_iso_utc(app.deadline_at),
        "reviewer_id": app.reviewer_id,
        "deficiency_count": def_count,
        "created_at": to_iso_utc(app.created_at),
        "updated_at": to_iso_utc(app.updated_at),
    }


def serialize_deficiency(deficiency) -> dict:
    from ..utils.time import to_iso_utc, utcnow

    due = deficiency.due_date
    if due and due.tzinfo is None:
        due = due.replace(tzinfo=timezone.utc)
    days_left = int((due - utcnow()).total_seconds() // 86400) if due else 0

    return {
        "id": deficiency.id,
        "application_id": deficiency.application_id,
        "college_name": deficiency.application.institution.name
        if deficiency.application and deficiency.application.institution
        else "",
        "title": deficiency.title,
        "document_name": deficiency.document_name,
        "status": deficiency.status,
        "days_left": days_left,
        "due_date": to_iso_utc(deficiency.due_date),
        "remarks": deficiency.remarks or "",
        "resolution_note": deficiency.resolution_note or "",
        "closed_at": to_iso_utc(deficiency.closed_at),
        "created_at": to_iso_utc(deficiency.created_at),
    }


def serialize_document(doc) -> dict:
    from ..utils.time import to_iso_utc

    return {
        "id": doc.id,
        "application_id": doc.application_id,
        "document_type": doc.document_type,
        "file_name": doc.original_name,
        "file_url": f"/api/documents/{doc.id}/download",
        "mime_type": doc.mime_type,
        "size_bytes": doc.size_bytes,
        "uploaded_at": to_iso_utc(doc.uploaded_at),
    }
