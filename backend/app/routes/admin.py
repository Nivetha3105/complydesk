import csv
import io
import uuid
from datetime import timezone

from flask import Blueprint, Response, current_app, jsonify, request
from sqlalchemy import or_

from ..constants import APPLICATION_STATUS, DEFICIENCY_STATUS, NOTIFICATION_TYPE, RISK_LEVEL, ROLES
from ..extensions import db
from ..jobs.scheduler import run_all_scheduled_jobs
from ..models.application import Application, ApplicationStatusHistory
from ..models.audit_log import AuditLog
from ..models.institution import Institution
from ..models.rules_alerts import AlertRule, ChecklistRule, Notification
from ..models.user import User
from ..models.workflow import Deficiency
from ..schemas.applications import serialize_application, serialize_deficiency
from ..schemas.admin import (
    AdminUserUpdateSchema,
    AlertRuleCreateSchema,
    AlertRuleUpdateSchema,
    ChecklistRuleCreateSchema,
    ChecklistRuleUpdateSchema,
    SendReminderSchema,
)
from ..services.email import send_email
from ..services.notifications import create_notification
from ..services.status_machine import serialize_status_history
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError
from ..utils.pagination import paginate_query, parse_pagination_args
from ..utils.time import to_iso_utc, utcnow

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")

_reminder_schema = SendReminderSchema()
_alert_create_schema = AlertRuleCreateSchema()
_alert_update_schema = AlertRuleUpdateSchema()
_checklist_create_schema = ChecklistRuleCreateSchema()
_checklist_update_schema = ChecklistRuleUpdateSchema()
_user_update_schema = AdminUserUpdateSchema()


def _serialize_alert_rule(rule: AlertRule) -> dict:
    return {
        "id": rule.id,
        "name": rule.name,
        "trigger_type": rule.trigger_type,
        "days_before_due": rule.days_before_due,
        "channels": rule.channels or ["in_app"],
        "target_role": rule.target_role,
        "is_active": bool(rule.is_active),
        "created_at": to_iso_utc(rule.created_at),
        "updated_at": to_iso_utc(rule.updated_at),
    }


def _serialize_checklist_rule(rule: ChecklistRule) -> dict:
    return {
        "id": rule.id,
        "application_type": rule.application_type,
        "document_type": rule.document_type,
        "is_required": bool(rule.is_required),
        "required_fields": rule.required_fields or [],
        "validity_days": rule.validity_days,
        "is_active": bool(rule.is_active),
        "created_at": to_iso_utc(rule.created_at),
        "updated_at": to_iso_utc(rule.updated_at),
    }


def _serialize_audit_log(entry: AuditLog) -> dict:
    return {
        "id": entry.id,
        "user_id": entry.user_id,
        "user_role": entry.user_role,
        "action": entry.action,
        "target_type": entry.target_type,
        "target_id": entry.target_id,
        "before_state": entry.before_state,
        "after_state": entry.after_state,
        "ip_address": entry.ip_address,
        "created_at": to_iso_utc(entry.created_at),
    }


def _build_compliance_rows(state_filter: str = "", risk_filter: str = "", search: str = "") -> list[dict]:
    query = Institution.query
    if state_filter:
        query = query.filter(Institution.state == state_filter)
    if risk_filter:
        query = query.filter(Institution.risk_level == risk_filter)
    if search:
        like = f"%{search}%"
        query = query.filter(or_(Institution.name.ilike(like), Institution.code.ilike(like), Institution.state.ilike(like)))

    institutions = query.order_by(Institution.name.asc()).all()
    rows = []
    for inst in institutions:
        apps = inst.applications.all()
        app_ids = [a.id for a in apps]
        open_defs = (
            Deficiency.query.filter(
                Deficiency.application_id.in_(app_ids),
                Deficiency.status.in_([DEFICIENCY_STATUS.OPEN, DEFICIENCY_STATUS.FIX_SUBMITTED]),
            ).count()
            if app_ids
            else 0
        )
        overdue_defs = (
            Deficiency.query.filter(
                Deficiency.application_id.in_(app_ids),
                Deficiency.status == DEFICIENCY_STATUS.OVERDUE,
            ).count()
            if app_ids
            else 0
        )
        penalty = overdue_defs * 15 + open_defs * 5
        compliance_score = max(0, 100 - penalty)
        rows.append(
            {
                "institution_id": inst.id,
                "institution_name": inst.name,
                "code": inst.code,
                "state": inst.state,
                "city": inst.city or "",
                "risk_level": inst.risk_level,
                "applications_count": len(apps),
                "open_deficiencies": open_defs,
                "overdue_deficiencies": overdue_defs,
                "compliance_score": compliance_score,
            }
        )
    return rows


