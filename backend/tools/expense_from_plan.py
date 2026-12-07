"""Parse「七、经费预算及物资」tables into reimbursement expense rows."""
from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation

from models import EventProject, ExpenseItem

SECTION_PATTERN = re.compile(
    r"##\s*七[、.．]\s*经费预算[及与]物资\s*(.*?)(?=\n##\s*八[、.．]|\Z)",
    re.S,
)
ROW_PATTERN = re.compile(
    r"^\|\s*(?P<name>[^|]+?)\s*\|\s*(?P<qty>[^|]+?)\s*\|\s*(?P<unit>[^|]*?)\s*\|\s*(?P<total>[^|]*?)\s*\|\s*(?P<note>[^|]*?)\s*\|$",
    re.M,
)


def _extract_section(markdown: str) -> str:
    match = SECTION_PATTERN.search(markdown or "")
    return match.group(1).strip() if match else ""


def _to_money(value: str) -> Decimal | None:
    text = (value or "").strip().replace(",", "").replace("¥", "").replace("元", "")
    if not text or text in {"-", "—", "/", "合计", "小计"}:
        return None
    try:
        amount = Decimal(text)
    except InvalidOperation:
        return None
    if amount < 0:
        return None
    return amount.quantize(Decimal("0.01"))


def _is_header_or_total(name: str) -> bool:
    cleaned = re.sub(r"[\s*`]", "", name)
    return cleaned in {"物资名称", "名称", "项目", "预算合计", "合计", "总计"} or "合计" in cleaned


def parse_expense_items(project: EventProject) -> list[ExpenseItem]:
    section = _extract_section(project.plan_markdown or "")
    if not section:
        raise ValueError("策划案中未找到「七、经费预算及物资」表格，请先生成或完善策划案。")

    items: list[ExpenseItem] = []
    for match in ROW_PATTERN.finditer(section):
        name = match.group("name").strip()
        if name.startswith("---") or _is_header_or_total(name):
            continue
        qty = match.group("qty").strip()
        total = _to_money(match.group("total"))
        if total is None:
            unit = _to_money(match.group("unit"))
            qty_num = re.search(r"\d+", qty)
            if unit is not None and qty_num:
                total = (unit * Decimal(qty_num.group(0))).quantize(Decimal("0.01"))
        if total is None:
            continue
        name_qty = f"{name} × {qty}" if qty else name
        note = match.group("note").strip()
        if note in {"-", "—", "/"}:
            note = ""
        items.append(
            ExpenseItem(
                name_qty=name_qty[:500],
                amount=total,
                owner="（待补充）",
                notes=note[:2000],
                status="待确认",
                source="plan",
            )
        )

    if not items:
        raise ValueError("未能从经费预算表格解析出有效条目，请检查表格格式后重试。")
    return items
