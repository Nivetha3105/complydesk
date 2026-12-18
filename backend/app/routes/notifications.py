from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from ..extensions import db
from ..models.rules_alerts import Notification
from ..services.notifications import serialize_notification
from ..utils.auth import get_current_user_record, role_required
from ..utils.errors import ApiError
from ..utils.pagination import paginate_query, parse_pagination_args

notifications_bp = Blueprint("notifications", __name__, url_prefix="/notifications")


@notifications_bp.get("")
@role_required()
def list_notifications():
    user = get_current_user_record()
    query = Notification.query.filter_by(user_id=user.id)

    ntype = request.args.get("type", "").strip()
    if ntype:
        query = query.filter(Notification.type == ntype)

    unread_only = request.args.get("unreadOnly", "").strip().lower()
    if unread_only in ("true", "1", "yes"):
        query = query.filter(Notification.is_read.is_(False))

    search = request.args.get("search", "").strip()
    if search:
        like = f"%{search}%"
        query = query.filter(or_(Notification.title.ilike(like), Notification.message.ilike(like)))

    sort_param = request.args.get("sort", "-created_at").strip()
    if sort_param == "created_at":
        query = query.order_by(Notification.created_at.asc())
    else:
        query = query.order_by(Notification.created_at.desc())

    page, page_size = parse_pagination_args(request.args, default_page_size=50)
    return jsonify(paginate_query(query, page, page_size, serialize_notification)), 200


@notifications_bp.patch("/<string:ntf_id>/read")
@role_required()
def mark_notification_read(ntf_id: str):
    user = get_current_user_record()
    ntf = Notification.query.filter_by(id=ntf_id).first()
    if not ntf:
        raise ApiError("Notification not found", status=404, code="NOT_FOUND")
    if ntf.user_id != user.id:
        raise ApiError("Not authorized", status=403, code="FORBIDDEN")

    ntf.is_read = True
    db.session.commit()
    return jsonify({"ok": True, "id": ntf.id}), 200


@notifications_bp.post("/mark-all-read")
@role_required()
def mark_all_notifications_read():
    user = get_current_user_record()
    Notification.query.filter_by(user_id=user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return jsonify({"ok": True}), 200
