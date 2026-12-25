from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from ..constants import APPLICATION_STATUS, ROLES
from ..extensions import db
from ..models.application import Application
from ..models.workflow import QueryMessage
from ..schemas.workflow import CreateQuerySchema
from ..services.queries import create_query_message, serialize_query
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError
from ..utils.pagination import paginate_query, parse_pagination_args

queries_bp = Blueprint("queries", __name__)

_create_query_schema = CreateQuerySchema()


def _assert_app_access(user, app_rec: Application):
    if user.role == ROLES.REVIEWER and app_rec.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    if user.role == ROLES.COLLEGE:
        owns = app_rec.college_user_id == user.id or (
            user.institution_id is not None and app_rec.institution_id == user.institution_id
        )
        if not owns:
            raise ApiError("Not authorized", status=403, code="FORBIDDEN")


@queries_bp.get("/queries")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def list_queries():
    user = get_current_user_record()
    query = QueryMessage.query.join(Application, QueryMessage.application_id == Application.id)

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
        query = query.filter(QueryMessage.application_id == app_id)

    resolved = request.args.get("is_resolved", "").strip().lower()
    if resolved in ("true", "false"):
        query = query.filter(QueryMessage.is_resolved.is_(resolved == "true"))

    query = query.order_by(QueryMessage.created_at.desc())
    page, page_size = parse_pagination_args(request.args)
    return jsonify(paginate_query(query, page, page_size, serialize_query)), 200


@queries_bp.get("/applications/<string:app_id>/queries")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def list_application_queries(app_id: str):
    user = get_current_user_record()
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_app_access(user, app_rec)

    items = (
        QueryMessage.query.filter_by(application_id=app_id)
        .order_by(QueryMessage.created_at.asc())
        .all()
    )
    return jsonify({"items": [serialize_query(q) for q in items]}), 200


@queries_bp.post("/applications/<string:app_id>/queries")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def post_application_query(app_id: str):
    user = get_current_user_record()
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_app_access(user, app_rec)

    payload = _create_query_schema.load(request.get_json(silent=True) or {})
    qry = create_query_message(
        application=app_rec,
        actor=user,
        message=payload["message"],
        deficiency_id=payload.get("deficiency_id"),
    )
    db.session.commit()
    return jsonify({"query": serialize_query(qry), "application_status": app_rec.status}), 201


@queries_bp.patch("/queries/<string:qry_id>/resolve")
@role_required(ROLES.REVIEWER, ROLES.ADMIN)
def resolve_query(qry_id: str):
    user = get_current_user_record()
    qry = QueryMessage.query.filter_by(id=qry_id).first()
    if not qry:
        raise ApiError("Query not found", status=404, code="NOT_FOUND")

    before = {"is_resolved": qry.is_resolved}
    qry.is_resolved = True
    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="query.resolved",
        target_type="query",
        target_id=qry.id,
        before_state=before,
        after_state={"is_resolved": True},
    )
    db.session.commit()
    return jsonify({"query": serialize_query(qry)}), 200
