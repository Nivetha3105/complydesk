import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask

from .config import BaseConfig
from .extensions import cors, db, jwt, migrate
from .jobs.scheduler import init_scheduler
from .routes import api_bp
from .utils.errors import register_error_handlers


def create_app(config_object=None):
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if env_path.exists():
        load_dotenv(env_path)

    app = Flask(__name__)
    app.config.from_object(config_object or BaseConfig)

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/.*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=False,
    )

    # Ensure all models are imported for SQLAlchemy / Alembic metadata discovery
    from . import models  # noqa: F401

    app.register_blueprint(api_bp)
    register_error_handlers(app)
    init_scheduler(app)

    return app
