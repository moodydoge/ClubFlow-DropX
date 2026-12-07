"""Small UI and process-local concurrency guards; no external task framework."""
from contextlib import contextmanager
from functools import wraps
from threading import Lock
from time import monotonic

try:
    import streamlit as st
except ImportError:  # FastAPI / headless API process
    st = None

_registry_lock = Lock()
_running = set()


@contextmanager
def generation_guard(project_id):
    key = str(project_id)
    with _registry_lock:
        if key in _running:
            raise ValueError("该活动已有 Agent 正在运行，请等待完成后再操作。")
        _running.add(key)
    try:
        yield
    finally:
        with _registry_lock:
            _running.discard(key)


def exclusive_generation(method):
    @wraps(method)
    def guarded(self, project_id, *args, **kwargs):
        with generation_guard(project_id):
            return method(self, project_id, *args, **kwargs)

    return guarded


@contextmanager
def ui_boundary():
    if st is None:
        yield
        return
    try:
        yield
    except Exception:
        st.error(
            "当前操作未完成。请重新加载活动后重试；若仍失败，请检查本地数据目录权限、磁盘空间及接口配置。已保存数据不会因此被清空。"
        )
    finally:
        pending = st.session_state.pop("_generation_pending", None)
        if pending:
            st.session_state[pending] = monotonic()


def generation_button(label, project_id, **kwargs):
    if st is None:
        raise RuntimeError("generation_button 仅用于 Streamlit UI。")
    clicked = st.button(label, **kwargs)
    if not clicked:
        return False
    key = f"_last_generate_{project_id}_{label}"
    if monotonic() - st.session_state.get(key, float("-inf")) < 2:
        st.info("刚刚已处理此请求，请查看结果；如需重新生成，请稍候再次点击。")
        return False
    st.session_state["_generation_pending"] = key
    return True
