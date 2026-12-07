"""Persist reimbursement expense rows for the review board."""
from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from models import ExpenseItem, WorkflowLog
from tools.expense_from_plan import parse_expense_items


class ExpenseService:
    def __init__(self, repository):
        self.repository = repository

    def _load(self, project_id: str):
        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")
        return project

    def deploy_from_plan(self, project_id: str):
        project = self._load(project_id)
        generated = parse_expense_items(project)
        manual = [item for item in project.expense_items if item.source == "manual"]
        project.expense_items = manual + generated
        project.workflow_logs.append(
            WorkflowLog(
                module="活动复盘",
                state="已完成",
                detail=f"已从策划案导入 {len(generated)} 条报销汇总条目。",
            )
        )
        project.workflow_logs = project.workflow_logs[-200:]
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def create_item(self, project_id: str, payload: dict):
        project = self._load(project_id)
        item = ExpenseItem.model_validate({**payload, "source": payload.get("source") or "manual"})
        project.expense_items = [*project.expense_items, item]
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def update_item(self, project_id: str, item_id: UUID, payload: dict):
        project = self._load(project_id)
        updated: list[ExpenseItem] = []
        found = False
        for item in project.expense_items:
            if item.id != item_id:
                updated.append(item)
                continue
            found = True
            data = item.model_dump(mode="json")
            data.update(payload)
            data["id"] = str(item.id)
            data["updated_at"] = datetime.now(timezone.utc).isoformat()
            data["source"] = payload.get("source", item.source)
            updated.append(ExpenseItem.model_validate(data))
        if not found:
            raise ValueError("报销条目不存在。")
        project.expense_items = updated
        return self.repository.save(project, expected_updated_at=project.updated_at)

    def delete_item(self, project_id: str, item_id: UUID):
        project = self._load(project_id)
        remaining = [item for item in project.expense_items if item.id != item_id]
        if len(remaining) == len(project.expense_items):
            raise ValueError("报销条目不存在。")
        project.expense_items = remaining
        return self.repository.save(project, expected_updated_at=project.updated_at)
