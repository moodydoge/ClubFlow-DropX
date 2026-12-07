"""Persist event-day flow steps for the execution board."""
from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from models import FlowStep, WorkflowLog
from tools.flow_from_plan import parse_flow_steps


class FlowService:
    def __init__(self, repository):
        self.repository = repository

    def _load(self, project_id: str):
        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")
        return project

    def deploy_from_plan(self, project_id: str):
        project = self._load(project_id)
        generated = parse_flow_steps(project)
        manual = [step for step in project.flow_steps if step.source == "manual"]
        project.flow_steps = manual + generated
        project.workflow_logs.append(
            WorkflowLog(
                module="执行管理",
                state="已完成",
                detail=f"已从策划案部署 {len(generated)} 项活动当天流程。",
            )
        )
        project.workflow_logs = project.workflow_logs[-200:]
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def create_step(self, project_id: str, payload: dict):
        project = self._load(project_id)
        step = FlowStep.model_validate({**payload, "source": payload.get("source") or "manual"})
        project.flow_steps = [*project.flow_steps, step]
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def update_step(self, project_id: str, step_id: UUID, payload: dict):
        project = self._load(project_id)
        updated: list[FlowStep] = []
        found = False
        for step in project.flow_steps:
            if step.id != step_id:
                updated.append(step)
                continue
            found = True
            data = step.model_dump(mode="json")
            data.update(payload)
            data["id"] = str(step.id)
            data["updated_at"] = datetime.now(timezone.utc).isoformat()
            data["source"] = payload.get("source", step.source)
            updated.append(FlowStep.model_validate(data))
        if not found:
            raise ValueError("流程环节不存在。")
        project.flow_steps = updated
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def delete_step(self, project_id: str, step_id: UUID):
        project = self._load(project_id)
        remaining = [step for step in project.flow_steps if step.id != step_id]
        if len(remaining) == len(project.flow_steps):
            raise ValueError("流程环节不存在。")
        project.flow_steps = remaining
        return self.repository.save(project, expected_updated_at=project.updated_at)