@admin_bp.get("/stats")
@role_required(ROLES.ADMIN)
def admin_stats():
    apps_by_status = {status: Application.query.filter_by(status=status).count() for status in APPLICATION_STATUS.ALL}
    defs_by_status = {status: Deficiency.query.filter_by(status=status).count() for status in DEFICIENCY_STATUS.ALL}

    return (
        jsonify(
            {
                "institutions_total": Institution.query.count(),
                "applications_total": Application.query.count(),
                "applications_by_status": apps_by_status,
                "deficiencies_total": Deficiency.query.count(),
                "deficiencies_by_status": defs_by_status,
                "overdue_deficiencies": defs_by_status[DEFICIENCY_STATUS.OVERDUE],
                "active_users": User.query.filter_by(is_active=True).count(),
                "active_alert_rules": AlertRule.query.filter_by(is_active=True).count(),
                "unread_notifications": Notification.query.filter_by(is_read=False).count(),
            }
        ),
        200,
    )


@admin_bp.get("/risk-heatmap")
@role_required(ROLES.ADMIN)
def risk_heatmap():
    institutions = Institution.query.all()
    by_state: dict[str, dict] = {}
    for inst in institutions:
        bucket = by_state.setdefault(
            inst.state,
            {
                "state": inst.state,
                "institutions": 0,
                "applications": 0,
                "high_risk_apps": 0,
                "open_deficiencies": 0,
                "overdue_deficiencies": 0,
                "risk_score": 0,
            },
        )
        bucket["institutions"] += 1
        apps = inst.applications.all()
        bucket["applications"] += len(apps)
        bucket["high_risk_apps"] += sum(1 for a in apps if a.risk == RISK_LEVEL.HIGH)
        app_ids = [a.id for a in apps]
        if app_ids:
            open_cnt = Deficiency.query.filter(
                Deficiency.application_id.in_(app_ids),
                Deficiency.status == DEFICIENCY_STATUS.OPEN,
            ).count()
            overdue_cnt = Deficiency.query.filter(
                Deficiency.application_id.in_(app_ids),
                Deficiency.status == DEFICIENCY_STATUS.OVERDUE,
            ).count()
            bucket["open_deficiencies"] += open_cnt
            bucket["overdue_deficiencies"] += overdue_cnt

    items = list(by_state.values())
    for row in items:
        row["risk_score"] = row["overdue_deficiencies"] * 3 + row["high_risk_apps"] * 2 + row["open_deficiencies"]
    items.sort(key=lambda r: r["risk_score"], reverse=True)
    return jsonify({"items": items}), 200


