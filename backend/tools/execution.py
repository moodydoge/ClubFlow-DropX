"""All timetable arithmetic and deadline checks run in Python, in UTC+08:00."""
from datetime import datetime, timedelta, timezone
import re

from models import EventProject, ExecutionOutput, Task
from pydantic import ValidationError

CAMPUS_TZ = timezone(timedelta(hours=8))
REQUIRED = {"场地": "活动前", "物料": "活动前", "招募": "活动前", "安全": "活动前",
            "签到": "活动当天", "流程执行": "活动当天", "清场": "活动当天", "反馈": "活动后"}


def event_start(project: EventProject) -> datetime | None:
    return datetime.combine(project.event_date, project.start_time, CAMPUS_TZ) if project.start_time else None


def validate_execution(output: ExecutionOutput, project: EventProject) -> list[str]:
    issues = []
    for item in [*output.tasks, *output.timeline]:
        prose = re.sub(r'\[历史依据:[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\]', '', item.title + item.description)
        if re.search(r"\d{1,4}[-/.年]\d{1,2}(?:[-/.月]\d{1,2})?|\d{1,2}[:：]\d{2}|\d{1,2}月\d{1,2}日|今天|明天|后天|本周|下周", prose):
            issues.append("任务和流程正文不能手写日期、时刻或相对日历描述，请由程序生成日期时间。")
    agenda = project.planning_result.output.agenda if project.planning_result else []
    timeline = output.timeline
    cursor = 0
    for index, step in enumerate(timeline):
        if step.start_offset_minutes < cursor:
            issues.append(f"流程第 {index + 1} 项时间冲突。")
        elif step.start_offset_minutes > cursor:
            issues.append(f"流程第 {index + 1} 项存在未说明的空档。")
        if step.agenda_index != index or index >= len(agenda):
            issues.append("执行流程必须按顺序覆盖已保存方案的每个环节。")
        elif step.duration_minutes != agenda[index].duration_minutes:
            issues.append(f"流程第 {index + 1} 项时长与已保存策划不一致。")
        cursor = step.start_offset_minutes + step.duration_minutes
    if len(timeline) != len(agenda):
        issues.append("执行流程缺少或额外增加了策划环节。")
    if sum(step.duration_minutes for step in timeline) != project.duration_minutes or cursor != project.duration_minutes:
        issues.append(f"执行流程总时长必须为 {project.duration_minutes} 分钟。")
    for category, phase in REQUIRED.items():
        if not any(t.category == category and t.phase == phase for t in output.tasks):
            issues.append(f"缺少关键任务：{phase} / {category}。")
    start = event_start(project)
    end = start + timedelta(minutes=project.duration_minutes) if start else None
    final_day_offset = (end.date() - project.event_date).days if end else (project.duration_minutes - 1) // 1440
    if len({t.title for t in output.tasks}) != len(output.tasks):
        issues.append("任务名称重复，无法可靠跟踪完成状态。")
    for task in output.tasks:
        day = project.event_date + timedelta(days=task.day_offset)
        deadline = datetime.combine(day, task.deadline_time, CAMPUS_TZ) if task.deadline_time else None
        if task.deadline_time and task.deadline_time.tzinfo:
            issues.append("截止时间仅允许校园本地时间，不允许混用时区。")
        if task.phase == "活动前" and task.day_offset >= 0:
            issues.append(f"{task.title}：筹备任务须在活动日期之前截止。")
        if task.phase == "活动当天":
            if not 0 <= task.day_offset <= final_day_offset:
                issues.append(f"{task.title}：现场任务截止日期应处于活动执行日期范围内。")
            if not start and task.deadline_time:
                issues.append(f"{task.title}：开始时间待确认，不能编造当天截止时刻。")
            if start and not deadline:
                issues.append(f"{task.title}：已知开始时间时须给出当天截止时刻。")
            if start and deadline and not start - timedelta(hours=2) <= deadline <= end + timedelta(hours=2):
                issues.append(f"{task.title}：当天截止时刻明显偏离活动执行时段。")
            if start and deadline:
                if task.category == "签到" and deadline > start + timedelta(minutes=15):
                    issues.append("签到任务不能安排到活动即将结束时才截止。")
                if task.category == "流程执行" and not start <= deadline <= end:
                    issues.append("流程执行任务截止时刻应在活动开始到结束之间。")
                if task.category == "清场" and deadline < end:
                    issues.append("清场任务不能早于活动结束。")
        if task.phase == "活动后":
            if task.day_offset <= 0 or end and (day < end.date() or deadline and deadline < end):
                issues.append(f"{task.title}：后续任务不能在活动结束前截止。")
    return list(dict.fromkeys(issues))


def materialize_tasks(output: ExecutionOutput, project: EventProject) -> list[Task]:
    tasks = []
    for spec in output.tasks:
        day = project.event_date + timedelta(days=spec.day_offset)
        deadline = datetime.combine(day, spec.deadline_time, CAMPUS_TZ) if spec.deadline_time else None
        tasks.append(Task(title=spec.title, description=spec.description, phase=spec.phase, category=spec.category,
                          priority=spec.priority, due_date=day, deadline_at=deadline,
                          project_id=project.id, team_role=spec.team_role, owner_role=spec.team_role))
    return tasks


def timeline_rows(project: EventProject) -> list[dict]:
    if not project.execution_result:
        return []
    start = event_start(project)
    return [{"环节": step.title,
             "开始": (start + timedelta(minutes=step.start_offset_minutes)).strftime("%Y-%m-%d %H:%M") if start else f"开始后 {step.start_offset_minutes} 分钟",
             "结束": (start + timedelta(minutes=step.start_offset_minutes + step.duration_minutes)).strftime("%Y-%m-%d %H:%M") if start else f"开始后 {step.start_offset_minutes + step.duration_minutes} 分钟",
             "时长（分钟）": step.duration_minutes, "执行说明": step.description} for step in project.execution_result.timeline]


def validate_saved_execution(project: EventProject) -> list[str]:
    if not project.execution_result:
        return ["尚无执行结果。"]
    specs = []
    ids = set()
    for task in project.tasks:
        if task.id in ids or task.due_date is None:
            return ["任务标识重复或截止日期缺失。"]
        ids.add(task.id)
        if task.deadline_at and (task.deadline_at.date() != task.due_date or task.deadline_at.utcoffset() != timedelta(hours=8)):
            return ["任务截止时间的日期或时区不一致。"]
        specs.append(dict(title=task.title, description=task.description, phase=task.phase, category=task.category,
                          priority=task.priority, day_offset=(task.due_date - project.event_date).days,
                          deadline_time=task.deadline_at.time() if task.deadline_at else None))
    try:
        output = ExecutionOutput(tasks=specs, timeline=project.execution_result.timeline)
    except ValidationError:
        return ["已保存执行任务结构无效。"]
    return validate_execution(output, project)
