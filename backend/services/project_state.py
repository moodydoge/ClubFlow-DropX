"""Shared dependency state; only saved, current, tool-validated plans feed agents."""
import hashlib
import json

from agents.planning import fingerprint, planning_input
from models import EventProject
from tools.budget import validate_budget
from tools.publicity import validate_publicity, rendered_copy
from tools.execution import validate_saved_execution

MODULE_LABELS = {"planning": "智能策划", "execution": "执行管理", "publicity": "宣传运营"}


def plan_current(project: EventProject) -> bool:
    result = project.planning_result
    return bool(result and result.source_fingerprint == fingerprint(project) and result.compliant
                and validate_budget(result.output.budget_items, project.budget_limit).valid
                and sum(s.duration_minutes for s in result.output.agenda) == project.duration_minutes)


def content_fingerprint(project: EventProject) -> str:
    plan = project.planning_result.output.model_dump(mode="json") if project.planning_result else None
    if plan is not None and not plan.get('knowledge_used_ids'):
        plan.pop('knowledge_used_ids', None)  # Preserve legacy empty-source fingerprints.
    payload = {"requirements": planning_input(project),
               "plan": plan}
    return hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def module_states(project: EventProject) -> dict[str, str]:
    current = plan_current(project)
    source = content_fingerprint(project)
    has_markdown = bool(project.plan_markdown and project.plan_markdown.strip())
    if current or has_markdown:
        planning_state = "最新"
    elif project.plan or project.planning_result:
        planning_state = "待同步"
    else:
        planning_state = "未生成"
    return {
        "planning": planning_state,
        "publicity": (
            "最新"
            if project.publicity
            and (
                bool((project.publicity.recruitment or "").strip())
                or bool((project.publicity.announcement or "").strip())
                or bool((getattr(project.publicity, "poster_prompt", None) or "").strip())
                or (
                    current
                    and project.publicity.content
                    and project.publicity.source_fingerprint == source
                    and not validate_publicity(project.publicity.content, project)
                    and project.publicity.announcement
                    == rendered_copy(project.publicity.content, "wechat_article", project)
                    and project.publicity.recruitment
                    == rendered_copy(project.publicity.content, "group_notice", project)
                    and project.publicity.social_copy
                    == rendered_copy(project.publicity.content, "short_intro", project)
                )
            )
            else ("待同步" if project.publicity else "未生成")
        ),
        "execution": (
            "最新"
            if project.schedule_events
            or project.flow_steps
            or (
                current
                and project.execution_result
                and project.execution_result.source_fingerprint == source
                and not validate_saved_execution(project)
            )
            else (
                "待同步"
                if project.execution_result or project.tasks
                else "未生成"
            )
        ),
    }


def saved_context(project: EventProject) -> dict:
    if not plan_current(project):
        raise ValueError("请先保存并校验当前活动方案；旧方案不能用于生成下游内容。")
    return {"project": planning_input(project), "saved_plan": project.planning_result.output.model_dump(mode="json")}