@admin_bp.get("/compliance")
@role_required(ROLES.ADMIN)
def compliance_monitor():
    state_filter = request.args.get("state", "").strip()
    risk_filter = request.args.get("risk_level", "").strip()
    search = request.args.get("search", "").strip()

    rows = _build_compliance_rows(state_filter=state_filter, risk_filter=risk_filter, search=search)
    sort_param = request.args.get("sort", "compliance_score").strip()
    desc = sort_param.startswith("-")
    field = sort_param[1:] if desc else sort_param
    if field in ("compliance_score", "overdue_deficiencies", "open_deficiencies", "institution_name", "state"):
        rows.sort(key=lambda r: r[field], reverse=desc)

    page, page_size = parse_pagination_args(request.args)
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]
    total_pages = max(1, (total + page_size - 1) // page_size)
    return (
        jsonify(
            {
                "items": paged,
                "pagination": {
                    "page": page,
                    "page_size": page_size,
                    "total": total,
                    "total_pages": total_pages,
                },
            }
        ),
        200,
    )


@admin_bp.get("/institutions/<string:institution_id>")
@role_required(ROLES.ADMIN)
def institution_details(institution_id: str):
    institution = Institution.query.filter_by(id=institution_id).first()
    if not institution:
        raise ApiError("Institution not found", status=404, code="NOT_FOUND")

    applications = (
        Application.query.filter_by(institution_id=institution.id)
        .order_by(Application.updated_at.desc(), Application.id.asc())
        .limit(10)
        .all()
    )
    deficiencies = (
        Deficiency.query.join(Application)
        .filter(Application.institution_id == institution.id)
        .order_by(Deficiency.created_at.desc(), Deficiency.id.asc())
        .limit(10)
        .all()
    )
    timeline = (
        ApplicationStatusHistory.query.join(Application)
        .filter(Application.institution_id == institution.id)
        .order_by(ApplicationStatusHistory.created_at.desc(), ApplicationStatusHistory.id.desc())
        .limit(8)
        .all()
    )
    return jsonify({
        "applications": [serialize_application(application) for application in applications],
        "deficiencies": [serialize_deficiency(deficiency) for deficiency in deficiencies],
        "timeline": [serialize_status_history(event) for event in timeline],
    }), 200


@admin_bp.post("/reminders")
@role_required(ROLES.ADMIN)
def send_reminder():
    admin_user = get_current_user_record()
    payload = _reminder_schema.load(request.get_json(silent=True) or {})
    message_template = payload["message"].strip()
    channels = payload["channels"]
    institution_ids = list(dict.fromkeys(payload.get("institution_ids") or []))

    recipients_by_institution: dict[str, list[User]] = {}
    app_id = payload.get("application_id")
    def_id = payload.get("deficiency_id")
    inst_id = payload.get("institution_id")

    if institution_ids:
        institutions = Institution.query.filter(Institution.id.in_(institution_ids)).all()
        if len(institutions) != len(institution_ids):
            raise ApiError("One or more institutions were not found", status=404, code="NOT_FOUND")
        for inst in institutions:
            recipients_by_institution[inst.id] = [
                user for user in inst.users.all() if user.role == ROLES.COLLEGE and user.is_active
            ]
    elif inst_id:
        inst = Institution.query.filter_by(id=inst_id).first()
        if not inst:
            raise ApiError("Institution not found", status=404, code="NOT_FOUND")
        recipients_by_institution[inst.id] = [
            user for user in inst.users.all() if user.role == ROLES.COLLEGE and user.is_active
        ]
    elif app_id:
        app_rec = Application.query.filter_by(id=app_id).first()
        if not app_rec:
            raise ApiError("Application not found", status=404, code="NOT_FOUND")
        if app_rec.college_user and app_rec.college_user.is_active:
            recipients_by_institution.setdefault(app_rec.institution_id, []).append(app_rec.college_user)
        if def_id:
            def_rec = Deficiency.query.filter_by(id=def_id, application_id=app_id).first()
            if not def_rec:
                raise ApiError("Deficiency not found for this application", status=404, code="NOT_FOUND")
    elif def_id:
        def_rec = Deficiency.query.filter_by(id=def_id).first()
        if not def_rec:
            raise ApiError("Deficiency not found", status=404, code="NOT_FOUND")
        app_rec = def_rec.application
        if app_rec and app_rec.college_user and app_rec.college_user.is_active:
            recipients_by_institution.setdefault(app_rec.institution_id, []).append(app_rec.college_user)
    else:
        # Target all colleges with open or overdue deficiencies
        pending = (
            db.session.query(Institution, User)
            .join(Application, Application.institution_id == Institution.id)
            .join(Deficiency, Deficiency.application_id == Application.id)
            .join(User, User.institution_id == Institution.id)
            .filter(
                Deficiency.status.in_([DEFICIENCY_STATUS.OPEN, DEFICIENCY_STATUS.OVERDUE]),
                User.role == ROLES.COLLEGE,
                User.is_active.is_(True),
            )
            .all()
        )
        for inst, recipient in pending:
            recipients_by_institution.setdefault(inst.id, []).append(recipient)

    email_configured = bool(
        current_app.config.get("SMTP_HOST") and current_app.config.get("SMTP_FROM_ADDRESS")
    )
    email_skipped = "email" in channels and not email_configured

    recipients_sent = {}
    for institution_id, recipients in recipients_by_institution.items():
        inst = Institution.query.filter_by(id=institution_id).first()
        pending_deficiency = (
            Deficiency.query.join(Application)
            .filter(
                Application.institution_id == institution_id,
                Deficiency.status.in_([DEFICIENCY_STATUS.OPEN, DEFICIENCY_STATUS.OVERDUE]),
            )
            .order_by(Deficiency.due_date.asc())
            .first()
        )
        selected_deficiency = Deficiency.query.filter_by(id=def_id).first() if def_id else None
        due_date = (
            selected_deficiency.due_date
            if selected_deficiency
            else pending_deficiency.due_date
            if pending_deficiency
            else None
        )
        if due_date is None:
            deadline_query = Application.query.filter(
                Application.institution_id == institution_id,
                Application.deadline_at.isnot(None),
            )
            if app_id:
                deadline_query = deadline_query.filter(Application.id == app_id)
            nearest_deadline = deadline_query.order_by(Application.deadline_at.asc()).first()
            due_date = nearest_deadline.deadline_at if nearest_deadline else None
        if due_date and due_date.tzinfo is None:
            due_date = due_date.replace(tzinfo=timezone.utc)
        days_left = str((due_date.date() - utcnow().date()).days) if due_date else "N/A"
        formatted_deadline = due_date.date().isoformat() if due_date else "Not available"
        rendered_message = (
            message_template.replace("{college}", inst.name if inst else institution_id)
            .replace("{deadline}", formatted_deadline)
            .replace("{days_left}", days_left)
        )
        for recipient in {user.id: user for user in recipients}.values():
            if "in_app" in channels:
                create_notification(
                    user_id=recipient.id,
                    ntype=NOTIFICATION_TYPE.DEADLINE,
                    title="Compliance reminder from ComplyDesk Admin",
                    message=rendered_message,
                    target_type="deficiency" if def_id else "application",
                    application_id=app_id,
                    deficiency_id=def_id,
                )
            if "email" in channels and email_configured:
                send_email(
                    recipient=recipient.email,
                    subject="Compliance reminder from ComplyDesk Admin",
                    body=rendered_message,
                )
            if "in_app" in channels or ("email" in channels and email_configured):
                recipients_sent[recipient.id] = recipient

    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="admin.reminder_sent",
        target_type="notification_batch",
        target_id=app_id or def_id or inst_id or ",".join(institution_ids) or "pending_colleges",
        before_state=None,
        after_state={
            "sent_count": len(recipients_sent),
            "channels": channels,
            "email_skipped": email_skipped,
            "message": message_template,
        },
    )
    db.session.commit()
    return jsonify({
        "sent_count": len(recipients_sent),
        "recipient_ids": list(recipients_sent),
        "email_skipped": email_skipped,
    }), 200


