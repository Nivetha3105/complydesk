from flask import jsonify
from marshmallow import ValidationError
from sqlalchemy.exc import SQLAlchemyError
from werkzeug.exceptions import HTTPException

from ..extensions import jwt


class ApiError(Exception):
    def __init__(self, message: str, status: int = 400, code: str = "BAD_REQUEST", details=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code
        self.details = details


def error_response(status: int, code: str, message: str, details=None):
    payload = {
        "status": status,
        "code": code,
        "message": message,
        "details": details,
        "error": {
            "code": code,
            "message": message,
            "details": details,
        },
    }
    return jsonify(payload), status


def register_error_handlers(app):
    @app.errorhandler(ApiError)
    def handle_api_error(err: ApiError):
        return error_response(err.status, err.code, err.message, err.details)

    @app.errorhandler(ValidationError)
    def handle_validation_error(err: ValidationError):
        return error_response(400, "VALIDATION_ERROR", "Validation failed", err.messages)

    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        code = err.name.upper().replace(" ", "_") if err.name else f"HTTP_{err.code}"
        return error_response(err.code or 500, code, err.description or "Request failed", None)

    @app.errorhandler(SQLAlchemyError)
    def handle_sqlalchemy_error(err: SQLAlchemyError):
        app.logger.exception("Database error: %s", err)
        return error_response(500, "DATABASE_ERROR", "A database error occurred", None)

    @app.errorhandler(Exception)
    def handle_unexpected_error(err: Exception):
        app.logger.exception("Unhandled error: %s", err)
        return error_response(500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred", None)

    @jwt.unauthorized_loader
    def handle_missing_token(reason: str):
        return error_response(401, "UNAUTHORIZED", "Authentication token is required", {"reason": reason})

    @jwt.invalid_token_loader
    def handle_invalid_token(reason: str):
        return error_response(401, "INVALID_TOKEN", "Invalid authentication token", {"reason": reason})

    @jwt.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return error_response(401, "TOKEN_EXPIRED", "Session expired", None)

    @jwt.revoked_token_loader
    def handle_revoked_token(_jwt_header, _jwt_payload):
        return error_response(401, "TOKEN_REVOKED", "Authentication token has been revoked", None)
