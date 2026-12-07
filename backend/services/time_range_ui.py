"""Native scrollable hour/minute selectors; durations are computed in Python."""
import streamlit as st
from tools.time_range import resolve_time_range


def _time_state(identity, project):
    prefix = f'clock_{identity}_'
    duration = project.duration_minutes if project else 120
    start = project.start_time if project else None
    # Existing unknown times remain unknown until explicitly selected by the user.
    hour = start.hour if start else (None if project and not identity.startswith('new') else 14)
    minute = start.minute if start else 0
    end = (hour if hour is not None else 14) * 60 + minute + duration
    values = {'sh': hour, 'sm': minute, 'eh': end // 60 % 24, 'em': end % 60, 'days': end // 1440}
    for key, value in values.items():
        st.session_state.setdefault(prefix + key, value)
    return prefix, duration


def render_end_date(identity, project):
    prefix, _ = _time_state(identity, project)
    st.selectbox('结束日期', list(range(8)), key=prefix+'days',
                 format_func=lambda x: '当天（较早的结束时刻按次日计算）' if x == 0 else f'活动日期后 {x} 天')


def render_time_range(identity, project):
    prefix, duration = _time_state(identity, project)
    st.markdown('**活动时间 · 24 小时制**')
    left, right = st.columns(2)
    for col, label, h, m in [(left, '开始', 'sh', 'sm'), (right, '结束', 'eh', 'em')]:
        with col:
            hours, minutes = st.columns(2)
            with hours:
                st.selectbox(label + ' · 时', list(range(24)), index=None, key=prefix+h,
                             placeholder='待确认', format_func=lambda x: f'{x:02d}')
            with minutes:
                st.selectbox(label + ' · 分', list(range(60)), key=prefix+m, format_func=lambda x: f'{x:02d}')
    if st.session_state[prefix+'sh'] is None:
        st.caption(f'原活动时间待确认；未选择开始时刻时保留原时长 {duration} 分钟。')
    st.caption('滚动下拉列表选择时、分，点击底部保存按钮保存活动。')
    return (*(st.session_state[prefix+k] for k in ('sh', 'sm', 'eh', 'em', 'days')), duration)
