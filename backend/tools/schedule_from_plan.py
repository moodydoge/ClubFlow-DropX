"""Parse「四、活动组织与筹办」tables into calendar schedule events."""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta, time
from uuid import uuid4

from models import EventProject, ScheduleEvent

SECTION_PATTERN = re.compile(
    r"##\s*四[、.．]\s*活动组织与筹办\s*(.*?)(?=\n##\s*五[、.．]|\Z)",
    re.S,
)
ROW_PATTERN = re.compile(
    r"^\|\s*(?P<title>[^|]+?)\s*\|\s*(?P<a>[^|]+?)\s*\|\s*(?P<owner>[^|]*?)\s*\|\s*(?P<note>[^|]*?)\s*\|$",
    re.M,
)


def _extract_section(markdown: str) -> str:
    match = SECTION_PATTERN.search(markdown or "")
    return match.group(1).strip() if match else ""


def _parse_clock(value: time | str | None) -> time:
    if isinstance(value, time):
        return value
    if not value:
        return time(9, 0)
    text = str(value).strip()
    for fmt in ("%H:%M:%S", "%H:%M"):
        try:
            return datetime.strptime(text, fmt).time()
        except ValueError:
            continue
    return time(9, 0)


def _format_clock(value: time) -> str:
    return f"{value.hour:02d}:{value.minute:02d}"


def _shift_minutes(base: time, delta: int) -> time:
    anchor = datetime.combine(date(2000, 1, 1), base) + timedelta(minutes=delta)
    return anchor.time()


def resolve_schedule_slot(
    timing: str,
    *,
    event_date: date,
    start_time: time | None,
) -> tuple[date, str]:
    text = (timing or "").strip()
    start = _parse_clock(start_time)

    before_days = re.search(r"活动前\s*(\d+)\s*[—\-至到~～]\s*(\d+)\s*天", text)
    if before_days:
        days = max(int(before_days.group(1)), int(before_days.group(2)))
        return event_date - timedelta(days=days), "09:00"

    single_before = re.search(r"活动前\s*(\d+)\s*天", text)
    if single_before:
        return event_date - timedelta(days=int(single_before.group(1))), "09:00"

    minutes_before = re.search(r"活动开始前\s*(\d+)\s*分钟", text)
    if minutes_before:
        return event_date, _format_clock(_shift_minutes(start, -int(minutes_before.group(1))))

    after_days = re.search(r"活动结束后\s*(\d+)\s*天", text)
    if after_days:
        return event_date + timedelta(days=int(after_days.group(1))), "10:00"

    if "活动结束后" in text:
        return event_date, "18:00"
    if "活动当天" in text or "活动全程" in text or "活动开始" in text:
        return event_date, _format_clock(start)

    absolute = re.search(r"(\d{4})[年/-](\d{1,2})[月/-](\d{1,2})", text)
    if absolute:
        return (
            date(int(absolute.group(1)), int(absolute.group(2)), int(absolute.group(3))),
            "09:00",
        )

    return event_date, "09:00"


def parse_org_schedule(project: EventProject) -> list[ScheduleEvent]:
    section = _extract_section(project.plan_markdown or "")
    if not section:
        raise ValueError("策划案中未找到「四、活动组织与筹办」，请先生成或完善智能策划。")

    events: list[ScheduleEvent] = []
    seen: set[tuple[str, date, str]] = set()
    for row in ROW_PATTERN.finditer(section):
        title = row.group("title").strip()
        timing = row.group("a").strip()
        owner = row.group("owner").strip()
        note = row.group("note").strip()
        if not title or title == "工作事项":
            continue
        if re.fullmatch(r"[:\-\s]+", title):
            continue
        day, clock = resolve_schedule_slot(
            timing, event_date=project.event_date, start_time=project.start_time
        )
        key = (title, day, clock)
        if key in seen:
            continue
        seen.add(key)
        notes_parts = [p for p in (f"负责人：{owner}" if owner else "", note) if p and p != "—"]
        events.append(
            ScheduleEvent(
                id=uuid4(),
                title=title[:200],
                date=day,
                time=clock,
                status="未计划",
                notes="；".join(notes_parts)[:2000],
                source="plan",
            )
        )

    if not events:
        raise ValueError("未能从「活动组织与筹办」表格解析出日程，请检查策划案表格格式。")
    return events
