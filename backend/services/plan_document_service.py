"""Generate and persist Markdown planning documents for the DropX plan board."""
from __future__ import annotations

from time import perf_counter

from agents.plan_document import PlanDocumentAgent
from models import AgentRun, WorkflowLog
from services.deepseek_client import DeepSeekClient, DeepSeekError
from services.ui_safety import exclusive_generation


class PlanDocumentService:
    def __init__(self, repository, settings, client_factory=DeepSeekClient):
        self.repository = repository
        self.settings = settings
        self.client_factory = client_factory

    @exclusive_generation
    def generate(self, project_id: str):
        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")

        started = perf_counter()
        client = None
        success = False
        detail = "智能策划未完成，原文档保留。"
        error: Exception | None = None
        try:
            # Planning docs are longer; give DeepSeek more wall-clock time than the default.
            planning_settings = self.settings.model_copy(update={"request_timeout_seconds": 120.0})
            client = self.client_factory(planning_settings)
            markdown = PlanDocumentAgent(client).run(project)
            if len(markdown) < 80:
                raise DeepSeekError("模型返回内容过短，请重试生成。")
            project.plan_markdown = markdown
            success = True
            detail = "已生成 Markdown 策划案，可在智能策划看板查看。"
        except (DeepSeekError, ValueError, FileNotFoundError) as exc:
            detail = str(exc)
            error = exc
        except Exception as exc:
            detail = "智能策划服务异常，未替换原文档，请稍后重试。"
            error = DeepSeekError(detail)
            error.__cause__ = exc
        finally:
            project.agent_runs.append(
                AgentRun(
                    module="智能策划",
                    seconds=perf_counter() - started,
                    api_requests=getattr(client, "attempts", 0),
                    succeeded=success,
                )
            )
            project.workflow_logs.append(
                WorkflowLog(
                    module="智能策划",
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

    @exclusive_generation
    def revise(self, project_id: str, *, section: str, instruction: str):
        project = self.repository.load(project_id)
        if project is None:
            raise ValueError("活动不存在。")

        started = perf_counter()
        client = None
        success = False
        detail = "局部修改未完成，原策划案保留。"
        error: Exception | None = None
        try:
            planning_settings = self.settings.model_copy(update={"request_timeout_seconds": 120.0})
            client = self.client_factory(planning_settings)
            markdown = PlanDocumentAgent(client).revise(
                project, section=section, instruction=instruction
            )
            if len(markdown) < 80:
                raise DeepSeekError("模型返回内容过短，请重试修改。")
            project.plan_markdown = markdown
            success = True
            detail = f"已按「{section}」的修改意见更新策划案。"
        except (DeepSeekError, ValueError, FileNotFoundError) as exc:
            detail = str(exc)
            error = exc
        except Exception as exc:
            detail = "策划局部修改异常，未替换原文档，请稍后重试。"
            error = DeepSeekError(detail)
            error.__cause__ = exc
        finally:
            project.agent_runs.append(
                AgentRun(
                    module="智能策划",
                    seconds=perf_counter() - started,
                    api_requests=getattr(client, "attempts", 0),
                    succeeded=success,
                )
            )
            project.workflow_logs.append(
                WorkflowLog(
                    module="智能策划",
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
