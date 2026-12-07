"""Parse「五、活动流程」tables into event-day timeline steps."""
from __future__ import annotations

import re
from uuid import uuid4

from models import EventProject, FlowStep

SECTION_PATTERN = re.compile(
    r"##\s*五[、.．]\s*活动流程\s*(.*?)(?=\n##\s*六[、.．]|\Z)",
    re.S,
)
ROW_PATTERN = re.compile(
    r"^\|\s*(?P<time>[^|]+?)\s*\|\s*(?P<title>[^|]+?)\s*\|\s*(?P<content>[^|]+?)\s*\|\s*(?P<owner>[^|]*?)\s*\|$",
    re.M,
)


def parse_flow_steps(project: EventProject) -> list[FlowStep]:
    markdown = project.plan_markdown or ""
    match = SECTION_PATTERN.search(markdown)
    if not match:
        raise ValueError("策划案中未找到「五、活动流程」，请先生成或完善智能策划。")

    section = match.group(1)
    steps: list[FlowStep] = []
    seen: set[tuple[str, str]] = set()
    for row in ROW_PATTERN.finditer(section):
        time_label = row.group("time").strip()
        title = row.group("title").strip()
        content = row.group("content").strip()
        owner = row.group("owner").strip()
        if not title or title == "活动环节":
            continue
        if re.fullmatch(r"[:\-\s]+", title):
            continue
        if not time_label or "时间" in time_label:
            continue
        key = (time_label, title)
        if key in seen:
            continue
        seen.add(key)
        steps.append(
            FlowStep(
                id=uuid4(),
                time=time_label[:120],
                title=title[:200],
                content=content[:4000],
                owner=owner[:200],
                source="plan",
            )
        )

    if not steps:
        raise ValueError("未能从「活动流程」表格解析出环节，请检查策划案表格格式。")
    return steps
