import smtplib
import ssl
from email.message import EmailMessage

from flask import current_app

from ..utils.errors import ApiError


def send_email(*, recipient: str, subject: str, body: str) -> None:
    host = current_app.config.get("SMTP_HOST")
    sender = current_app.config.get("SMTP_FROM_ADDRESS")
    if not host or not sender:
        raise ApiError(
            "Email reminders are unavailable because SMTP is not configured.",
            status=503,
            code="EMAIL_NOT_CONFIGURED",
        )

    message = EmailMessage()
    message["From"] = sender
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)

    try:
        with smtplib.SMTP(host, current_app.config["SMTP_PORT"], timeout=10) as server:
            if current_app.config.get("SMTP_USE_TLS", True):
                server.starttls(context=ssl.create_default_context())
            username = current_app.config.get("SMTP_USERNAME")
            if username:
                server.login(username, current_app.config.get("SMTP_PASSWORD", ""))
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        raise ApiError(
            "Email reminder delivery failed.",
            status=502,
            code="EMAIL_DELIVERY_FAILED",
        ) from error
