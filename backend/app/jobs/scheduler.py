import os
from datetime import timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.exc import IntegrityError

from ..constants import DEFICIENCY_STATUS, NOTIFICATION_TYPE, RISK_LEVEL, ROLES
from ..extensions import db
from ..models.application import Application
from ..models.institution import Institution
from ..models.rules_alerts import AlertRule, SentAlert
from ..models.user import User
from ..models.workflow import Deficiency
from ..services.notifications import create_notification
from ..utils.audit import record_audit
from ..utils.time import to_iso_utc, utcnow

_scheduler: BackgroundScheduler | None = None


def _as_utc(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        from datetime import timezone

        return dt.replace(tzinfo=timezone.utc)
    return dt


def mark_overdue_deficiencies(now=None) -> dict:
    """Scheduled job: mark Open deficiencies whose due_date has passed as Overdue."""
    now = now or utcnow()
    open_defs = Deficiency.query.filter(Deficiency.status == DEFICIENCY_STATUS.OPEN).all()
    marked_ids = []

    for def_rec in open_defs:
        due = _as_utc(def_rec.due_date)
        if due and due < now:
            before = {"status": def_rec.status}
            def_rec.status = DEFICIENCY_STATUS.OVERDUE
            marked_ids.append(def_rec.id)

            if def_rec.application and def_rec.application.institution:
                def_rec.application.institution.risk_level = RISK_LEVEL.HIGH

            record_audit(
                user_id=None,
                user_role="system",
                action="deficiency.marked_overdue",
                target_type="deficiency",
                target_id=def_rec.id,
                before_state=before,
                after_state={"status": DEFICIENCY_STATUS.OVERDUE, "due_date": to_iso_utc(due)},
            )

    db.session.flush()
    return {"marked_overdue": len(marked_ids), "deficiency_ids": marked_ids}


def _record_and_send_alert(*, rule: AlertRule, def_rec: Deficiency, recipient: User, title: str, message: str) -> bool:
    """Idempotently record SentAlert and create in-app notification if not already sent."""
    already = SentAlert.query.filter_by(
        alert_rule_id=rule.id,
        deficiency_id=def_rec.id,
        recipient_user_id=recipient.id,
    ).first()
    if already:
        return False

    channel_str = ",".join(rule.channels or ["in_app"])
    try:
        with db.session.begin_nested():
            sent = SentAlert(
                alert_rule_id=rule.id,
                deficiency_id=def_rec.id,
                recipient_user_id=recipient.id,
                channel=channel_str,
                sent_at=utcnow(),
            )
            db.session.add(sent)
            db.session.flush()
    except IntegrityError:
        return False

    if "in_app" in (rule.channels or ["in_app"]):
        create_notification(
            user_id=recipient.id,
            ntype=NOTIFICATION_TYPE.DEADLINE,
            title=title,
            message=message,
            target_type="deficiency",
            application_id=def_rec.application_id,
            deficiency_id=def_rec.id,
        )

    record_audit(
        user_id=None,
        user_role="system",
        action="alert.dispatched",
        target_type="deficiency",
        target_id=def_rec.id,
        before_state=None,
        after_state={
            "alert_rule_id": rule.id,
            "recipient_user_id": recipient.id,
            "channel": channel_str,
        },
    )
    return True


def process_deadline_reminders(now=None) -> dict:
    """Scheduled job: dispatch upcoming deadline reminders idempotently per (rule, deficiency, recipient)."""
    now = now or utcnow()
    rules = AlertRule.query.filter_by(is_active=True, trigger_type="deadline_upcoming").all()
    open_defs = Deficiency.query.filter(Deficiency.status == DEFICIENCY_STATUS.OPEN).all()
    sent_count = 0

    for rule in rules:
        window_days = rule.days_before_due if rule.days_before_due is not None else 7
        cutoff = now + timedelta(days=window_days)

        for def_rec in open_defs:
            due = _as_utc(def_rec.due_date)
            if not due or due < now or due > cutoff:
                continue
            app_rec = def_rec.application
            if not app_rec:
                continue

            recipients = []
            if rule.target_role == ROLES.COLLEGE and app_rec.college_user:
                recipients = [app_rec.college_user]
            elif rule.target_role == ROLES.REVIEWER and app_rec.reviewer:
                recipients = [app_rec.reviewer]
            elif rule.target_role == ROLES.ADMIN:
                recipients = User.query.filter_by(role=ROLES.ADMIN, is_active=True).all()

            for recipient in recipients:
                if not recipient.is_active:
                    continue
                if _record_and_send_alert(
                    rule=rule,
                    def_rec=def_rec,
                    recipient=recipient,
                    title=f"Deadline reminder: {def_rec.id} ({def_rec.document_name})",
                    message=f"{def_rec.title} on {def_rec.application_id} is due by {to_iso_utc(due)}.",
                ):
                    sent_count += 1

    db.session.flush()
    return {"reminders_sent": sent_count}


def process_overdue_escalations(now=None) -> dict:
    """Scheduled job: escalate Overdue deficiencies idempotently."""
    _ = now or utcnow()
    rules = AlertRule.query.filter_by(is_active=True, trigger_type="overdue").all()
    overdue_defs = Deficiency.query.filter(Deficiency.status == DEFICIENCY_STATUS.OVERDUE).all()
    escalated_count = 0

    for rule in rules:
        for def_rec in overdue_defs:
            app_rec = def_rec.application
            if not app_rec:
                continue

            if rule.target_role == ROLES.COLLEGE and app_rec.college_user:
                recipients = [app_rec.college_user]
            elif rule.target_role == ROLES.REVIEWER and app_rec.reviewer:
                recipients = [app_rec.reviewer]
            else:
                recipients = User.query.filter_by(role=ROLES.ADMIN, is_active=True).all()

            for recipient in recipients:
                if not recipient.is_active:
                    continue
                if _record_and_send_alert(
                    rule=rule,
                    def_rec=def_rec,
                    recipient=recipient,
                    title=f"Overdue escalation: {def_rec.id}",
                    message=f"{def_rec.document_name} on {def_rec.application_id} has passed its compliance deadline.",
                ):
                    escalated_count += 1

    db.session.flush()
    return {"escalations_sent": escalated_count}


def run_all_scheduled_jobs(now=None) -> dict:
    now = now or utcnow()
    overdue_res = mark_overdue_deficiencies(now=now)
    reminder_res = process_deadline_reminders(now=now)
    escalation_res = process_overdue_escalations(now=now)
    db.session.commit()
    return {
        **overdue_res,
        **reminder_res,
        **escalation_res,
    }


def init_scheduler(app):
    global _scheduler
    if not app.config.get("SCHEDULER_ENABLED") or app.config.get("TESTING"):
        return None
    if app.debug and os.environ.get("WERKZEUG_RUN_MAIN") != "true":
        return None
    if _scheduler and _scheduler.running:
        return _scheduler

    scheduler = BackgroundScheduler(timezone="UTC")

    def _job_wrapper(fn):
        with app.app_context():
            fn()
            db.session.commit()

    scheduler.add_job(lambda: _job_wrapper(mark_overdue_deficiencies), "interval", minutes=15, id="mark_overdue")
    scheduler.add_job(lambda: _job_wrapper(process_deadline_reminders), "interval", minutes=30, id="deadline_reminders")
    scheduler.add_job(lambda: _job_wrapper(process_overdue_escalations), "interval", minutes=30, id="overdue_escalations")
    scheduler.start()
    _scheduler = scheduler
    return scheduler
