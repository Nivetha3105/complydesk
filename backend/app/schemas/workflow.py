from marshmallow import Schema, fields, validate

from ..constants import NOTIFICATION_TYPE


class UpdateProfileSchema(Schema):
    name = fields.Str(required=True, validate=validate.Length(min=2, max=150))
    phone = fields.Str(load_default="", validate=validate.Length(max=30))


class ChangePasswordSchema(Schema):
    current_password = fields.Str(required=True, validate=validate.Length(min=1, max=128))
    new_password = fields.Str(required=True, validate=validate.Length(min=8, max=128))


class NotificationTypesSchema(Schema):
    Deadline = fields.Bool(load_default=True)
    Query = fields.Bool(load_default=True)
    Status = fields.Bool(load_default=True)


class NotificationPreferencesSchema(Schema):
    in_app = fields.Bool(required=True)
    email = fields.Bool(required=True)
    types = fields.Nested(NotificationTypesSchema, required=True)


class SubmitDeficiencyFixSchema(Schema):
    document_id = fields.Str(load_default=None, allow_none=True)
    resolution_note = fields.Str(load_default="", validate=validate.Length(max=1000))


class CloseDeficiencySchema(Schema):
    resolution_note = fields.Str(load_default="Verified and closed", validate=validate.Length(max=1000))


class CreateQuerySchema(Schema):
    message = fields.Str(required=True, validate=validate.Length(min=2, max=2000))
    deficiency_id = fields.Str(load_default=None, allow_none=True)


class AssignReviewerSchema(Schema):
    reviewer_id = fields.Str(load_default=None, allow_none=True)


class FindingDecisionSchema(Schema):
    decision = fields.Str(required=True, validate=validate.OneOf(["accepted", "overridden"]))
    override_reason = fields.Str(load_default=None, allow_none=True, validate=validate.Length(max=1000))


class AddDeficiencySchema(Schema):
    title = fields.Str(required=True, validate=validate.Length(min=3, max=255))
    document_name = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    due_date = fields.DateTime(required=True)
    remarks = fields.Str(load_default="", validate=validate.Length(max=1000))
    document_id = fields.Str(load_default=None, allow_none=True)


class ApproveApplicationSchema(Schema):
    reason = fields.Str(load_default="Approved after review", validate=validate.Length(max=1000))


class RejectApplicationSchema(Schema):
    reason = fields.Str(required=True, validate=validate.Length(min=3, max=1000))


class ReviewerNoteSchema(Schema):
    note = fields.Str(required=True, validate=validate.Length(min=2, max=2000))
