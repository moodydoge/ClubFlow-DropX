"""Canonical facts and template validation prevent generated dates/links drifting."""
import re
from datetime import timedelta
from string import Formatter

from models import EventProject, PublicityOutput

COPY_FIELDS = {"wechat_article": "微信公众号活动推文", "title": "活动宣传标题",
               "short_intro": "简短介绍", "group_notice": "社群报名通知", "poster_copy": "海报文字内容"}


def facts(project: EventProject) -> dict[str, str]:
    return {"event_name": project.name, "event_date": project.event_date.isoformat(),
            "event_time": project.start_time.strftime("%H:%M") if project.start_time else "待确认",
            "location": "待确认" if project.location in ("待定", "待确认", "未定") else project.location,
            "expected_attendees": str(project.expected_attendees), "duration_minutes": str(project.duration_minutes),
            "organizer": project.organizer or "待确认", "guests": project.guests or "待确认",
            "registration_url": str(project.registration_url) if project.registration_url else "待确认"}


def render_template(text: str, project: EventProject) -> str:
    return text.format_map(facts(project))


def fact_block(project: EventProject) -> str:
    return render_template("活动：{event_name}\n日期：{event_date}\n开始时间：{event_time}\n地点：{location}\n"
                           "预计人数：{expected_attendees} 人\n时长：{duration_minutes} 分钟\n主办方：{organizer}\n"
                           "嘉宾：{guests}\n报名链接：{registration_url}", project)


def rendered_copy(content: PublicityOutput, field: str, project: EventProject) -> str:
    copy = render_template(getattr(content, field), project)
    return copy if field == "title" else copy + "\n\n" + fact_block(project)


def validate_publicity(content: PublicityOutput, project: EventProject) -> list[str]:
    issues = []
    allowed = facts(project)
    texts = [(label, getattr(content, field)) for field, label in COPY_FIELDS.items()]
    texts.extend(("宣传安排", item.channel + "\n" + item.action) for item in content.schedule)
    for label, text in texts:
        try:
            for _, field, spec, conversion in Formatter().parse(text):
                if field is not None and (field not in allowed or spec or conversion):
                    raise ValueError
            render_template(text, project)
        except (KeyError, ValueError, AttributeError, IndexError):
            issues.append(f"{label}含未知占位符；请使用提供的活动事实字段。")
            continue
        # Facts must be referenced, never independently authored in free copy.
        if re.search(r"https?://|www\.|\b[\w-]+\.(?:com|cn|org|net)\b|\d{1,4}[-/.年]\d{1,2}(?:[-/.月]\d{1,2})?|\d{1,2}[:：]\d{2}|\d+\s*(?:人|名|位|分钟|点|号|日)|星期[一二三四五六日天]|周[一二三四五六日天]", text, re.I):
            issues.append(f"{label}包含手写日期、时间、人数或链接；请改用事实占位符。")
        for word, placeholder in [("主办", "{organizer}"), ("承办", "{organizer}"), ("协办", "{organizer}"),
                                  ("嘉宾", "{guests}"), ("报名链接", "{registration_url}"),
                                  ("地点", "{location}"), ("地址", "{location}")]:
            for line in text.splitlines():
                if word in line and placeholder not in line:
                    issues.append(f"{label}中的{word}必须引用主项目占位符。")
        if re.search(r"明天|后天|今天|明日|今晚|本周|下周|本月|下月", text):
            issues.append(f"{label}不能使用会失效的相对日期，请引用活动日期。")
        if re.search(r"[零〇一二三四五六七八九十百千万两]+(?:人|名|位|分钟|点|月|日)", text):
            issues.append(f"{label}不能手写中文数字形式的人数或时间，请引用事实字段。")
        if re.search(r"教授|院长|讲师|专家|校学生会|社团联合会", text):
            issues.append(f"{label}中的组织或嘉宾身份请使用主项目占位符，不能自行补充。")
    if "{event_name}" not in content.title:
        issues.append("宣传标题必须引用 {event_name}，保持活动名称一致。")
    for field in ("wechat_article", "group_notice", "poster_copy"):
        if "{event_name}" not in getattr(content, field):
            issues.append(f"{COPY_FIELDS[field]}必须引用活动名称占位符。")
    offsets = [item.day_offset for item in content.schedule]
    if offsets != sorted(offsets):
        issues.append("宣传时间安排须按时间先后排序。")
    return list(dict.fromkeys(issues))


def publicity_schedule(content: PublicityOutput, project: EventProject) -> list[dict]:
    return [{"日期": (project.event_date + timedelta(days=s.day_offset)).isoformat(),
             "渠道": render_template(s.channel, project), "宣传动作": render_template(s.action, project)} for s in content.schedule]