@admin_bp.post("/jobs/run")
@role_required(ROLES.ADMIN)
def trigger_scheduled_jobs():
    admin_user = get_current_user_record()
    summary = run_all_scheduled_jobs()
    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="admin.jobs_triggered",
        target_type="scheduler",
        target_id="all",
        before_state=None,
        after_state=summary,
    )
    db.session.commit()
    return jsonify(summary), 200


@admin_bp.get("/alert-rules")
@role_required(ROLES.ADMIN)
def list_alert_rules():
    query = AlertRule.query.order_by(AlertRule.created_at.desc())
    page, page_size = parse_pagination_args(request.args)
    return jsonify(paginate_query(query, page, page_size, _serialize_alert_rule)), 200


@admin_bp.post("/alert-rules")
@role_required(ROLES.ADMIN)
def create_alert_rule():
    admin_user = get_current_user_record()
    payload = _alert_create_schema.load(request.get_json(silent=True) or {})
    name = payload["name"].strip()
    if AlertRule.query.filter(db.func.lower(AlertRule.name) == name.lower()).first():
        raise ApiError("An alert rule with this name already exists", status=409, code="RULE_EXISTS")

    rule = AlertRule(
        id=f"rule-{uuid.uuid4().hex[:8]}",
        name=name,
        trigger_type=payload["trigger_type"],
        days_before_due=payload.get("days_before_due"),
        channels=payload.get("channels") or ["in_app"],
        target_role=payload.get("target_role", ROLES.COLLEGE),
        is_active=payload.get("is_active", True),
        created_by_id=admin_user.id,
    )
    db.session.add(rule)
    db.session.flush()

    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="alert_rule.created",
        target_type="alert_rule",
        target_id=rule.id,
        before_state=None,
        after_state=_serialize_alert_rule(rule),
    )
    db.session.commit()
    return jsonify({"rule": _serialize_alert_rule(rule)}), 201


