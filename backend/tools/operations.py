"""Deterministic task progress and deadlines; no model estimates."""
from datetime import datetime, time, timezone
from tools.execution import CAMPUS_TZ


def task_progress(project, now=None):
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError('当前时间必须包含时区。')
    tasks = [t for t in project.tasks if t.status != '已取消']
    completed = [t for t in tasks if t.status == '已完成' and t.completion_confirmed]
    deadlines = []
    for task in tasks:
        if task in completed:
            continue
        ddl = task.deadline_at or (datetime.combine(task.due_date, time(23, 59, 59), CAMPUS_TZ) if task.due_date else None)
        if ddl is None:
            continue
        if ddl.tzinfo is None:
            # Legacy timestamps are displayed explicitly as campus local time.
            ddl = ddl.replace(tzinfo=CAMPUS_TZ)
        deadlines.append({'任务': task.title, '任务ID': str(task.id),
                          '截止': ddl.astimezone(CAMPUS_TZ).strftime('%Y-%m-%d %H:%M') + ('（全天截止）' if not task.deadline_at else ''),
                          '提醒': '逾期' if ddl < now else '待办', '状态': task.status, '_ddl': ddl})
    deadlines.sort(key=lambda row: (row['_ddl'], row['任务ID']))
    return {'total': len(tasks), 'completed': len(completed),
            'fraction': len(completed)/len(tasks) if tasks else 0,
            'pending_review': sum(t.status == '待审核' for t in tasks),
            'unknown_ddl': sum(not t.deadline_at and not t.due_date for t in tasks if t not in completed),
            'deadlines': [{k:v for k,v in row.items() if k != '_ddl'} for row in deadlines]}
