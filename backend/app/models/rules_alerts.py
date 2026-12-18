import uuid

from ..constants import ROLES
from ..extensions import db
from ..utils.time import utcnow


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"ntf-{uuid.uuid4().hex[:10]}")
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = db.Column(db.String(20), nullable=False)
    title = db.Column(db.String(255), nullable=False)
    message = db.Column(db.Text, nullable=False)
    is_read = db.Column(db.Boolean, nullable=False, default=False, index=True)
    target_type = db.Column(db.String(30), nullable=False, default="application")
    application_id = db.Column(
        db.String(40),
        db.ForeignKey("applications.id", ondelete="SET NULL"),
        nullable=True,
    )
    deficiency_id = db.Column(
        db.String(40),
        db.ForeignKey("deficiencies.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    user = db.relationship("User", back_populates="notifications")


class AlertRule(db.Model):
    __tablename__ = "alert_rules"

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"rule-{uuid.uuid4().hex[:8]}")
    name = db.Column(db.String(150), nullable=False, unique=True)
    trigger_type = db.Column(db.String(40), nullable=False)
    days_before_due = db.Column(db.Integer, nullable=True)
    channels = db.Column(db.JSON, nullable=False, default=lambda: ["in_app"])
    target_role = db.Column(db.String(20), nullable=False, default=ROLES.COLLEGE)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_by_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class SentAlert(db.Model):
    __tablename__ = "sent_alerts"
    __table_args__ = (
        db.UniqueConstraint("alert_rule_id", "deficiency_id", "recipient_user_id", name="uq_sent_alert_idempotent"),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    alert_rule_id = db.Column(
        db.String(40),
        db.ForeignKey("alert_rules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    deficiency_id = db.Column(
        db.String(40),
        db.ForeignKey("deficiencies.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    recipient_user_id = db.Column(
        db.String(36),
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    channel = db.Column(db.String(30), nullable=False)
    sent_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class ChecklistRule(db.Model):
    __tablename__ = "checklist_rules"
    __table_args__ = (db.UniqueConstraint("application_type", "document_type", name="uq_checklist_app_doc"),)

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"chk-{uuid.uuid4().hex[:8]}")
    application_type = db.Column(db.String(120), nullable=False, index=True)
    document_type = db.Column(db.String(120), nullable=False)
    is_required = db.Column(db.Boolean, nullable=False, default=True)
    required_fields = db.Column(db.JSON, nullable=False, default=list)
    validity_days = db.Column(db.Integer, nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    updated_by_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
