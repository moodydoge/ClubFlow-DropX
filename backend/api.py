"""EventFlow HTTP API for the DropX Next.js shell. Business logic stays in existing services."""
from __future__ import annotations

import os
from datetime import date
from pathlib import Path
from typing import Any, Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import load_settings
from models import EventProject, ExpenseStatus, Feedback, ScheduleStatus
from services.project_state import MODULE_LABELS, module_states
from services.deepseek_client import DeepSeekError
from services.expense_service import ExpenseService
from services.plan_document_service import PlanDocumentService
from services.publicity_document_service import PublicityDocumentService
from services.review_service import ReviewService
from services.flow_service import FlowService
from services.schedule_service import ScheduleService
from storage.repository import ProjectRepository, StorageError

ROOT = Path(__file__).resolve().parent
settings = load_settings(ROOT / ".env")
repository = ProjectRepository(settings.db_path)
review_service = ReviewService(repository, settings)
plan_document_service = PlanDocumentService(repository, settings)
publicity_document_service = PublicityDocumentService(repository, settings)
schedule_service = ScheduleService(repository)
flow_service = FlowService(repository)
expense_service = ExpenseService(repository)

# Comma-separated origins, or "*" for Cloud Studio / temporary demos.
_cors_raw = os.getenv(
    "CLUBFLOW_CORS_ORIGINS",
    "http://127.0.0.1:3000,http://localhost:3000",
).strip()
_cors_origins = (
    ["*"]
    if _cors_raw == "*"
    else [origin.strip() for origin in _cors_raw.split(",") if origin.strip()]
)

