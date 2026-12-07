"""Feedback import and deterministic facts; never infer missing measurements."""
import csv
import hashlib
import io
import json
import re
from decimal import Decimal
from models import Feedback

CSV_TEMPLATE = '反馈,问题,改进建议,评分\n讲解清晰,互动时间不足,增加演示,4\n'

def import_feedback_csv(data: bytes) -> dict:
    if len(data) > 1024 * 1024:
        raise ValueError('反馈文件不能超过 1 MB。')
    try:
        reader = csv.DictReader(io.StringIO(data.decode('utf-8-sig')), strict=True)
        if not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames) or not set(reader.fieldnames) <= {'反馈', '问题', '改进建议', '评分'} or '反馈' not in reader.fieldnames:
            raise ValueError('CSV 须有“反馈”列，可选“问题、改进建议、评分”列。')
        rows = list(reader)
        if not rows or len(rows) > 1000:
            raise ValueError('CSV 须包含 1–1000 条反馈。')
        ratings = []
        for row in rows:
            if None in row or any(v is None for v in row.values()) or not any(v.strip() for v in row.values()):
                raise ValueError('CSV 存在缺列、多列或空记录。')
            rating = row.get('评分', '').strip()
            if rating:
                value = Decimal(rating)
                if not value.is_finite() or not 1 <= value <= 5:
                    raise ValueError('评分须为 1–5 或留空。')
                ratings.append(value)
        def join(column):
            value = '\n'.join(row.get(column, '').strip() for row in rows if row.get(column, '').strip())
            if len(value) > 10000:
                raise ValueError('汇总文本超过 10000 字，请缩小文件。')
            return value
        # State the rating denominator explicitly, without implying population satisfaction.
        summary = join('反馈')
        if ratings:
            summary += f'\nCSV 已评分样本数：{len(ratings)}；评分均值：{sum(ratings) / len(ratings):.2f}/5（仅该样本）。'
        return dict(anonymous_summary=summary, problems=join('问题'), suggestions=join('改进建议'), responses=len(rows),
                    average_rating=float(sum(ratings) / len(ratings)) if ratings else None)
    except (UnicodeError, csv.Error, ArithmeticError) as exc:
        raise ValueError('CSV 格式或评分无效，请使用 UTF-8 编码和模板列名。') from exc

def has_feedback(project):
    f = project.feedback
    return f is not None and (f.actual_attendees is not None or f.actual_spend is not None or any((f.completion, f.anonymous_summary, f.problems, f.suggestions)))

def review_fingerprint(project):
    data = dict(name=project.name, date=str(project.event_date), expected=project.expected_attendees,
                budget=str(project.budget_limit), plan=project.plan.model_dump(mode='json') if project.plan else None,
                feedback=project.feedback.model_dump(mode='json') if project.feedback else None)
    return hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode()).hexdigest()

def review_current(project):
    return bool(has_feedback(project) and project.retrospective and project.retrospective.analysis and
                project.retrospective.source_fingerprint == review_fingerprint(project))

def review_facts(project):
    f = project.feedback
    if not has_feedback(project):
        raise ValueError('待活动完成后填写')
    return {'实际参与人数': f.actual_attendees, '实际支出（元）': str(f.actual_spend) if f.actual_spend is not None else None,
            '活动完成情况': f.completion or '待确认', '用户反馈': f.anonymous_summary or '待确认',
            '存在的问题': f.problems or '待确认', '改进建议': f.suggestions or '待确认',
            '反馈样本条数': f.responses if f.responses else '未统计', '测试数据': f.is_test_data}

def review_calculations(project):
    f = project.feedback
    result = {}
    if f and f.actual_attendees is not None:
        result['实际人数 / 预计人数（非满意度）'] = f'{Decimal(f.actual_attendees) / project.expected_attendees * 100:.2f}%'
    if f and f.actual_spend is not None:
        result['预算上限（元）'] = str(project.budget_limit)
        result['预算剩余（负数为超支，元）'] = str(project.budget_limit - f.actual_spend)
        if project.budget_limit:
            result['预算执行率'] = f'{f.actual_spend / project.budget_limit * 100:.2f}%'
    return result

def validate_review(analysis):
    # Numerical results belong only in the deterministic facts/calculations panels.
    for value in analysis.model_dump().values():
        if re.search(r'\d|[%％]|[零〇一二三四五六七八九十百千万两]+\s*(人|元|分|成|%|％)', value):
            raise ValueError('AI 分析不能新增数值；人数、支出与比例由事实和程序计算区展示。')
        if any(term in value for term in ('满意度达到', '全体满意', '全部满意', '圆满成功', '所有目标均已完成')):
            raise ValueError('分析包含未经证实的总体效果断言。')
