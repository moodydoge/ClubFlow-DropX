"""Markdown publicity agent driven by the campus publicity system prompt."""
from __future__ import annotations

from pathlib import Path

from models import EventProject
from services.deepseek_client import DeepSeekClient

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "publicity.md"

CHANNEL_LABELS = {
    "group_notice": "群聊通知",
    "poster_prompt": "海报设计提示词",
    "article": "活动推文",
    "summary_article": "总结推文",
}

CHANNEL_INSTRUCTIONS = {
    "group_notice": (
        "本次只需要生成「一、群通知文案」。"
        "请直接输出可复制发布的完整群通知正文，不要输出海报提示词、推文或其他板块，"
        "也不要添加写作说明或前后缀标题。"
    ),
    "poster_prompt": (
        "本次只需要生成「二、AI海报生成提示词」。"
        "请直接输出可提交给生图 AI 的完整中文提示词，以及需要人工添加或确认的信息；"
        "不要输出群通知、推文或其他板块，也不要添加写作说明。"
    ),
    "article": (
        "本次只需要生成「三、微信公众号活动推文」。"
        "默认生成活动预告型推文；请直接输出主标题、备选标题、完整正文及必要配图建议；"
        "不要输出群通知、海报提示词或其他板块，也不要添加写作说明。"
    ),
    "summary_article": (
        "本次只需要生成「微信公众号活动回顾型推文」。"
        "请按类型B活动回顾型结构输出主标题、完整正文及必要配图建议；"
        "对未提供的实际开展情况、到场人数、现场反馈与活动成果统一标注“（待补充）”，"
        "禁止把未确认内容写成已发生事实；不要输出群通知、海报提示词或其他板块，也不要添加写作说明。"
    ),
}


def load_system_prompt() -> str:
    if not PROMPT_PATH.is_file():
        raise FileNotFoundError(f"未找到宣传运营提示词：{PROMPT_PATH}")
    return PROMPT_PATH.read_text(encoding="utf-8").strip()


def build_user_message(project: EventProject, channel: str) -> str:
    plan = (project.plan_markdown or "").strip()
    facts = [
        f"- 活动名称：{project.name}",
        f"- 活动类型：{project.activity_type}",
        f"- 活动日期：{project.event_date}",
        f"- 开始时间：{project.start_time or '（待补充）'}",
        f"- 活动地点：{project.location}",
        f"- 预计人数：{project.expected_attendees}",
        f"- 预算上限：{project.budget_limit}",
        f"- 目标受众：{project.target_audience}",
        f"- 主办/组织：{project.organizer or '（待补充）'}",
        f"- 嘉宾：{project.guests or '（待补充）'}",
        f"- 报名/链接：{project.registration_url or '（待补充）'}",
        f"- 活动构想：{project.description}",
        f"- 初步议程：{(project.agenda_text or '').strip() or '（待补充）'}",
        f"- 活动细节/准备事项：{(project.details_text or '').strip() or '（待补充）'}",
    ]
    parts = [
        f"请根据以下活动信息，生成「{CHANNEL_LABELS[channel]}」。",
        CHANNEL_INSTRUCTIONS[channel],
        "",
        "## 活动基本信息",
        *facts,
    ]
    if plan:
        parts.extend(["", "## 活动策划案全文", plan])
    else:
        parts.append("\n（当前尚无完整策划案 Markdown，请依据基本信息主动生成。）")
    return "\n".join(parts)


def strip_fences(text: str) -> str:
    content = text.strip()
    if not content.startswith("```"):
        return content
    lines = content.splitlines()
    if lines and lines[0].startswith("```"):
        lines = lines[1:]
    if lines and lines[-1].strip() == "```":
        lines = lines[:-1]
    return "\n".join(lines).strip()


class PublicityDocumentAgent:
    def __init__(self, client: DeepSeekClient):
        self.client = client

    def run(self, project: EventProject, channel: str) -> str:
        if channel not in CHANNEL_INSTRUCTIONS:
            raise ValueError("不支持的宣传渠道。")
        system = (
            load_system_prompt()
            + "\n\n## 本次任务约束\n"
            + CHANNEL_INSTRUCTIONS[channel]
        )
        text = self.client.generate_text(
            [
                {"role": "system", "content": system},
                {"role": "user", "content": build_user_message(project, channel)},
            ],
            max_tokens=4096,
        )
        return strip_fences(text)
