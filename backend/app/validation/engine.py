import re
from calendar import monthrange
from datetime import date, datetime

from ..constants import DOCUMENT_CHECK_RESULT

_DATE_PATTERN = re.compile(
    r"\b(?:\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}\.\d{1,2}\.\d{4})\b"
)


def _alias_pattern(alias: str) -> re.Pattern:
    phrase = r"\s+".join(re.escape(part) for part in alias.strip().split())
    return re.compile(rf"(?<!\w){phrase}(?!\w)", re.IGNORECASE)


def _labeled_value(text: str, aliases: list[str]) -> str | None:
    for line in text.splitlines():
        for alias in aliases:
            match = _alias_pattern(alias).search(line)
            if not match:
                continue
            value = line[match.end() :].lstrip(" \t:-#")
            if value:
                return value.strip()
    return None


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    match = _DATE_PATTERN.search(value)
    if not match:
        return None
    raw = match.group(0)
    for date_format in ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y"):
        try:
            return datetime.strptime(raw, date_format).date()
        except ValueError:
            continue
    return None


def _add_months(value: date, months: int) -> date:
    month_index = value.month - 1 + months
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    day = min(value.day, monthrange(year, month)[1])
    return date(year, month, day)


def _normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.casefold())


def _is_absent_value(value: str | None) -> bool:
    if not value:
        return True
    normalized = re.sub(r"[^a-z0-9/]", "", value.casefold())
    return normalized in {
        "na",
        "n/a",
        "none",
        "nil",
        "no",
        "missing",
        "notprovided",
        "notpresent",
        "notavailable",
        "nosignature",
        "noseal",
    }


def _name_matches(expected_name: str, found_value: str | None, text: str) -> bool:
    expected = _normalize(expected_name)
    if not expected:
        return bool(found_value)
    if not found_value:
        return expected in _normalize(text)
    if expected in _normalize(found_value):
        return True
    found = _normalize(found_value)
    expected_tokens = [token for token in re.findall(r"[a-z0-9]+", expected_name.casefold()) if len(token) > 2]
    matching_tokens = sum(token in found for token in expected_tokens)
    return bool(expected_tokens) and matching_tokens / len(expected_tokens) >= 0.8


def evaluate_document_text(rule: dict, text: str, institution_name: str, today: date | None = None) -> dict:
    """Evaluate configured completeness and consistency rules without authenticity claims."""
    today = today or date.today()
    clean_text = (text or "").strip()
    required_fields = rule.get("field_definitions", [])
    matched_fields = []
    missing_fields = []
    mismatch_reasons = []

    if not clean_text:
        missing_fields = [
            {"key": field["key"], "label": field["label"]}
            for field in required_fields
        ]
        return {
            "result": DOCUMENT_CHECK_RESULT.MISSING,
            "confidence_score": 0,
            "matched_fields": [],
            "missing_fields": missing_fields,
            "mismatch_reasons": [],
            "explanation_facts": ["No readable text was available for completeness and consistency checks."],
        }

    for field in required_fields:
        key = field["key"]
        aliases = field.get("aliases", [])
        value = _labeled_value(clean_text, aliases)
        if _is_absent_value(value):
            value = None

        if key == "institution_name":
            if _name_matches(institution_name, value, clean_text):
                matched_fields.append({"key": key, "label": field["label"], "value": value or institution_name})
            elif value:
                mismatch_reasons.append(f"{field['label']} does not match the institution on the application")
            else:
                missing_fields.append({"key": key, "label": field["label"]})
            continue

        if key in ("document_date", "issue_date", "registration_date", "sworn_date"):
            parsed_value = _parse_date(value)
            if parsed_value:
                matched_fields.append({"key": key, "label": field["label"], "value": parsed_value.isoformat()})
            else:
                missing_fields.append({"key": key, "label": field["label"]})
            continue

        if key == "valid_until":
            parsed_value = _parse_date(value)
            if parsed_value:
                matched_fields.append({"key": key, "label": field["label"], "value": parsed_value.isoformat()})
                if parsed_value < today:
                    mismatch_reasons.append(f"{field['label']} is expired")
            else:
                missing_fields.append({"key": key, "label": field["label"]})
            continue

        if value:
            matched_fields.append({"key": key, "label": field["label"], "value": value})
        else:
            missing_fields.append({"key": key, "label": field["label"]})

    validity_months = rule.get("validity_period_months")
    if validity_months and not any(reason.endswith("is expired") for reason in mismatch_reasons):
        validity_aliases = rule.get("validity_date_aliases", [])
        expiry_date = _parse_date(_labeled_value(clean_text, validity_aliases))
        issue_date_aliases = rule.get("issue_date_aliases", ["issue date", "registration date", "date", "dated"])
        issue_date = _parse_date(_labeled_value(clean_text, issue_date_aliases))
        if expiry_date and expiry_date < today:
            mismatch_reasons.append("The stated validity period has expired")
        elif not expiry_date and issue_date and _add_months(issue_date, int(validity_months)) < today:
            mismatch_reasons.append("The configured validity period has expired")

    field_count = len(required_fields)
    evidence_count = len(matched_fields) + len(mismatch_reasons)
    confidence_score = min(100, round(100 * evidence_count / field_count)) if field_count else 0
    if mismatch_reasons:
        result = DOCUMENT_CHECK_RESULT.MISMATCH
    elif missing_fields:
        result = DOCUMENT_CHECK_RESULT.MISSING
    else:
        result = DOCUMENT_CHECK_RESULT.FOUND

    facts = []
    if mismatch_reasons:
        facts.extend(mismatch_reasons)
    if missing_fields:
        facts.append("Required fields not found: " + ", ".join(field["label"] for field in missing_fields))
    if not facts:
        facts.append("All configured required fields were found and no configured consistency mismatch was detected.")

    return {
        "result": result,
        "confidence_score": confidence_score,
        "matched_fields": matched_fields,
        "missing_fields": missing_fields,
        "mismatch_reasons": mismatch_reasons,
        "explanation_facts": facts,
    }
