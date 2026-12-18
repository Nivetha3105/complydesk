import uuid

from werkzeug.security import check_password_hash, generate_password_hash

from ..constants import DEFAULT_NOTIFICATION_PREFERENCES
from ..extensions import db
from ..utils.time import to_iso_utc, utcnow


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.String(36), primary_key=True, default=lambda: f"usr-{uuid.uuid4().hex[:10]}")
    email = db.Column(db.String(255), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    name = db.Column(db.String(150), nullable=False)
    phone = db.Column(db.String(30), nullable=True, default="")
    role = db.Column(db.String(20), nullable=False, index=True)
    institution_id = db.Column(db.String(36), db.ForeignKey("institutions.id"), nullable=True, index=True)
    state = db.Column(db.String(80), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    notification_preferences = db.Column(
        db.JSON,
        nullable=False,
        default=lambda: dict(DEFAULT_NOTIFICATION_PREFERENCES),
    )
    last_login = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    institution = db.relationship("Institution", back_populates="users")
    notifications = db.relationship("Notification", back_populates="user", cascade="all, delete-orphan")

    def set_password(self, raw_password: str):
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def to_dict(self, include_preferences: bool = False) -> dict:
        data = {
            "id": self.id,
            "email": self.email,
            "name": self.name,
            "phone": self.phone or "",
            "role": self.role,
            "institution_name": self.institution.name if self.institution else None,
            "state": self.state or (self.institution.state if self.institution else ""),
            "contact_person": self.name,
            "last_login": to_iso_utc(self.last_login),
            "is_active": self.is_active,
        }
        if include_preferences:
            data["notification_preferences"] = self.notification_preferences or DEFAULT_NOTIFICATION_PREFERENCES
        return data
