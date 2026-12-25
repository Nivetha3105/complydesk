import json
import logging
from urllib.error import URLError
from urllib.request import Request, urlopen

logger = logging.getLogger(__name__)
_UNSAFE_TERMS = ("forged", "forgery", "counterfeit", "fraud", "tamper", "authenticity", "authentic")


def _template(result: dict) -> str:
    if result["result"] == "Found":
        detail = "All configured required fields were found and no configured consistency mismatch was detected."
    else:
        detail = "; ".join(result.get("explanation_facts", []))
    return f"Completeness and consistency checks: {detail}"


def explain_result(result: dict, document_type: str, config) -> str:
    fallback = _template(result)
    api_key = (config.get("LLM_API_KEY") or "").strip()
    if not api_key:
        return fallback

    prompt_data = {
        "document_type": document_type,
        "result": result["result"],
        "matched_fields": [field["label"] for field in result["matched_fields"]],
        "missing_fields": [field["label"] for field in result["missing_fields"]],
        "rule_facts": result["explanation_facts"],
    }
    request_body = {
        "model": config.get("LLM_MODEL") or "gpt-4o-mini",
        "messages": [
            {
                "role": "system",
                "content": (
                    "Explain only the provided deterministic completeness and consistency checks. "
                    "Do not change the result or confidence, infer facts, or claim authenticity, "
                    "forgery, fraud, or tampering detection. Start with 'Completeness and consistency checks:'."
                ),
            },
            {"role": "user", "content": json.dumps(prompt_data)},
        ],
        "temperature": 0,
    }
    request = Request(
        config.get("LLM_API_URL") or "https://api.openai.com/v1/chat/completions",
        data=json.dumps(request_body).encode("utf-8"),
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urlopen(request, timeout=8) as response:
            response_data = json.loads(response.read().decode("utf-8"))
        content = response_data["choices"][0]["message"]["content"]
        if not isinstance(content, str):
            logger.warning("LLM returned an unsupported validation explanation; using the rule-based template")
            return fallback
        explanation = content.strip()
        if not explanation or any(term in explanation.casefold() for term in _UNSAFE_TERMS):
            logger.warning("LLM returned an unsafe or empty validation explanation; using the rule-based template")
            return fallback
        if not explanation.casefold().startswith("completeness and consistency checks:"):
            explanation = f"Completeness and consistency checks: {explanation}"
        return explanation
    except (URLError, TimeoutError, OSError, json.JSONDecodeError, KeyError, IndexError, TypeError) as error:
        logger.warning("LLM explanation unavailable; using the rule-based template: %s", error)
        return f"{fallback} The optional explanation service was unavailable; the rule-based result is unchanged."
