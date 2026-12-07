from decimal import Decimal
from models import BudgetItem
from models import BudgetValidation, Money
from pydantic import TypeAdapter, ValidationError


def budget_total(items: list[BudgetItem]) -> Decimal:
    return sum((item.unit_price * item.quantity for item in items), Decimal("0.00"))


def budget_remaining(limit: Decimal, items: list[BudgetItem]) -> Decimal:
    return limit - budget_total(items)


def validate_budget(items: list[BudgetItem | dict], limit: Decimal | str) -> BudgetValidation:
    """Revalidate at tool boundary; invalid data never gets a fabricated total."""
    try:
        cap = TypeAdapter(Money).validate_python(limit)
        parsed = [BudgetItem.model_validate(x.model_dump() if isinstance(x, BudgetItem) else x) for x in items]
    except (ValidationError, TypeError, ValueError):
        return BudgetValidation(valid=False, issues=["预算存在非法金额、数量或上限；金额须非负、有限且最多两位小数。"])
    total = budget_total(parsed)
    overspend = max(total - cap, Decimal("0.00"))
    issues = []
    if not parsed:
        issues.append("预算明细不能为空。")
    elif total == 0:
        issues.append("全零预算不能自动通过；请提供可执行的成本估算，或人工核实零成本方案。")
    if any(item.unit_price == 0 and not item.notes.strip() for item in parsed):
        issues.append("零价项目必须注明免费资源的来源与依据，不得虚构赞助。")
    if overspend:
        issues.append(f"预算超支 {overspend:.2f} 元，请缩减非必要支出并保留必要资源。")
    return BudgetValidation(valid=not issues, total=total, limit=cap, overspend=overspend, issues=issues)
