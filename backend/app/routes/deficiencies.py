from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from ..constants import APPLICATION_STATUS, DEFICIENCY_STATUS, NOTIFICATION_TYPE, ROLES
from ..extensions import db
from ..models.application import Application
from ..models.document import Document
from ..models.institution import Institution
from ..models.workflow import Deficiency
from ..schemas.applications import serialize_deficiency
from ..schemas.workflow import CloseDeficiencySchema, SubmitDeficiencyFixSchema
from ..services.notifications import create_notification
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError
from ..utils.pagination import paginate_query, parse_pagination_args
from ..utils.time import utcnow

deficiencies_bp = Blueprint("deficiencies", __name__, url_prefix="/deficiencies")

_submit_fix_schema = SubmitDeficiencyFixSchema()
_close_schema = CloseDeficiencySchema()

SORT_MAP = {
    "due_date": Deficiency.due_date,
    "created_at": Deficiency.created_at,
    "status": Deficiency.status,
    "id": Deficiency.id,
}


def _assert_deficiency_owner(user, def_rec: Deficiency):
    app_rec = def_rec.application
    if user.role == ROLES.COLLEGE:
        owns = app_rec and (
            app_rec.college_user_id == user.id
            or (user.institution_id is not None and app_rec.institution_id == user.institution_id)
        )
        if not owns:
            raise ApiError("Not authorized", status=403, code="FORBIDDEN")


@deficiencies_bp.get("")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def list_deficiencies():
    user = get_current_user_record()
    query = (
        Deficiency.query.join(Application, Deficiency.application_id == Application.id)
        .join(Institution, Application.institution_id == Institution.id)
    )

    if user.role == ROLES.COLLEGE:
        query = query.filter(
            or_(
                Application.college_user_id == user.id,
                Application.institution_id == user.institution_id,
            )
        )
    elif user.role == ROLES.REVIEWER:
        query = query.filter(Application.status != APPLICATION_STATUS.DRAFT)

    app_id = request.args.get("application_id", "").strip()
    if app_id:
        query = query.filter(Deficiency.application_id == app_id)

    status_filter = request.args.get("status", "").strip()
    if status_filter:
        query = query.filter(Deficiency.status == status_filter)

    search = request.args.get("search", "").strip()
    if search:
        like = f"%{search}%"
        query = query.filter(
            or_(
                Deficiency.id.ilike(like),
                Deficiency.title.ilike(like),
                Deficiency.document_name.ilike(like),
                Institution.name.ilike(like),
            )
        )

    sort_param = request.args.get("sort", "due_date").strip()
    desc = sort_param.startswith("-")
    field = sort_param[1:] if desc else sort_param
    col = SORT_MAP.get(field, Deficiency.due_date)
    query = query.order_by(col.desc() if desc else col.asc())

    page, page_size = parse_pagination_args(request.args)
    return jsonify(paginate_query(query, page, page_size, serialize_deficiency)), 200


@deficiencies_bp.post("/<string:def_id>/submit-fix")
@role_required(ROLES.COLLEGE)
def submit_deficiency_fix(def_id: str):
    user = get_current_user_record()
    def_rec = Deficiency.query.filter_by(id=def_id).first()
    if not def_rec:
        raise ApiError("Deficiency not found", status=404, code="NOT_FOUND")
    _assert_deficiency_owner(user, def_rec)

    if def_rec.status == DEFICIENCY_STATUS.CLOSED:
        raise ApiError("Closed deficiencies cannot receive fixes", status=400, code="DEFICIENCY_CLOSED")

    payload = _submit_fix_schema.load(request.get_json(silent=True) or {})
    doc_id = payload.get("document_id")
    note = (payload.get("resolution_note") or "").strip()

    if not doc_id and not note:
        raise ApiError(
            "Provide a document_id or resolution_note when submitting a fix",
            status=400,
            code="VALIDATION_ERROR",
        )

    if doc_id:
        doc = Document.query.filter_by(id=doc_id, application_id=def_rec.application_id).first()
        if not doc:
            raise ApiError("Document not found for this application", status=404, code="DOCUMENT_NOT_FOUND")
        def_rec.document_id = doc.id

    before = {"status": def_rec.status, "document_id": def_rec.document_id}
    def_rec.status = DEFICIENCY_STATUS.FIX_SUBMITTED
    if note:
        def_rec.resolution_note = note

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="deficiency.fix_submitted",
        target_type="deficiency",
        target_id=def_rec.id,
        before_state=before,
        after_state={"status": def_rec.status, "document_id": def_rec.document_id},
    )

    if def_rec.application and def_rec.application.reviewer_id:
        create_notification(
            user_id=def_rec.application.reviewer_id,
            ntype=NOTIFICATION_TYPE.QUERY,
            title=f"Fix submitted for {def_rec.id}",
            message=f"{def_rec.document_name} fix submitted on {def_rec.application_id}.",
            target_type="deficiency",
            application_id=def_rec.application_id,
            deficiency_id=def_rec.id,
        )

    db.session.commit()
    return jsonify({"deficiency": serialize_deficiency(def_rec)}), 200


@deficiencies_bp.post("/<string:def_id>/close")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def close_deficiency(def_id: str):
    user = get_current_user_record()
    def_rec = Deficiency.query.filter_by(id=def_id).first()
    if not def_rec:
        raise ApiError("Deficiency not found", status=404, code="NOT_FOUND")
    if user.role == ROLES.REVIEWER and (
        not def_rec.application or def_rec.application.status == APPLICATION_STATUS.DRAFT
    ):
        raise ApiError("Deficiency not found", status=404, code="NOT_FOUND")

    payload = _close_schema.load(request.get_json(silent=True) or {})
    before = {"status": def_rec.status}
    def_rec.status = DEFICIENCY_STATUS.CLOSED
    def_rec.resolution_note = (payload.get("resolution_note") or "Verified and closed").strip()
    def_rec.closed_at = utcnow()

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="deficiency.closed",
        target_type="deficiency",
        target_id=def_rec.id,
        before_state=before,
        after_state={"status": DEFICIENCY_STATUS.CLOSED, "resolution_note": def_rec.resolution_note},
    )

    if def_rec.application:
        create_notification(
            user_id=def_rec.application.college_user_id,
            ntype=NOTIFICATION_TYPE.STATUS,
            title=f"Deficiency {def_rec.id} closed",
            message=f"Reviewer verified and closed {def_rec.document_name} on {def_rec.application_id}.",
            target_type="deficiency",
            application_id=def_rec.application_id,
            deficiency_id=def_rec.id,
        )

    db.session.commit()
    return jsonify({"deficiency": serialize_deficiency(def_rec)}), 200