@admin_bp.patch("/alert-rules/<string:rule_id>")
@role_required(ROLES.ADMIN)
def update_alert_rule(rule_id: str):
    admin_user = get_current_user_record()
    rule = AlertRule.query.filter_by(id=rule_id).first()
    if not rule:
        raise ApiError("Alert rule not found", status=404, code="NOT_FOUND")

    payload = _alert_update_schema.load(request.get_json(silent=True) or {})
    before = _serialize_alert_rule(rule)

    for field in ("name", "trigger_type", "days_before_due", "channels", "target_role", "is_active"):
        if field in payload:
            val = payload[field].strip() if field == "name" else payload[field]
            setattr(rule, field, val)

    after = _serialize_alert_rule(rule)
    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="alert_rule.updated",
        target_type="alert_rule",
        target_id=rule.id,
        before_state=before,
        after_state=after,
    )
    db.session.commit()
    return jsonify({"rule": after}), 200


@admin_bp.delete("/alert-rules/<string:rule_id>")
@role_required(ROLES.ADMIN)
def delete_alert_rule(rule_id: str):
    admin_user = get_current_user_record()
    rule = AlertRule.query.filter_by(id=rule_id).first()
    if not rule:
        raise ApiError("Alert rule not found", status=404, code="NOT_FOUND")

    before = _serialize_alert_rule(rule)
    db.session.delete(rule)
    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="alert_rule.deleted",
        target_type="alert_rule",
        target_id=rule_id,
        before_state=before,
        after_state=None,
    )
    db.session.commit()
    return jsonify({"ok": True, "id": rule_id}), 200


@admin_bp.get("/checklists")
@role_required(ROLES.ADMIN)
def list_checklist_rules():
    query = ChecklistRule.query
    app_type = request.args.get("application_type", "").strip()
    if app_type:
        query = query.filter(ChecklistRule.application_type == app_type)

    active = request.args.get("is_active", "").strip().lower()
    if active in ("true", "false"):
        query = query.filter(ChecklistRule.is_active.is_(active == "true"))

    query = query.order_by(ChecklistRule.application_type.asc(), ChecklistRule.document_type.asc())
    page, page_size = parse_pagination_args(request.args, default_page_size=50)
    return jsonify(paginate_query(query, page, page_size, _serialize_checklist_rule)), 200


