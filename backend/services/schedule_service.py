"""Persist calendar schedule events for the execution board."""
from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from models import ScheduleEvent, WorkflowLog
from tools.schedule_from_plan import parse_org_schedule


class ScheduleService:
    def __init__(self, repository):
        self.repository = repository

    def _load(self, project_id: str):
        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")
        return project

    def deploy_from_plan(self, project_id: str):
        project = self._load(project_id)
        generated = parse_org_schedule(project)
        manual = [event for event in project.schedule_events if event.source == "manual"]
        project.schedule_events = manual + generated
        project.workflow_logs.append(
            WorkflowLog(
                module="执行管理",
                state="已完成",
                detail=f"已从策划案部署 {len(generated)} 项组织筹办日程。",
            )
        )
        project.workflow_logs = project.workflow_logs[-200:]
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def create_event(self, project_id: str, payload: dict):
        project = self._load(project_id)
        event = ScheduleEvent.model_validate({**payload, "source": payload.get("source") or "manual"})
        project.schedule_events = [*project.schedule_events, event]
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def update_event(self, project_id: str, event_id: UUID, payload: dict):
        project = self._load(project_id)
        updated: list[ScheduleEvent] = []
        found = False
        for event in project.schedule_events:
            if event.id != event_id:
                updated.append(event)
                continue
            found = True
            data = event.model_dump(mode="json")
            data.update(payload)
            data["id"] = str(event.id)
            data["updated_at"] = datetime.now(timezone.utc).isoformat()
            # Keep original source unless explicitly changed.
            data["source"] = payload.get("source", event.source)
            updated.append(ScheduleEvent.model_validate(data))
        if not found:
            raise ValueError("日程不存在。")
        project.schedule_events = updated
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def delete_event(self, project_id: str, event_id: UUID):
        project = self._load(project_id)
        remaining = [event for event in project.schedule_events if event.id != event_id]
        if len(remaining) == len(project.schedule_events):
            raise ValueError("日程不存在。")
        project.schedule_events = remaining
        return self.repository.save(project, expected_updated_at=project.updated_at)
