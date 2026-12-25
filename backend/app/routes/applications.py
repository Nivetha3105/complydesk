from datetime import timedelta
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy import or_

from ..constants import APPLICATION_STATUS, RISK_LEVEL, ROLES
from ..extensions import db
from ..models.application import Application, ApplicationStatusHistory
from ..models.institution import Institution
from ..schemas.applications import (
    CreateApplicationSchema,
    SubmitApplicationSchema,
    UpdateDraftSchema,
    serialize_application,
    serialize_deficiency,
    serialize_document,
)
from ..services.status_machine import serialize_status_history, transition_application_status
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError
from ..utils.pagination import paginate_query, parse_pagination_args
from ..utils.time import utcnow
from ..validation import run_application_validation

applications_bp = Blueprint("applications", __name__)

_create_schema = CreateApplicationSchema()
_update_draft_schema = UpdateDraftSchema()
_submit_schema = SubmitApplicationSchema()

SORT_MAP = {
    "id": Application.id,
    "created_at": Application.created_at,
    "submitted_at": Application.submitted_at,
    "deadline_at": Application.deadline_at,
    "status": Application.status,
    "risk": Application.risk,
}


def _next_application_id() -> str:
    year = utcnow().year
    prefix = f"APP-{year}-"
    existing_ids = [row[0] for row in db.session.query(Application.id).filter(Application.id.like(f"{prefix}%")).all()]
    max_num = 0
    for aid in existing_ids:
        tail = aid.replace(prefix, "", 1)
        if tail.isdigit():
            max_num = max(max_num, int(tail))
    return f"{prefix}{max_num + 1:04d}"


def _scoped_applications_query(user):
    query = Application.query.join(Institution, Application.institution_id == Institution.id)
    if user.role == ROLES.COLLEGE:
        query = query.filter(
            or_(
                Application.college_user_id == user.id,
                Application.institution_id == user.institution_id,
            )
        )
    elif user.role == ROLES.REVIEWER:
        query = query.filter(Application.status != APPLICATION_STATUS.DRAFT)
    return query


def _assert_can_access_application(user, app_rec: Application):
    if user.role == ROLES.COLLEGE:
        owns = app_rec.college_user_id == user.id or (
            user.institution_id is not None and app_rec.institution_id == user.institution_id
        )
        if not owns:
            raise ApiError("Not authorized", status=403, code="FORBIDDEN")


def _get_application_for_validation(user, app_id: str) -> Application:
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec or (user.role == ROLES.REVIEWER and app_rec.status == APPLICATION_STATUS.DRAFT):
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_can_access_application(user, app_rec)
    return app_rec


@applications_bp.get("/applications")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def list_applications():
    user = get_current_user_record()
    query = _scoped_applications_query(user)

    status_filter = request.args.get("status", "").strip()
    if status_filter:
        query = query.filter(Application.status == status_filter)

    risk_filter = request.args.get("risk", "").strip()
    if risk_filter:
        query = query.filter(Application.risk == risk_filter)

    state_filter = request.args.get("state", "").strip()
    if state_filter:
        query = query.filter(Institution.state == state_filter)

    year_filter = request.args.get("academic_year", "").strip()
    if year_filter:
        query = query.filter(Application.academic_year == year_filter)

    search = request.args.get("search", "").strip()
    if search:
        like = f"%{search}%"
        query = query.filter(
            or_(
                Application.id.ilike(like),
                Application.type.ilike(like),
                Institution.name.ilike(like),
                Institution.state.ilike(like),
            )
        )

    sort_param = request.args.get("sort", "-created_at").strip()
    desc = sort_param.startswith("-")
    field = sort_param[1:] if desc else sort_param
    column = SORT_MAP.get(field, Application.created_at)
    query = query.order_by(column.desc() if desc else column.asc())

    page, page_size = parse_pagination_args(request.args)
    return jsonify(paginate_query(query, page, page_size, serialize_application)), 200


@applications_bp.post("/applications")
@role_required(ROLES.COLLEGE)
def create_application():
    user = get_current_user_record()
    if not user.institution_id:
        raise ApiError("College account is not linked to an institution", status=400, code="NO_INSTITUTION")

    payload = _create_schema.load(request.get_json(silent=True) or {})
    now = utcnow()
    app_id = _next_application_id()

    app_rec = Application(
        id=app_id,
        institution_id=user.institution_id,
        college_user_id=user.id,
        type=payload["type"].strip(),
        academic_year=payload["academic_year"].strip(),
        status=APPLICATION_STATUS.DRAFT,
        risk=RISK_LEVEL.LOW,
        deadline_at=payload.get("deadline_at") or (now + timedelta(days=30)),
    )
    db.session.add(app_rec)
    db.session.flush()

    history = ApplicationStatusHistory(
        application_id=app_rec.id,
        from_status=None,
        to_status=APPLICATION_STATUS.DRAFT,
        changed_by_id=user.id,
        reason="Draft created",
        created_at=now,
    )
    db.session.add(history)

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="application.created",
        target_type="application",
        target_id=app_rec.id,
        before_state=None,
        after_state={"status": APPLICATION_STATUS.DRAFT, "type": app_rec.type},
    )
    db.session.commit()

    return jsonify({"application": serialize_application(app_rec)}), 201