@admin_bp.post("/checklists")
@role_required(ROLES.ADMIN)
def create_checklist_rule():
    admin_user = get_current_user_record()
    payload = _checklist_create_schema.load(request.get_json(silent=True) or {})
    app_type = payload["application_type"].strip()
    doc_type = payload["document_type"].strip()

    if ChecklistRule.query.filter_by(application_type=app_type, document_type=doc_type).first():
        raise ApiError("Checklist rule already exists for this application and document type", status=409, code="RULE_EXISTS")

    rule = ChecklistRule(
        id=f"chk-{uuid.uuid4().hex[:8]}",
        application_type=app_type,
        document_type=doc_type,
        is_required=payload.get("is_required", True),
        required_fields=payload.get("required_fields", []),
        validity_days=payload.get("validity_days"),
        is_active=payload.get("is_active", True),
        updated_by_id=admin_user.id,
    )
    db.session.add(rule)
    db.session.flush()

    after = _serialize_checklist_rule(rule)
    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="checklist_rule.created",
        target_type="checklist_rule",
        target_id=rule.id,
        before_state=None,
        after_state=after,
    )
    db.session.commit()
    return jsonify({"rule": after}), 201


@admin_bp.patch("/checklists/<string:rule_id>")
@role_required(ROLES.ADMIN)
def update_checklist_rule(rule_id: str):
    admin_user = get_current_user_record()
    rule = ChecklistRule.query.filter_by(id=rule_id).first()
    if not rule:
        raise ApiError("Checklist rule not found", status=404, code="NOT_FOUND")

    payload = _checklist_update_schema.load(request.get_json(silent=True) or {})
    before = _serialize_checklist_rule(rule)
    for field in ("is_required", "required_fields", "validity_days", "is_active"):
        if field in payload:
            setattr(rule, field, payload[field])
    rule.updated_by_id = admin_user.id

    after = _serialize_checklist_rule(rule)
    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="checklist_rule.updated",
        target_type="checklist_rule",
        target_id=rule.id,
        before_state=before,
        after_state=after,
    )
    db.session.commit()
    return jsonify({"rule": after}), 200


@admin_bp.delete("/checklists/<string:rule_id>")
@role_required(ROLES.ADMIN)
def delete_checklist_rule(rule_id: str):
    admin_user = get_current_user_record()
    rule = ChecklistRule.query.filter_by(id=rule_id).first()
    if not rule:
        raise ApiError("Checklist rule not found", status=404, code="NOT_FOUND")

    before = _serialize_checklist_rule(rule)
    db.session.delete(rule)
    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="checklist_rule.deleted",
        target_type="checklist_rule",
        target_id=rule_id,
        before_state=before,
        after_state=None,
    )
    db.session.commit()
    return jsonify({"ok": True, "id": rule_id}), 200


@admin_bp.get("/users")
@role_required(ROLES.ADMIN)
def list_users():
    query = User.query
    role_filter = request.args.get("role", "").strip()
    if role_filter:
        query = query.filter(User.role == role_filter)

    active = request.args.get("is_active", "").strip().lower()
    if active in ("true", "false"):
        query = query.filter(User.is_active.is_(active == "true"))

    search = request.args.get("search", "").strip()
    if search:
        like = f"%{search}%"
        query = query.filter(or_(User.name.ilike(like), User.email.ilike(like), User.state.ilike(like)))

    query = query.order_by(User.created_at.desc())
    page, page_size = parse_pagination_args(request.args)
    return jsonify(paginate_query(query, page, page_size, lambda u: u.to_dict(include_preferences=False))), 200