app = FastAPI(title="EventFlow API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=_cors_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _dump(project: EventProject) -> dict[str, Any]:
    data = project.model_dump(mode="json")
    states = module_states(project)
    freshness = {
        key: {
            "label": MODULE_LABELS[key],
            "state": "待同步" if states[key] == "未生成" else states[key],
        }
        for key in MODULE_LABELS
    }
    has_report = bool(
        project.retrospective
        and (
            (project.retrospective.report_markdown or "").strip()
            or project.retrospective.analysis
            or (project.retrospective.summary or "").strip()
        )
    )
    freshness["review"] = {"label": "活动复盘", "state": "最新" if has_report else "待同步"}
    data["freshness"] = freshness
    return data


def _load(project_id: str) -> EventProject:
    try:
        project = repository.load(project_id)
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if project is None:
        raise HTTPException(status_code=404, detail="活动不存在")
    return project


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    activity_type: str = Field(min_length=1, max_length=120)
    target_audience: str = Field(min_length=1)
    description: str = Field(min_length=1)
    agenda_text: str = Field(default="", max_length=10000)
    details_text: str = Field(default="", max_length=10000)
    location: str = Field(min_length=1)
    event_date: date
    duration_minutes: int = Field(gt=0, le=10080)
    expected_attendees: int = Field(gt=0)
    budget_limit: str
    requirements: str = ""
    organizer: str = ""
    guests: str = ""
    registration_url: str | None = None
    start_time: str | None = None


class FeedbackBody(BaseModel):
    actual_attendees: int | None = Field(default=None, ge=0)
    responses: int = Field(default=0, ge=0)
    average_rating: float | None = Field(default=None, ge=1, le=5)
    anonymous_summary: str = ""
    actual_spend: str | None = None
    completion: str = ""
    problems: str = ""
    suggestions: str = ""
    is_test_data: bool = True


class PlanReviseBody(BaseModel):
    section: str = Field(min_length=1, max_length=40)
    instruction: str = Field(min_length=4, max_length=4000)


class PublicityGenerateBody(BaseModel):
    channel: Literal["group_notice", "poster_prompt", "article", "summary_article"]


class PublicitySaveBody(BaseModel):
    channel: Literal["group_notice", "poster_prompt", "article", "summary_article"]
    text: str = Field(min_length=1, max_length=20000)


class ExpenseItemBody(BaseModel):
    name_qty: str = Field(min_length=1, max_length=500)
    amount: str = Field(min_length=1, max_length=32)
    owner: str = Field(default="（待补充）", max_length=200)
    notes: str = Field(default="", max_length=2000)
    status: ExpenseStatus = "待确认"
    source: Literal["manual", "plan"] | None = None


class ScheduleEventBody(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    date: date
    time: str = Field(default="09:00", max_length=8)
    status: ScheduleStatus = "未计划"
    notes: str = Field(default="", max_length=2000)
    source: Literal["manual", "plan"] | None = None


class FlowStepBody(BaseModel):
    time: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(default="", max_length=4000)
    owner: str = Field(default="", max_length=200)
    source: Literal["manual", "plan"] | None = None


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "product": "EventFlow",
        "api_configured": settings.api_configured,
        "model": settings.deepseek_model if settings.api_configured else None,
        "db": str(settings.db_path),
    }


@app.get("/api/meta")
def meta():
    return {
        "wordmark": "EventFlow",
        "chinese_name": "校园活动智能运营平台",
        "pages": [
            {"id": "home", "href": "/workspace", "title": "工作台首页", "group": "首页"},
            {"id": "new", "href": "/workspace/new", "title": "新建活动", "group": "活动前·准备"},
            {"id": "overview", "href": "/workspace/overview", "title": "活动概览", "group": "活动前·准备"},
            {"id": "plan", "href": "/workspace/plan", "title": "智能策划", "group": "活动中·运营"},
            {"id": "execution", "href": "/workspace/execution", "title": "执行管理", "group": "活动中·运营"},
            {"id": "publicity", "href": "/workspace/publicity", "title": "宣传运营", "group": "活动中·运营"},
            {"id": "review", "href": "/workspace/review", "title": "活动复盘", "group": "活动后·交付"},
        ],
    }


@app.get("/api/projects")
def list_projects():
    return [{"id": pid, "name": name} for pid, name in repository.list_projects()]


@app.get("/api/projects/{project_id}")
def get_project(project_id: str):
    return _dump(_load(project_id))


@app.post("/api/projects")
def create_project(body: ProjectCreate):
    payload = body.model_dump()
    if payload.get("registration_url") == "":
        payload["registration_url"] = None
    try:
        project = EventProject.model_validate(payload)
        saved = repository.save(project)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(saved)


@app.put("/api/projects/{project_id}")
def update_project(project_id: str, body: ProjectCreate):
    current = _load(project_id)
    payload = body.model_dump()
    if payload.get("registration_url") == "":
        payload["registration_url"] = None
    try:
        updated = current.model_copy(update=payload)
        saved = repository.save(updated, expected_updated_at=current.updated_at)
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(saved)


@app.post("/api/projects/{project_id}/plan/generate")
def generate_plan_document(project_id: str):
    """Generate a Markdown planning document via DeepSeek and save it on the project."""
    if not settings.api_configured:
        raise HTTPException(status_code=400, detail="API Key 未配置。请在 backend/.env 填写 DEEPSEEK_API_KEY。")
    _load(project_id)
    try:
        project = plan_document_service.generate(project_id)
    except DeepSeekError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/plan/revise")
def revise_plan_document(project_id: str, body: PlanReviseBody):
    """Revise one section of the Markdown plan using a natural-language instruction."""
    if not settings.api_configured:
        raise HTTPException(status_code=400, detail="API Key 未配置。请在 backend/.env 填写 DEEPSEEK_API_KEY。")
    _load(project_id)
    try:
        project = plan_document_service.revise(
            project_id, section=body.section.strip(), instruction=body.instruction.strip()
        )
    except DeepSeekError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/publicity/generate")
def generate_publicity_document(project_id: str, body: PublicityGenerateBody):
    """Generate one publicity channel via DeepSeek using the campus publicity prompt."""
    if not settings.api_configured:
        raise HTTPException(status_code=400, detail="API Key 未配置。请在 backend/.env 填写 DEEPSEEK_API_KEY。")
    _load(project_id)
    try:
        project = publicity_document_service.generate(project_id, body.channel)
    except DeepSeekError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


@app.put("/api/projects/{project_id}/publicity/copy")
def save_publicity_copy(project_id: str, body: PublicitySaveBody):
    """Persist manually edited publicity copy for one channel."""
    _load(project_id)
    try:
        project = publicity_document_service.save(project_id, body.channel, body.text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/schedule/deploy")
def deploy_schedule(project_id: str):
    """Deploy calendar events from planning section 四、活动组织与筹办."""
    _load(project_id)
    try:
        project = schedule_service.deploy_from_plan(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/schedule/events")
def create_schedule_event(project_id: str, body: ScheduleEventBody):
    _load(project_id)
    payload = body.model_dump()
    if payload.get("source") is None:
        payload["source"] = "manual"
    try:
        project = schedule_service.create_event(project_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.put("/api/projects/{project_id}/schedule/events/{event_id}")
def update_schedule_event(project_id: str, event_id: UUID, body: ScheduleEventBody):
    _load(project_id)
    payload = body.model_dump(exclude_none=True)
    try:
        project = schedule_service.update_event(project_id, event_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.delete("/api/projects/{project_id}/schedule/events/{event_id}")
def delete_schedule_event(project_id: str, event_id: UUID):
    _load(project_id)
    try:
        project = schedule_service.delete_event(project_id, event_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/flow/deploy")
def deploy_flow(project_id: str):
    """Deploy event-day timeline steps from planning section 五、活动流程."""
    _load(project_id)
    try:
        project = flow_service.deploy_from_plan(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/flow/steps")
def create_flow_step(project_id: str, body: FlowStepBody):
    _load(project_id)
    payload = body.model_dump()
    if payload.get("source") is None:
        payload["source"] = "manual"
    try:
        project = flow_service.create_step(project_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.put("/api/projects/{project_id}/flow/steps/{step_id}")
def update_flow_step(project_id: str, step_id: UUID, body: FlowStepBody):
    _load(project_id)
    payload = body.model_dump(exclude_none=True)
    try:
        project = flow_service.update_step(project_id, step_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.delete("/api/projects/{project_id}/flow/steps/{step_id}")
def delete_flow_step(project_id: str, step_id: UUID):
    _load(project_id)
    try:
        project = flow_service.delete_step(project_id, step_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/expenses/import")
def import_expenses(project_id: str):
    """Import reimbursement rows from planning section 七、经费预算及物资."""
    _load(project_id)
    try:
        project = expense_service.deploy_from_plan(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


@app.post("/api/projects/{project_id}/expenses")
def create_expense(project_id: str, body: ExpenseItemBody):
    _load(project_id)
    payload = body.model_dump()
    if payload.get("source") is None:
        payload["source"] = "manual"
    try:
        project = expense_service.create_item(project_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.put("/api/projects/{project_id}/expenses/{item_id}")
def update_expense(project_id: str, item_id: UUID, body: ExpenseItemBody):
    _load(project_id)
    payload = body.model_dump(exclude_none=True)
    try:
        project = expense_service.update_item(project_id, item_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.delete("/api/projects/{project_id}/expenses/{item_id}")
def delete_expense(project_id: str, item_id: UUID):
    _load(project_id)
    try:
        project = expense_service.delete_item(project_id, item_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(project)


@app.put("/api/projects/{project_id}/feedback")
def save_feedback(project_id: str, body: FeedbackBody):
    project = _load(project_id)
    payload = body.model_dump()
    if payload.get("actual_spend") in ("", None):
        payload["actual_spend"] = None
    try:
        feedback = Feedback.model_validate(payload)
        saved = review_service.save_feedback(project, feedback)
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _dump(saved)


@app.post("/api/projects/{project_id}/review/run")
def run_review(project_id: str):
    if not settings.api_configured:
        raise HTTPException(status_code=400, detail="API Key 未配置。请在 backend/.env 填写 DEEPSEEK_API_KEY。")
    _load(project_id)
    try:
        project = review_service.run(project_id)
    except DeepSeekError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _dump(project)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("api:app", host="127.0.0.1", port=8000, reload=True)
