"""Markdown retrospective report agent for the DropX review board."""
from __future__ import annotations

from pathlib import Path

from models import EventProject, Retrospective
from tools.feedback import has_feedback, review_fingerprint

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "review.md"


def load_system_prompt() -> str:
    if not PROMPT_PATH.is_file():
        raise FileNotFoundError(f"未找到复盘提示词：{PROMPT_PATH}")
    return PROMPT_PATH.read_text(encoding="utf-8").strip()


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


def build_user_message(project: EventProject) -> str:
    feedback = project.feedback
    facts = [
        f"- 活动名称：{project.name}",
        f"- 活动类型：{project.activity_type}",
        f"- 活动日期：{project.event_date}",
        f"- 活动地点：{project.location}",
        f"- 预计人数：{project.expected_attendees}",
        f"- 预算上限：{project.budget_limit}",
        f"- 主办/组织：{project.organizer or '（待补充）'}",
    ]
    parts = [
        "请根据以下信息生成《活动复盘报告》Markdown 全文。",
        "",
        "## 活动基本信息",
        *facts,
    ]

    if feedback:
        parts.extend(
            [
                "",
                "## 活动后反馈",
                f"- 实际参与人数：{feedback.actual_attendees if feedback.actual_attendees is not None else '（待补充）'}",
                f"- 反馈摘要：{feedback.anonymous_summary or '（待补充）'}",
                f"- 出现的问题：{feedback.problems or '（待补充）'}",
                f"- 复盘建议：{feedback.suggestions or '（待补充）'}",
                f"- 完成情况：{feedback.completion or '（待补充）'}",
                f"- 实际支出：{feedback.actual_spend if feedback.actual_spend is not None else '（待补充）'}",
                f"- 是否模拟数据：{'是' if feedback.is_test_data else '否'}",
            ]
        )

    if project.expense_items:
        parts.append("\n## 报销汇总")
        for item in project.expense_items:
            parts.append(
                f"- {item.name_qty}｜金额 {item.amount}｜负责人 {item.owner or '（待补充）'}｜"
                f"状态 {item.status}｜备注 {(item.notes or '').strip() or '（无）'}"
            )
    else:
        parts.append("\n## 报销汇总\n（尚未录入）")

    summary_article = ""
    if project.publicity:
        summary_article = (project.publicity.summary_article or "").strip()
    if summary_article:
        parts.extend(["", "## 已生成的总结推文（供参考，勿照抄编造事实）", summary_article])

    plan = (project.plan_markdown or "").strip()
    if plan:
        parts.extend(["", "## 活动策划案全文", plan])
    else:
        parts.append("\n（当前尚无完整策划案 Markdown。）")

    return "\n".join(parts)


class ReviewDocumentAgent:
    def __init__(self, client):
        self.client = client

    def run(self, project: EventProject) -> Retrospective:
        if not has_feedback(project):
            raise ValueError("请先填写并保存活动反馈后再运行复盘 Agent。")
        text = self.client.generate_text(
            [
                {"role": "system", "content": load_system_prompt()},
                {"role": "user", "content": build_user_message(project)},
            ],
            max_tokens=4096,
        )
        markdown = strip_fences(text)
        if len(markdown) < 80:
            raise ValueError("模型返回内容过短，请重试生成。")
        first_para = next(
            (line.strip() for line in markdown.splitlines() if line.strip() and not line.startswith("#")),
            "基于已提供反馈的活动复盘报告。",
        )
        return Retrospective(
            summary=first_para[:2000],
            report_markdown=markdown,
            source_fingerprint=review_fingerprint(project),
            usage=list(getattr(self.client, "usage", []) or []),
        )
