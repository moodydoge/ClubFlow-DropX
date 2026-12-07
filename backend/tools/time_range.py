"""Local clock arithmetic; no model-generated duration calculations."""
from datetime import time


def resolve_time_range(start_hour, start_minute, end_hour, end_minute, days, legacy_duration):
    if start_hour is None:
        return None, legacy_duration
    for value, maximum in [(start_hour, 23), (end_hour, 23), (start_minute, 59), (end_minute, 59), (days, 7)]:
        if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= maximum:
            raise ValueError('请选择完整且有效的开始时刻、结束时刻和结束日期。')
    start = start_hour * 60 + start_minute
    end = days * 1440 + end_hour * 60 + end_minute
    if days == 0 and end < start:
        end += 1440
    duration = end - start
    if not 1 <= duration <= 10080:
        raise ValueError('结束时间须晚于开始时间，且活动时长须在 1 分钟至 7 天之间。')
    return time(start_hour, start_minute), duration
