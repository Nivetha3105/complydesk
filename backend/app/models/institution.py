import uuid

from ..constants import RISK_LEVEL
from ..extensions import db
from ..utils.time import utcnow


class Institution(db.Model):
    __tablename__ = "institutions"

    id = db.Column(db.String(36), primary_key=True, default=lambda: f"inst-{uuid.uuid4().hex[:10]}")
    name = db.Column(db.String(200), nullable=False, unique=True)
    code = db.Column(db.String(40), nullable=False, unique=True)
    state = db.Column(db.String(80), nullable=False, index=True)
    city = db.Column(db.String(80), nullable=True)
    contact_person = db.Column(db.String(150), nullable=False)
    contact_email = db.Column(db.String(255), nullable=False)
    contact_phone = db.Column(db.String(30), nullable=True)
    risk_level = db.Column(db.String(20), nullable=False, default=RISK_LEVEL.LOW)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    users = db.relationship("User", back_populates="institution", lazy="dynamic")
    applications = db.relationship("Application", back_populates="institution", lazy="dynamic")
