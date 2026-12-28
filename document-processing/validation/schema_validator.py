"""Strict validation for extracted permission letter structures."""
from typing import Dict, Any, List


REQUIRED_FIELDS = ["authority", "approval_date", "start_date", "end_date", "start_time", "end_time", "reason", "rolls"]


def validate_extracted_fields(fields: Dict[str, Any]) -> List[str]:
    warnings: List[str] = []
    for key in REQUIRED_FIELDS:
        val = fields.get(key)
        if not val:
            warnings.append(f"Field '{key}' was not detected and requires manual HOD entry.")
    return warnings