@applications_bp.patch("/applications/<string:app_id>")
@role_required(ROLES.COLLEGE)
def update_draft_application(app_id: str):
    user = get_current_user_record()
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_can_access_application(user, app_rec)

    if app_rec.status != APPLICATION_STATUS.DRAFT:
        raise ApiError(
            "Only Draft applications can be edited",
            status=400,
            code="DRAFT_ONLY",
            details={"status": app_rec.status},
        )

    payload = _update_draft_schema.load(request.get_json(silent=True) or {})
    before = {"type": app_rec.type, "academic_year": app_rec.academic_year}
    if "type" in payload:
        app_rec.type = payload["type"].strip()
    if "academic_year" in payload:
        app_rec.academic_year = payload["academic_year"].strip()
    if "deadline_at" in payload:
        app_rec.deadline_at = payload["deadline_at"]

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="application.draft_updated",
        target_type="application",
        target_id=app_rec.id,
        before_state=before,
        after_state={"type": app_rec.type, "academic_year": app_rec.academic_year},
    )
    db.session.commit()

    return jsonify({"application": serialize_application(app_rec)}), 200


@applications_bp.delete("/applications/<string:app_id>")
@role_required(ROLES.COLLEGE)
def withdraw_draft_application(app_id: str):
    user = get_current_user_record()
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_can_access_application(user, app_rec)
    if app_rec.status != APPLICATION_STATUS.DRAFT:
        raise ApiError(
            "Only Draft applications can be withdrawn",
            status=400,
            code="DRAFT_ONLY",
            details={"status": app_rec.status},
        )

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="application.withdrawn",
        target_type="application",
        target_id=app_rec.id,
        before_state={"status": app_rec.status},
        after_state=None,
    )
    upload_root = Path(current_app.config["UPLOAD_FOLDER"]).resolve()
    document_paths = []
    for document in app_rec.documents:
        path = (upload_root / document.stored_name).resolve()
        try:
            path.relative_to(upload_root)
        except ValueError as error:
            raise ApiError("Invalid stored document path", status=500, code="STORAGE_PATH_INVALID") from error
        if path.is_file():
            document_paths.append(path)
    db.session.delete(app_rec)
    db.session.commit()
    for path in document_paths:
        if path.exists():
            path.unlink()
    return jsonify({"ok": True, "id": app_id}), 200


@applications_bp.post("/applications/<string:app_id>/submit")
@role_required(ROLES.COLLEGE)
def submit_application(app_id: str):
    user = get_current_user_record()
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_can_access_application(user, app_rec)

    payload = _submit_schema.load(request.get_json(silent=True) or {})
    history = transition_application_status(
        app_rec,
        APPLICATION_STATUS.SUBMITTED,
        actor=user,
        reason=payload.get("reason") or "Submitted by college",
    )
    if app_rec.findings:
        history = transition_application_status(
            app_rec,
            APPLICATION_STATUS.AI_VALIDATION,
            actor=user,
            reason="Previously saved completeness and consistency checks are ready for review",
        )
    db.session.commit()

    return (
        jsonify(
            {
                "application": serialize_application(app_rec),
                "history_entry": serialize_status_history(history),
            }
        ),
        200,
    )


@applications_bp.post("/applications/<string:app_id>/validate")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def validate_application(app_id: str):
    user = get_current_user_record()
    app_rec = _get_application_for_validation(user, app_id)
    if app_rec.status in (APPLICATION_STATUS.APPROVED, APPLICATION_STATUS.REJECTED):
        raise ApiError(
            "Finalized applications cannot be validated",
            status=400,
            code="APPLICATION_FINALIZED",
        )

    previous_status = app_rec.status
    findings, passed = run_application_validation(app_rec, user)
    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="application.validation_run",
        target_type="application",
        target_id=app_rec.id,
        before_state={"status": previous_status},
        after_state={
            "status": app_rec.status,
            "finding_count": len(findings),
            "passed": passed,
        },
    )
    db.session.commit()

    from ..routes.reviewer import serialize_finding

    return jsonify(
        {
            "application": serialize_application(app_rec),
            "findings": [serialize_finding(finding) for finding in findings],
            "passed": passed,
        }
    ), 200


@applications_bp.get("/applications/<string:app_id>/findings")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def get_application_findings(app_id: str):
    user = get_current_user_record()
    app_rec = _get_application_for_validation(user, app_id)
    from ..routes.reviewer import serialize_finding

    return jsonify({"items": [serialize_finding(finding) for finding in app_rec.findings]}), 200


@applications_bp.get("/applications/<string:app_id>")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def get_application_detail(app_id: str):
    user = get_current_user_record()
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    if user.role == ROLES.REVIEWER and app_rec.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_can_access_application(user, app_rec)

    from ..routes.reviewer import serialize_finding
    from ..services.queries import serialize_query

    return (
        jsonify(
            {
                "application": serialize_application(app_rec),
                "deficiencies": [serialize_deficiency(d) for d in app_rec.deficiencies],
                "documents": [serialize_document(doc) for doc in app_rec.documents],
                "findings": [serialize_finding(f) for f in app_rec.findings],
                "queries": [serialize_query(q) for q in app_rec.queries],
                "status_history": [serialize_status_history(h) for h in app_rec.status_history],
            }
        ),
        200,
    )


@applications_bp.get("/applications/<string:app_id>/history")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def get_application_history(app_id: str):
    user = get_current_user_record()
    app_rec = Application.query.filter_by(id=app_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    if user.role == ROLES.REVIEWER and app_rec.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")
    _assert_can_access_application(user, app_rec)

    return jsonify({"items": [serialize_status_history(h) for h in app_rec.status_history]}), 200


@applications_bp.get("/search")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def global_search():
    user = get_current_user_record()
    q = request.args.get("q", "").strip()
    query = _scoped_applications_query(user)
    if q:
        like = f"%{q}%"
        query = query.filter(
            or_(
                Application.id.ilike(like),
                Application.type.ilike(like),
                Institution.name.ilike(like),
                Institution.state.ilike(like),
            )
        )
    apps = query.order_by(Application.created_at.desc()).limit(8).all()
    return jsonify({"applications": [serialize_application(a) for a in apps]}), 200
