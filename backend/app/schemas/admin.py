from marshmallow import Schema, ValidationError, fields, validates_schema, validate

from ..constants import ROLES


class SendReminderSchema(Schema):
    institution_id = fields.Str(load_default=None, allow_none=True)
    institution_ids = fields.List(fields.Str(), load_default=list)
    application_id = fields.Str(load_default=None, allow_none=True)
    deficiency_id = fields.Str(load_default=None, allow_none=True)
    message = fields.Str(required=True, validate=validate.Length(min=3, max=1000))
    channels = fields.List(
        fields.Str(validate=validate.OneOf(["in_app", "email"])),
        load_default=["in_app"],
        validate=validate.Length(min=1),
    )

    @validates_schema
    def validate_target(self, data, **kwargs):
        institution_target = bool(data.get("institution_id") or data.get("institution_ids"))
        target_count = sum(bool(data.get(key)) for key in ("institution_id", "application_id"))
        target_count += bool(data.get("institution_ids"))
        target_count += bool(data.get("deficiency_id") and not data.get("application_id"))
        if target_count > 1:
            raise ValidationError("Choose only one reminder target.")
        if institution_target and data.get("deficiency_id"):
            raise ValidationError("A deficiency reminder must target its application or deficiency.")


class AlertRuleCreateSchema(Schema):
    name = fields.Str(required=True, validate=validate.Length(min=3, max=150))
    trigger_type = fields.Str(required=True, validate=validate.OneOf(["deadline_upcoming", "overdue", "escalation"]))
    days_before_due = fields.Int(load_default=7, allow_none=True, validate=validate.Range(min=0, max=365))
    channels = fields.List(fields.Str(validate=validate.OneOf(["in_app", "email"])), load_default=["in_app"])
    target_role = fields.Str(load_default=ROLES.COLLEGE, validate=validate.OneOf(ROLES.ALL))
    is_active = fields.Bool(load_default=True)


class AlertRuleUpdateSchema(Schema):
    name = fields.Str(validate=validate.Length(min=3, max=150))
    trigger_type = fields.Str(validate=validate.OneOf(["deadline_upcoming", "overdue", "escalation"]))
    days_before_due = fields.Int(allow_none=True, validate=validate.Range(min=0, max=365))
    channels = fields.List(fields.Str(validate=validate.OneOf(["in_app", "email"])))
    target_role = fields.Str(validate=validate.OneOf(ROLES.ALL))
    is_active = fields.Bool()


class ChecklistRuleCreateSchema(Schema):
    application_type = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    document_type = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    is_required = fields.Bool(load_default=True)
    required_fields = fields.List(fields.Str(), load_default=list)
    validity_days = fields.Int(load_default=365, allow_none=True, validate=validate.Range(min=1, max=7300))
    is_active = fields.Bool(load_default=True)


class ChecklistRuleUpdateSchema(Schema):
    is_required = fields.Bool()
    required_fields = fields.List(fields.Str())
    validity_days = fields.Int(allow_none=True, validate=validate.Range(min=1, max=7300))
    is_active = fields.Bool()


class AdminUserUpdateSchema(Schema):
    name = fields.Str(validate=validate.Length(min=2, max=150))
    role = fields.Str(validate=validate.OneOf(ROLES.ALL))
    is_active = fields.Bool()
    phone = fields.Str(validate=validate.Length(max=30))
