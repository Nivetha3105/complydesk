from ..constants import APPLICATION_STATUS, RISK_LEVEL
from ..extensions import db
from ..utils.time import utcnow


class Application(db.Model):
    __tablename__ = "applications"

    id = db.Column(db.String(40), primary_key=True)
    institution_id = db.Column(db.String(36), db.ForeignKey("institutions.id"), nullable=False, index=True)
    college_user_id = db.Column(db.String(36), db.ForeignKey("users.id"), nullable=False, index=True)
    reviewer_id = db.Column(db.String(36), db.ForeignKey("users.id"), nullable=True, index=True)
    type = db.Column(db.String(120), nullable=False)
    academic_year = db.Column(db.String(20), nullable=False, default="2026-27")
    status = db.Column(db.String(30), nullable=False, default=APPLICATION_STATUS.DRAFT, index=True)
    risk = db.Column(db.String(20), nullable=False, default=RISK_LEVEL.LOW)
    ai_score = db.Column(db.Float, nullable=True)
    rejection_reason = db.Column(db.Text, nullable=True)
    submitted_at = db.Column(db.DateTime(timezone=True), nullable=True)
    deadline_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    institution = db.relationship("Institution", back_populates="applications")
    college_user = db.relationship("User", foreign_keys=[college_user_id])
    reviewer = db.relationship("User", foreign_keys=[reviewer_id])
    status_history = db.relationship(
        "ApplicationStatusHistory",
        back_populates="application",
        cascade="all, delete-orphan",
        order_by="ApplicationStatusHistory.created_at.asc()",
    )
    documents = db.relationship("Document", back_populates="application", cascade="all, delete-orphan")
    findings = db.relationship("DocumentFinding", back_populates="application", cascade="all, delete-orphan")
    deficiencies = db.relationship("Deficiency", back_populates="application", cascade="all, delete-orphan")
    queries = db.relationship("QueryMessage", back_populates="application", cascade="all, delete-orphan")
    reviewer_notes = db.relationship("ReviewerNote", back_populates="application", cascade="all, delete-orphan")


class ApplicationStatusHistory(db.Model):
    __tablename__ = "application_status_history"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    application_id = db.Column(
        db.String(40),
        db.ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    from_status = db.Column(db.String(30), nullable=True)
    to_status = db.Column(db.String(30), nullable=False)
    changed_by_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reason = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    application = db.relationship("Application", back_populates="status_history")
    changed_by = db.relationship("User")
