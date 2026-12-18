from marshmallow import Schema, fields, validate


class RegisterSchema(Schema):
    institution_name = fields.Str(required=True, validate=validate.Length(min=2, max=200))
    contact_person = fields.Str(required=True, validate=validate.Length(min=2, max=150))
    state = fields.Str(required=True, validate=validate.Length(min=2, max=80))
    email = fields.Email(required=True)
    password = fields.Str(required=True, validate=validate.Length(min=6, max=128))
    phone = fields.Str(load_default="", validate=validate.Length(max=30))


class LoginSchema(Schema):
    email = fields.Email(required=True)
    password = fields.Str(required=True, validate=validate.Length(min=1, max=128))


class ForgotPasswordSchema(Schema):
    email = fields.Email(required=True)
