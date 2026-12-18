import uuid

from ..constants import DEFICIENCY_STATUS
from ..extensions import db
from ..utils.time import utcnow


class Deficiency(db.Model):
    __tablename__ = "deficiencies"

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"DEF-{uuid.uuid4().hex[:8].upper()}")
    application_id = db.Column(
        db.String(40),
        db.ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_id = db.Column(
        db.String(40),
        db.ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    raised_by_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    title = db.Column(db.String(255), nullable=False)
    document_name = db.Column(db.String(120), nullable=False)
    status = db.Column(db.String(30), nullable=False, default=DEFICIENCY_STATUS.OPEN, index=True)
    due_date = db.Column(db.DateTime(timezone=True), nullable=False, index=True)
    remarks = db.Column(db.Text, nullable=True)
    resolution_note = db.Column(db.Text, nullable=True)
    closed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    application = db.relationship("Application", back_populates="deficiencies")
    document = db.relationship("Document")
    raised_by = db.relationship("User")


class QueryMessage(db.Model):
    __tablename__ = "queries"

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"qry-{uuid.uuid4().hex[:10]}")
    application_id = db.Column(
        db.String(40),
        db.ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    deficiency_id = db.Column(
        db.String(40),
        db.ForeignKey("deficiencies.id", ondelete="SET NULL"),
        nullable=True,
    )
    sender_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    sender_role = db.Column(db.String(20), nullable=False)
    message = db.Column(db.Text, nullable=False)
    is_resolved = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    application = db.relationship("Application", back_populates="queries")
    deficiency = db.relationship("Deficiency")
    sender = db.relationship("User")


class ReviewerNote(db.Model):
    __tablename__ = "reviewer_notes"

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"note-{uuid.uuid4().hex[:10]}")
    application_id = db.Column(
        db.String(40),
        db.ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reviewer_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    note = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    application = db.relationship("Application", back_populates="reviewer_notes")
    reviewer = db.relationship("User")
