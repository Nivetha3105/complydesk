from flask import Blueprint

from .admin import admin_bp
from .applications import applications_bp
from .auth import auth_bp
from .deficiencies import deficiencies_bp
from .health import health_bp
from .notifications import notifications_bp
from .profile import profile_bp
from .queries import queries_bp
from .reviewer import reviewer_bp
from .uploads import uploads_bp

api_bp = Blueprint("api", __name__, url_prefix="/api")
api_bp.register_blueprint(health_bp)
api_bp.register_blueprint(auth_bp)
api_bp.register_blueprint(profile_bp)
api_bp.register_blueprint(applications_bp)
api_bp.register_blueprint(uploads_bp)
api_bp.register_blueprint(deficiencies_bp)
api_bp.register_blueprint(queries_bp)
api_bp.register_blueprint(notifications_bp)
api_bp.register_blueprint(reviewer_bp)
api_bp.register_blueprint(admin_bp)
