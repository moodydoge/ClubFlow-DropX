"""Generate and persist channel-specific publicity copy for the DropX publicity board."""
from __future__ import annotations

from datetime import datetime, timezone
from time import perf_counter

from agents.publicity_document import CHANNEL_LABELS, PublicityDocumentAgent
from models import AgentRun, Publicity, WorkflowLog
from services.deepseek_client import DeepSeekClient, DeepSeekError
from services.ui_safety import exclusive_generation

CHANNEL_FIELDS = {
    "group_notice": "recruitment",
    "poster_prompt": "poster_prompt",
    "article": "announcement",
    "summary_article": "summary_article",
}


class PublicityDocumentService:
    def __init__(self, repository, settings, client_factory=DeepSeekClient):
        self.repository = repository
        self.settings = settings
        self.client_factory = client_factory

    def _ensure_publicity(self, project):
        if project.publicity is None:
            project.publicity = Publicity()
        return project.publicity

    @exclusive_generation
    def generate(self, project_id: str, channel: str):
        if channel not in CHANNEL_FIELDS:
            raise ValueError("不支持的宣传渠道。")

        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")

        label = CHANNEL_LABELS[channel]
        started = perf_counter()
        client = None
        success = False
        detail = f"{label}未完成，原文案保留。"
        error: Exception | None = None
        try:
            client = self.client_factory(self.settings)
            text = PublicityDocumentAgent(client).run(project, channel)
            if len(text) < 20:
                raise DeepSeekError("模型返回内容过短，请重试生成。")
            publicity = self._ensure_publicity(project)
            setattr(publicity, CHANNEL_FIELDS[channel], text)
            publicity.generated_at = datetime.now(timezone.utc)
            success = True
            detail = f"已生成「{label}」，可在宣传运营看板查看与编辑。"
        except (DeepSeekError, ValueError, FileNotFoundError) as exc:
            detail = str(exc)
            error = exc
        except Exception as exc:
            detail = f"{label}生成异常，未替换原文案，请稍后重试。"
            error = DeepSeekError(detail)
            error.__cause__ = exc
        finally:
            project.agent_runs.append(
                AgentRun(
                    module="宣传运营",
                    seconds=perf_counter() - started,
                    api_requests=getattr(client, "attempts", 0),
                    succeeded=success,
                )
            )
            project.workflow_logs.append(
                WorkflowLog(
                    module="宣传运营",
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

    def save(self, project_id: str, channel: str, text: str):
        if channel not in CHANNEL_FIELDS:
            raise ValueError("不支持的宣传渠道。")
        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")

        content = (text or "").strip()
        if not content:
            raise ValueError("文案不能为空。")
        if len(content) > 20000:
            raise ValueError("文案过长，请控制在 20000 字以内。")

        publicity = self._ensure_publicity(project)
        setattr(publicity, CHANNEL_FIELDS[channel], content)
        return self.repository.save(project, expected_updated_at=project.updated_at)
