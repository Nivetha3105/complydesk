import os
import uuid
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request, send_from_directory
from werkzeug.utils import secure_filename

from ..constants import APPLICATION_STATUS, DEFICIENCY_STATUS, ROLES
from ..extensions import db
from ..models.application import Application
from ..models.document import Document
from ..models.workflow import Deficiency
from ..schemas.applications import serialize_document
from ..utils.audit import record_audit
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError

uploads_bp = Blueprint("uploads", __name__)


def _allowed_extension(filename: str) -> str:
    if "." not in filename:
        return ""
    return filename.rsplit(".", 1)[1].lower()


def _save_document_for_application(*, user, application_id: str, document_type: str, deficiency_id: str | None = None):
    app_rec = Application.query.filter_by(id=application_id).first()
    if not app_rec:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")

    if user.role == ROLES.REVIEWER and app_rec.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Application not found", status=404, code="NOT_FOUND")

    if user.role == ROLES.COLLEGE:
        owns = app_rec.college_user_id == user.id or (
            user.institution_id is not None and app_rec.institution_id == user.institution_id
        )
        if not owns:
            raise ApiError("Not authorized", status=403, code="FORBIDDEN")

    if app_rec.status in (APPLICATION_STATUS.APPROVED, APPLICATION_STATUS.REJECTED):
        raise ApiError(
            "Cannot upload documents to a finalized application",
            status=400,
            code="APPLICATION_FINALIZED",
        )

    if "file" not in request.files:
        raise ApiError("File field is required", status=400, code="FILE_REQUIRED", details={"file": "Required"})

    file_obj = request.files["file"]
    if not file_obj or not file_obj.filename:
        raise ApiError("No file selected", status=400, code="FILE_REQUIRED", details={"file": "Required"})

    original_name = secure_filename(file_obj.filename) or "document"
    ext = _allowed_extension(original_name)
    allowed = current_app.config["ALLOWED_UPLOAD_EXTENSIONS"]
    if ext not in allowed:
        raise ApiError(
            f"Unsupported file type '.{ext}'. Allowed: {', '.join(sorted(allowed))}",
            status=400,
            code="INVALID_FILE_TYPE",
            details={"allowed_extensions": sorted(allowed)},
        )

    # Read content size safely before saving
    file_obj.stream.seek(0, os.SEEK_END)
    size_bytes = file_obj.stream.tell()
    file_obj.stream.seek(0)
    if size_bytes <= 0:
        raise ApiError("Uploaded file is empty", status=400, code="EMPTY_FILE")
    max_bytes = current_app.config["MAX_CONTENT_LENGTH"]
    if size_bytes > max_bytes:
        raise ApiError("File exceeds maximum allowed size", status=413, code="FILE_TOO_LARGE")

    stored_name = f"{uuid.uuid4().hex}.{ext}"
    upload_root = Path(current_app.config["UPLOAD_FOLDER"])
    upload_root.mkdir(parents=True, exist_ok=True)
    disk_path = upload_root / stored_name
    file_obj.save(disk_path)

    doc = Document(
        id=f"doc-{uuid.uuid4().hex[:10]}",
        application_id=app_rec.id,
        uploaded_by_id=user.id,
        document_type=document_type.strip() or "Supporting Document",
        original_name=original_name,
        stored_name=stored_name,
        storage_path=stored_name,
        mime_type=file_obj.mimetype or "application/octet-stream",
        size_bytes=size_bytes,
    )
    db.session.add(doc)
    db.session.flush()

    if deficiency_id:
        def_rec = Deficiency.query.filter_by(id=deficiency_id, application_id=app_rec.id).first()
        if not def_rec:
            raise ApiError("Linked deficiency not found for this application", status=404, code="DEFICIENCY_NOT_FOUND")
        def_rec.document_id = doc.id
        if def_rec.status in (DEFICIENCY_STATUS.OPEN, DEFICIENCY_STATUS.OVERDUE):
            def_rec.status = DEFICIENCY_STATUS.FIX_SUBMITTED

    record_audit(
        user_id=user.id,
        user_role=user.role,
        action="document.uploaded",
        target_type="document",
        target_id=doc.id,
        before_state=None,
        after_state={
            "application_id": app_rec.id,
            "document_type": doc.document_type,
            "original_name": original_name,
            "size_bytes": size_bytes,
        },
    )
    db.session.commit()
    return doc


@uploads_bp.post("/uploads")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def upload_document():
    user = get_current_user_record()
    application_id = (request.form.get("application_id") or "").strip()
    if not application_id:
        raise ApiError(
            "application_id is required",
            status=400,
            code="VALIDATION_ERROR",
            details={"application_id": "Required"},
        )
    document_type = (request.form.get("document_type") or "Supporting Document").strip()
    deficiency_id = (request.form.get("deficiency_id") or "").strip() or None

    doc = _save_document_for_application(
        user=user,
        application_id=application_id,
        document_type=document_type,
        deficiency_id=deficiency_id,
    )
    payload = serialize_document(doc)
    payload["deficiency_id"] = deficiency_id
    return jsonify({"document": payload}), 201


@uploads_bp.post("/applications/<string:app_id>/documents")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def upload_application_document(app_id: str):
    user = get_current_user_record()
    document_type = (request.form.get("document_type") or "Supporting Document").strip()
    deficiency_id = (request.form.get("deficiency_id") or "").strip() or None

    doc = _save_document_for_application(
        user=user,
        application_id=app_id,
        document_type=document_type,
        deficiency_id=deficiency_id,
    )
    return jsonify({"document": serialize_document(doc)}), 201


@uploads_bp.get("/documents/<string:doc_id>/download")
@uploads_bp.get("/uploads/<string:doc_id>/download")
@role_required(ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN)
def download_document(doc_id: str):
    user = get_current_user_record()
    doc = Document.query.filter_by(id=doc_id).first()
    if not doc:
        raise ApiError("Document not found", status=404, code="NOT_FOUND")

    app_rec = Application.query.filter_by(id=doc.application_id).first()
    if user.role == ROLES.REVIEWER and app_rec and app_rec.status == APPLICATION_STATUS.DRAFT:
        raise ApiError("Document not found", status=404, code="NOT_FOUND")
    if user.role == ROLES.COLLEGE and app_rec:
        owns = app_rec.college_user_id == user.id or (
            user.institution_id is not None and app_rec.institution_id == user.institution_id
        )
        if not owns:
            raise ApiError("Not authorized", status=403, code="FORBIDDEN")

    upload_root = current_app.config["UPLOAD_FOLDER"]
    file_path = Path(upload_root) / doc.stored_name
    if not file_path.exists():
        raise ApiError("Stored file not found on disk", status=404, code="FILE_MISSING")

    return send_from_directory(
        upload_root,
        doc.stored_name,
        as_attachment=True,
        download_name=doc.original_name,
        mimetype=doc.mime_type,
    )