@admin_bp.patch("/users/<string:user_id>")
@role_required(ROLES.ADMIN)
def update_user(user_id: str):
    admin_user = get_current_user_record()
    target = User.query.filter_by(id=user_id).first()
    if not target:
        raise ApiError("User not found", status=404, code="NOT_FOUND")

    payload = _user_update_schema.load(request.get_json(silent=True) or {})
    if target.id == admin_user.id and payload.get("is_active") is False:
        raise ApiError("You cannot deactivate your own account", status=400, code="SELF_DEACTIVATION_BLOCKED")
    if target.id == admin_user.id and "role" in payload and payload["role"] != admin_user.role:
        raise ApiError("You cannot change your own role", status=400, code="SELF_ROLE_CHANGE_BLOCKED")

    before = {"name": target.name, "role": target.role, "is_active": target.is_active, "phone": target.phone}
    if "name" in payload:
        target.name = payload["name"].strip()
    if "role" in payload:
        target.role = payload["role"]
    if "is_active" in payload:
        target.is_active = payload["is_active"]
    if "phone" in payload:
        target.phone = payload["phone"].strip()

    after = {"name": target.name, "role": target.role, "is_active": target.is_active, "phone": target.phone}
    record_audit(
        user_id=admin_user.id,
        user_role=admin_user.role,
        action="user.updated",
        target_type="user",
        target_id=target.id,
        before_state=before,
        after_state=after,
    )
    db.session.commit()
    return jsonify({"user": target.to_dict(include_preferences=False)}), 200


@admin_bp.get("/audit-logs")
@role_required(ROLES.ADMIN)
def list_audit_logs():
    query = AuditLog.query
    for arg, col in (
        ("action", AuditLog.action),
        ("user_role", AuditLog.user_role),
        ("target_type", AuditLog.target_type),
        ("target_id", AuditLog.target_id),
    ):
        val = request.args.get(arg, "").strip()
        if val:
            query = query.filter(col == val)

    search = request.args.get("search", "").strip()
    if search:
        like = f"%{search}%"
        query = query.filter(or_(AuditLog.action.ilike(like), AuditLog.target_id.ilike(like), AuditLog.target_type.ilike(like)))

    query = query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    page, page_size = parse_pagination_args(request.args, default_page_size=25)
    return jsonify(paginate_query(query, page, page_size, _serialize_audit_log)), 200


@admin_bp.get("/reports")
@role_required(ROLES.ADMIN)
def generate_report():
    report_type = request.args.get("report_type", "compliance").strip().lower()
    fmt = request.args.get("format", "json").strip().lower()
    state_filter = request.args.get("state", "").strip()

    if report_type == "applications":
        query = Application.query.join(Institution, Application.institution_id == Institution.id)
        if state_filter:
            query = query.filter(Institution.state == state_filter)
        rows = [
            {
                "application_id": a.id,
                "institution_name": a.institution.name if a.institution else "",
                "state": a.institution.state if a.institution else "",
                "type": a.type,
                "status": a.status,
                "risk": a.risk,
                "submitted_at": to_iso_utc(a.submitted_at) or "",
                "deadline_at": to_iso_utc(a.deadline_at) or "",
            }
            for a in query.order_by(Application.id.asc()).all()
        ]
    elif report_type == "deficiencies":
        query = Deficiency.query.join(Application, Deficiency.application_id == Application.id).join(
            Institution, Application.institution_id == Institution.id
        )
        if state_filter:
            query = query.filter(Institution.state == state_filter)
        rows = [
            {
                "deficiency_id": d.id,
                "application_id": d.application_id,
                "institution_name": d.application.institution.name if d.application and d.application.institution else "",
                "document_name": d.document_name,
                "title": d.title,
                "status": d.status,
                "due_date": to_iso_utc(d.due_date) or "",
            }
            for d in query.order_by(Deficiency.id.asc()).all()
        ]
    else:
        report_type = "compliance"
        rows = _build_compliance_rows(state_filter=state_filter)

    if fmt == "csv":
        output = io.StringIO()
        if rows:
            writer = csv.DictWriter(output, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        else:
            output.write("no_data\n")
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-Disposition": f'attachment; filename="complydesk-{report_type}-report.csv"'},
        )

    return (
        jsonify(
            {
                "report_type": report_type,
                "generated_at": to_iso_utc(utcnow()),
                "total_rows": len(rows),
                "rows": rows,
            }
        ),
        200,
    )
