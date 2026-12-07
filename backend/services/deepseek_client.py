"""Bounded OpenAI-compatible JSON requests. Never log credentials or raw errors."""
import json
import time
from typing import TypeVar

from openai import OpenAI, APIConnectionError, APIStatusError, APITimeoutError
from pydantic import BaseModel, ValidationError

from config import Settings
from models import TokenUsage

T = TypeVar("T", bound=BaseModel)


class DeepSeekError(Exception):
    pass


class DeepSeekClient:
    def __init__(self, settings: Settings, *, sdk=None, sleep=time.sleep):
        if not settings.api_configured:
            raise DeepSeekError("未配置 DEEPSEEK_API_KEY，请在本地 .env 中填写后重试。")
        self.settings = settings
        self.sdk = sdk or OpenAI(api_key=settings.deepseek_api_key.get_secret_value(),
                                 base_url=settings.deepseek_base_url,
                                 timeout=settings.request_timeout_seconds, max_retries=0)
        self.sleep = sleep
        self.usage: list[TokenUsage] = []
        self.attempts = 0

    def close(self):
        self.sdk.close()

    def generate_text(self, messages: list[dict], *, max_tokens: int | None = None) -> str:
        """Plain Markdown/text completion (no JSON schema enforcement)."""
        working = list(messages)
        reason = "模型请求失败。"
        tokens = max_tokens or self.settings.max_output_tokens
        for retry in range(self.settings.max_retries + 1):
            self.attempts += 1
            try:
                response = self.sdk.chat.completions.create(
                    model=self.settings.deepseek_model,
                    messages=working,
                    max_tokens=tokens,
                    extra_body={"thinking": {"type": self.settings.thinking_mode}},
                )
                usage = response.usage
                self.usage.append(TokenUsage(
                    attempt=self.attempts,
                    prompt_tokens=usage.prompt_tokens if usage else None,
                    completion_tokens=usage.completion_tokens if usage else None,
                    total_tokens=usage.total_tokens if usage else None,
                ))
                if not response.choices:
                    reason = "模型返回空响应。"
                elif response.choices[0].finish_reason not in ("stop", "length"):
                    reason = "模型输出未正常完成，请稍后重试。"
                elif not response.choices[0].message.content or not response.choices[0].message.content.strip():
                    reason = "模型返回空内容。"
                else:
                    return response.choices[0].message.content.strip()
            except APITimeoutError:
                reason = "DeepSeek 请求超时，请稍后重试。"
            except APIConnectionError:
                reason = "无法连接 DeepSeek，请检查网络和接口地址。"
            except APIStatusError as exc:
                if exc.status_code in (401, 403):
                    raise DeepSeekError("DeepSeek 身份验证失败，请检查密钥和访问权限。") from None
                if exc.status_code not in (408, 429) and exc.status_code < 500:
                    raise DeepSeekError(
                        f"DeepSeek 拒绝请求（HTTP {exc.status_code}），请检查模型名称、余额与接口配置。"
                    ) from None
                reason = f"DeepSeek 暂时不可用（HTTP {exc.status_code}），请稍后重试。"
            if retry < self.settings.max_retries:
                working.append({
                    "role": "user",
                    "content": "上一次未得到有效结果。请直接输出完整 Markdown 策划案，不要解释失败原因。",
                })
                self.sleep(min(2 ** retry, 4))
        raise DeepSeekError(f"{reason} 已达请求重试上限（{self.settings.max_retries} 次）。")

    def generate(self, messages: list[dict], schema: type[T]) -> T:
        working = list(messages)
        reason = "模型请求失败。"
        for retry in range(self.settings.max_retries + 1):
            self.attempts += 1
            try:
                response = self.sdk.chat.completions.create(
                    model=self.settings.deepseek_model, messages=working,
                    response_format={"type": "json_object"},
                    max_tokens=self.settings.max_output_tokens,
                    extra_body={"thinking": {"type": self.settings.thinking_mode}},
                )
                usage = response.usage
                self.usage.append(TokenUsage(attempt=self.attempts,
                    prompt_tokens=usage.prompt_tokens if usage else None,
                    completion_tokens=usage.completion_tokens if usage else None,
                    total_tokens=usage.total_tokens if usage else None))
                if not response.choices:
                    reason = "模型返回空响应。"
                elif response.choices[0].finish_reason != "stop":
                    reason = "模型输出被截断或未正常完成，请缩短需求或增大输出 Token 上限。"
                elif not response.choices[0].message.content or not response.choices[0].message.content.strip():
                    reason = "模型返回空内容。"
                else:
                    try:
                        return schema.model_validate_json(response.choices[0].message.content)
                    except ValidationError as exc:
                        # Only field paths and error types; never echo untrusted response values.
                        errors = [{"field": list(e["loc"]), "type": e["type"]} for e in exc.errors()]
                        reason = "模型返回非法 JSON 或字段未通过结构校验。"
                        working.append({"role": "user", "content": "请重新输出完整 JSON，修正以下字段错误：" + json.dumps(errors, ensure_ascii=False)})
            except APITimeoutError:
                reason = "DeepSeek 请求超时，请稍后重试。"
            except APIConnectionError:
                reason = "无法连接 DeepSeek，请检查网络和接口地址。"
            except APIStatusError as exc:
                if exc.status_code in (401, 403):
                    raise DeepSeekError("DeepSeek 身份验证失败，请检查密钥和访问权限。") from None
                if exc.status_code not in (408, 429) and exc.status_code < 500:
                    raise DeepSeekError(f"DeepSeek 拒绝请求（HTTP {exc.status_code}），请检查模型名称、余额与接口配置。") from None
                reason = f"DeepSeek 暂时不可用（HTTP {exc.status_code}），请稍后重试。"
            if retry < self.settings.max_retries:
                working.append({"role": "user", "content": "上一次未得到有效结果。仅输出符合 schema 的完整 JSON，保持简洁，不使用 Markdown 代码块。"})
                self.sleep(min(2 ** retry, 4))
        raise DeepSeekError(f"{reason} 已达请求重试上限（{self.settings.max_retries} 次）。")
