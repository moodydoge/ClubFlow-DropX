"""Markdown planning-document agent driven by the campus planning system prompt."""
from __future__ import annotations

from pathlib import Path

from agents.planning import planning_input
from models import EventProject
from services.deepseek_client import DeepSeekClient

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "smart_planning.md"


def load_system_prompt() -> str:
    if not PROMPT_PATH.is_file():
        raise FileNotFoundError(f"未找到智能策划提示词：{PROMPT_PATH}")
    return PROMPT_PATH.read_text(encoding="utf-8").strip()


def build_user_message(project: EventProject) -> str:
    data = planning_input(project)
    lines = [
        "请根据以下活动基本信息，直接生成完整的活动策划案初稿（Markdown）。",
        "",
        f"- 活动名称：{data.get('name') or '（待补充）'}",
        f"- 活动类型：{data.get('activity_type') or '（待补充）'}",
        f"- 活动日期：{data.get('event_date') or '（待补充）'}",
        f"- 开始时间：{data.get('start_time') or '（待补充）'}",
        f"- 活动地点：{data.get('location') or '（待补充）'}",
        f"- 预计参与人数：{data.get('expected_attendees') or '（待补充）'}",
        f"- 活动预算（元）：{data.get('budget_limit') or '（待补充）'}",
        f"- 预计时长（分钟）：{data.get('duration_minutes') or '（待补充）'}",
        f"- 目标受众：{data.get('target_audience') or '（待补充）'}",
        f"- 主办/组织：{data.get('organizer') or '（待补充）'}",
        f"- 嘉宾/核心成员：{data.get('guests') or '（待补充）'}",
        f"- 报名/会议链接：{data.get('registration_url') or '（待补充）'}",
        f"- 活动基本构想：{data.get('description') or '（待补充）'}",
        f"- 初步议程：{data.get('agenda_text') or '（待补充）'}",
        f"- 活动细节/准备事项：{data.get('details_text') or '（待补充）'}",
        f"- 其他补充要求：{data.get('requirements') or '无'}",
    ]
    return "\n".join(lines)


SECTION_TITLES = (
    "一、活动背景",
    "二、活动目的及意义",
    "三、活动概况",
    "四、活动组织与筹办",
    "五、活动流程",
    "六、人员安排",
    "七、经费预算及物资",
    "八、应急预案",
)


def strip_markdown_fences(markdown: str) -> str:
    text = markdown.strip()
    if not text.startswith("```"):
        return text
    lines = text.splitlines()
    if lines and lines[0].startswith("```"):
        lines = lines[1:]
    if lines and lines[-1].strip() == "```":
        lines = lines[:-1]
    return "\n".join(lines).strip()


class PlanDocumentAgent:
    def __init__(self, client: DeepSeekClient):
        self.client = client

    def run(self, project: EventProject) -> str:
        system = load_system_prompt()
        user = build_user_message(project)
        markdown = self.client.generate_text(
            [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            max_tokens=8192,
        )
        return strip_markdown_fences(markdown)

    def revise(self, project: EventProject, *, section: str, instruction: str) -> str:
        current = (project.plan_markdown or "").strip()
        if not current:
            raise ValueError("尚无策划案，请先生成后再提出修改。")
        if section not in SECTION_TITLES:
            raise ValueError("请选择有效的策划案板块。")
        instruction = instruction.strip()
        if len(instruction) < 4:
            raise ValueError("请用自然语言说明希望如何修改。")

        system = (
            load_system_prompt()
            + "\n\n## 局部修订任务\n"
            "你现在要在已有策划案基础上做局部修订，而不是从零重写。\n"
            f"仅重点改写「{section}」及其直接相关内容；其余板块尽量保持原意与结构，"
            "仅在事实冲突时做最小必要同步（例如预算、时间、岗位名称）。\n"
            "必须输出完整 Markdown 策划案（含全部八大板块），不要只输出被修改的那一节，"
            "不要解释修改过程。"
        )
        user = (
            build_user_message(project)
            + "\n\n## 当前策划案全文\n\n"
            + current
            + f"\n\n## 需要修改的板块\n{section}\n\n"
            + f"## 修改内容/方向\n{instruction}\n"
        )
        markdown = self.client.generate_text(
            [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            max_tokens=8192,
        )
        return strip_markdown_fences(markdown)
