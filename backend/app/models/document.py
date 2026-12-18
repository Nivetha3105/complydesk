import uuid

from ..extensions import db
from ..utils.time import utcnow


class Document(db.Model):
    __tablename__ = "documents"

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"doc-{uuid.uuid4().hex[:10]}")
    application_id = db.Column(
        db.String(40),
        db.ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    uploaded_by_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    document_type = db.Column(db.String(120), nullable=False)
    original_name = db.Column(db.String(255), nullable=False)
    stored_name = db.Column(db.String(255), nullable=False)
    storage_path = db.Column(db.String(500), nullable=False)
    mime_type = db.Column(db.String(100), nullable=False)
    size_bytes = db.Column(db.Integer, nullable=False)
    extracted_text = db.Column(db.Text, nullable=True)
    uploaded_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    application = db.relationship("Application", back_populates="documents")
    uploaded_by = db.relationship("User")
    findings = db.relationship("DocumentFinding", back_populates="document")


class DocumentFinding(db.Model):
    __tablename__ = "document_findings"

    id = db.Column(db.String(40), primary_key=True, default=lambda: f"fnd-{uuid.uuid4().hex[:10]}")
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
    document_type = db.Column(db.String(120), nullable=False)
    result = db.Column(db.String(20), nullable=False)
    confidence_score = db.Column(db.Float, nullable=False, default=0.0)
    explanation = db.Column(db.Text, nullable=False)
    matched_fields = db.Column(db.JSON, nullable=True)
    missing_fields = db.Column(db.JSON, nullable=True)
    reviewer_decision = db.Column(db.String(20), nullable=True)
    override_reason = db.Column(db.Text, nullable=True)
    reviewed_by_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    application = db.relationship("Application", back_populates="findings")
    document = db.relationship("Document", back_populates="findings")
    reviewed_by = db.relationship("User")
