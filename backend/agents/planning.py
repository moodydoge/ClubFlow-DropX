"""Shared planning input helpers used by the Markdown document pipeline."""
from __future__ import annotations

import hashlib
import json

from models import EventProject

INPUT_FIELDS = (
    "name",
    "activity_type",
    "target_audience",
    "description",
    "expected_attendees",
    "budget_limit",
    "event_date",
    "duration_minutes",
    "location",
    "requirements",
)


def planning_input(project: EventProject) -> dict:
    data = project.model_dump(mode="json")
    inputs = {key: data[key] for key in INPUT_FIELDS}
    # Omit empty optional fields to retain compatibility with older fingerprints.
    for key in ("start_time", "organizer", "guests", "registration_url", "agenda_text", "details_text"):
        if data.get(key):
            inputs[key] = data[key]
    return inputs


def fingerprint(project: EventProject) -> str:
    return hashlib.sha256(
        json.dumps(planning_input(project), sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()
