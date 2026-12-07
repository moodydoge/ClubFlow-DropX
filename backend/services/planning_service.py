"""Apply an explicitly saved, current and validated planning result."""
from models import EventProject, Plan, PlanningResult
from agents.planning import fingerprint
from tools.budget import validate_budget


def apply_plan(project: EventProject, result: PlanningResult) -> EventProject:
    if result.source_fingerprint != fingerprint(project):
        raise ValueError("活动需求已变化，请重新生成方案后再保存。")
    budget = validate_budget(result.output.budget_items, project.budget_limit)
    minutes = sum(step.duration_minutes for step in result.output.agenda)
    if not result.compliant or not budget.valid or minutes != project.duration_minutes:
        raise ValueError("方案尚未通过预算或时长检查，不能作为合规方案保存。")
    updated = project.model_copy(deep=True)
    updated.planning_result = result.model_copy(deep=True)
    updated.budget_items = result.output.budget_items
    updated.plan = Plan(summary=result.output.positioning, objectives=result.output.objectives,
                        agenda=[f"{s.title}（{s.duration_minutes}分钟）：{s.details}" for s in result.output.agenda],
                        risks=result.output.risks)
    return EventProject.model_validate(updated.model_dump())
