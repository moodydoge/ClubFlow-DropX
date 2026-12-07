"""Persist review inputs/results with optimistic locking and measured telemetry."""
from __future__ import annotations

from time import perf_counter

from agents.review_document import ReviewDocumentAgent
from models import AgentRun, Feedback, WorkflowLog
from services.deepseek_client import DeepSeekClient, DeepSeekError
from services.ui_safety import exclusive_generation
from tools.feedback import has_feedback


class ReviewService:
    def __init__(self, repository, settings, client_factory=DeepSeekClient):
        self.repository = repository
        self.settings = settings
        self.client_factory = client_factory

    def save_feedback(self, project, feedback):
        updated = project.model_copy(deep=True)
        updated.feedback = Feedback.model_validate(feedback.model_dump())
        return self.repository.save(updated, expected_updated_at=project.updated_at)

    @exclusive_generation
    def run(self, project_id):
        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")
        if not has_feedback(project):
            raise ValueError("请先填写并保存活动反馈后再运行复盘 Agent。")

        started = perf_counter()
        client = None
        success = False
        detail = "复盘未完成，原报告保留。"
        error: Exception | None = None
        try:
            client = self.client_factory(self.settings)
            project.retrospective = ReviewDocumentAgent(client).run(project)
            success = True
            detail = "已生成活动复盘报告 Markdown，可在活动复盘看板查看。"
        except (DeepSeekError, ValueError, FileNotFoundError) as exc:
            detail = str(exc)
            error = exc
        except Exception as exc:
            detail = "复盘服务异常，未替换原报告，请稍后重试。"
            error = DeepSeekError(detail)
            error.__cause__ = exc
        finally:
            project.agent_runs.append(
                AgentRun(
                    module="活动复盘",
                    seconds=perf_counter() - started,
                    api_requests=getattr(client, "attempts", 0),
                    succeeded=success,
                )
            )
            project.workflow_logs.append(
                WorkflowLog(
                    module="活动复盘",
                    state="已完成" if success else "失败",
                    detail=detail,
                )
            )
            project.workflow_logs = project.workflow_logs[-200:]
            if client:
                client.close()

        saved = self.repository.save(project, expected_updated_at=project.updated_at)
        if error is not None:
            raise error
        return saved
