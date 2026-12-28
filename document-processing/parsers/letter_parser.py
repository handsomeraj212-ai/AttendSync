"""Structured parser for Aditya University permission letters."""
import re
from typing import Dict, Any, List


ROLL_PATTERN = re.compile(r"\b(DEMO\d{3,5}|\d{2}[A-Z]\d{2}[A-Z]\d{4})\b", re.IGNORECASE)
DATE_PATTERN = re.compile(r"\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b")
TIME_PATTERN = re.compile(r"\b(\d{1,2}:\d{2}(?:\s*(?:AM|PM))?)\b", re.IGNORECASE)


def parse_permission_letter(raw_text: str) -> Dict[str, Any]:
    fields: Dict[str, Any] = {}
    uncertain: List[str] = []

    ref = re.search(r"(?:Ref(?:erence)?\.?\s*(?:No\.?)?|Lr\.?\s*No\.?)\s*[:#-]\s*([A-Z0-9/._-]{4,40})", raw_text, re.I)
    if ref:
        fields["reference_no"] = ref.group(1).strip()
    else:
        uncertain.append("reference_no")

    auth = re.search(r"(?:Approved\s*By|Approving\s*Authority|Authority)\s*[:-]\s*([^\n]{3,80})", raw_text, re.I)
    if auth:
        fields["authority"] = auth.group(1).strip()
    else:
        uncertain.append("authority")

    reason = re.search(r"(?:Subject|Reason|Event|Purpose)\s*[:-]\s*([^\n]{4,140})", raw_text, re.I)
    if reason:
        fields["reason"] = reason.group(1).strip()
    else:
        uncertain.append("reason")

    rolls = sorted({m.group(1).upper() for m in ROLL_PATTERN.finditer(raw_text)})
    if rolls:
        fields["rolls"] = rolls
    else:
        uncertain.append("rolls")

    dates = [m.group(1) for m in DATE_PATTERN.finditer(raw_text)]
    if dates:
        fields["approval_date"] = dates[0]
        fields["start_date"] = dates[1] if len(dates) > 1 else dates[0]
        fields["end_date"] = dates[2] if len(dates) > 2 else fields["start_date"]
    else:
        uncertain.extend(["approval_date", "start_date", "end_date"])

    times = [m.group(1).strip() for m in TIME_PATTERN.finditer(raw_text)]
    if len(times) >= 2:
        fields["start_time"] = times[0]
        fields["end_time"] = times[1]
    else:
        uncertain.extend(["start_time", "end_time"])

    return {"fields": fields, "uncertain_fields": sorted(set(uncertain))}
