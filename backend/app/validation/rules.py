import json
from pathlib import Path


def load_document_rules() -> dict:
    rules_path = Path(__file__).resolve().parents[2] / "rules" / "document_rules.json"
    with rules_path.open(encoding="utf-8") as rules_file:
        rules = json.load(rules_file)
    if not isinstance(rules.get("documents"), list) or not rules["documents"]:
        raise ValueError("Document validation rules must define at least one document")
    return rules
