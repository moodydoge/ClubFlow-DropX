"""ClubFlow presentation system. No model calls or persistence in visual helpers."""
import base64
import inspect
import json
from html import escape
from pathlib import Path
import streamlit as st
from services.project_state import module_states
from tools.feedback import review_current
from services.branding import logo_image, palette_css, SLOGAN, CHINESE_NAME

ROOT = Path(__file__).resolve().parents[1]
PAGES = ['工作台首页', '新建活动', '活动概览', '经验知识库', '智能策划', '宣传运营', '执行管理', '人员与分工', '活动复盘', '交付中心']
META = {
    '新建活动': ('01 / START A PROJECT', '先把目标、时间和预算说清楚，让后续成果围绕同一份需求协作。'),
    '活动概览': ('02 / PROJECT OVERVIEW', '先看项目进展，再处理下一步。需求、成果和交付状态集中在这里。'),
    '经验知识库': ('03 / KNOWLEDGE LIBRARY', '源面板：整理关键经验，检索历史做法，人工开放后再交给 Agent。'),
    '智能策划': ('04 / MAKE A PLAN', '生成结构化方案，用程序检查预算和流程，再由你审核保存。'),
    '宣传运营': ('05 / SPREAD THE WORD', '同一份活动信息，多种校园表达。预览、修改并保存你的宣传内容。'),
    '执行管理': ('06 / MAKE IT HAPPEN', '把方案落到时间表和可跟进的任务，记录每一次真实进展。'),
    '人员与分工': ('TEAM / SHARED PROJECT', '确认具体人员，让每一项工作都有清晰的责任与协作关系。'),
    '活动复盘': ('07 / LEARN FROM REALITY', '录入实际发生的数据，把事实、程序计算和 AI 分析分开呈现。'),
    '交付中心': ('08 / READY TO DELIVER', '把最新成果打包带走，缺失内容和待确认信息会明确列出。'),
}


def render_theme():
    css = (ROOT / 'assets/clubflow.css').read_text(encoding='utf-8-sig')
    for token, name in [('__QUANTICO_REGULAR__', 'Quantico-Regular.ttf'), ('__QUANTICO_BOLD__', 'Quantico-Bold.ttf')]:
        css = css.replace(token, base64.b64encode((ROOT / 'assets/fonts' / name).read_bytes()).decode('ascii'))
    st.markdown('<style>' + palette_css() + css + '</style>', unsafe_allow_html=True)
    st.html('''<script>(()=>{
if(window.__clubflowChineseHints)return;
const translate=()=>document.querySelectorAll('[data-testid="InputInstructions"] span').forEach(el=>{
const text=el.textContent;
const zh=text.replace('Press Enter to submit form','按回车键提交表单').replace('Press Ctrl+Enter to submit form','按 Ctrl+Enter 提交表单').replace('Press ⌘+Enter to submit form','按 ⌘+Enter 提交表单').replace('Press Enter to apply','按回车键确认').replace('Press Ctrl+Enter to apply','按 Ctrl+Enter 确认').replace('Press ⌘+Enter to apply','按 ⌘+Enter 确认');
if(text!==zh)el.textContent=zh;
});
window.__clubflowChineseHints=new MutationObserver(translate);
window.__clubflowChineseHints.observe(document.body,{subtree:true,childList:true,characterData:true});translate();
})();</script>''', unsafe_allow_javascript=True)


def sidebar_navigation():
    st.session_state.setdefault('cf_page', st.session_state.get('navigation', '工作台首页'))
    st.session_state.navigation = st.session_state.cf_page
    # 新建活动降级：仍可从侧栏进入，但放在准备组末位且视觉权重低于概览/知识库
    groups = [
        ('首页', ['工作台首页']),
        ('准备', ['活动概览', '经验知识库', '新建活动']),
        ('运营', ['智能策划', '宣传运营', '执行管理', '人员与分工']),
        ('交付', ['活动复盘', '交付中心']),
    ]
    current = st.session_state.cf_page
    icons = ['space_dashboard', 'assignment', 'local_library', 'add_box', 'auto_awesome',
             'campaign', 'checklist', 'groups', 'analytics', 'folder_zip']
    page_order = ['工作台首页', '活动概览', '经验知识库', '新建活动', '智能策划',
                  '宣传运营', '执行管理', '人员与分工', '活动复盘', '交付中心']

    def choose(page):
        st.session_state.navigation = page
        st.session_state.cf_page = page

    with st.container(key='flow_navigation'):
        for label, pages in groups:
            st.markdown(f'<p class="cf-nav-section">{label}</p>', unsafe_allow_html=True)
            for page in pages:
                st.button(
                    page,
                    icon=f':material/{icons[page_order.index(page)]}:',
                    key=f'nav_page_{PAGES.index(page)}',
                    use_container_width=True,
                    type='primary' if page == current else 'tertiary',
                    on_click=choose,
                    args=(page,),
                )
    return current


def navigate(page):
    st.session_state.pending_page = page
    st.rerun()


def scroll_to_route(page, project):
    """Native Streamlit reruns preserve scroll; new destinations should open at the top."""
    if 'unsafe_allow_javascript' not in inspect.signature(st.html).parameters:
        return
    route = json.dumps(page + ':' + (str(project.id) if project else ''), ensure_ascii=True)
    st.html('''<script>(()=>{const route=__ROUTE__;if(window.__clubflowRoute===route)return;window.__clubflowRoute=route;
const top=()=>{const main=document.querySelector('[data-testid="stMain"]');if(main)main.scrollTo({top:0,behavior:'instant'});};
requestAnimationFrame(top);setTimeout(top,150);})();</script>'''.replace('__ROUTE__', route), unsafe_allow_javascript=True)


def brand(sidebar=False):
    if sidebar:
        st.markdown(
            f'<div class="cf-brand">{logo_image()}</div>'
            f'<p class="cf-sidebar-note">{SLOGAN}<br/><span class="cf-sidebar-zh">{CHINESE_NAME}</span></p>',
            unsafe_allow_html=True,
        )
    else:
        st.markdown(
            f'<div class="cf-topbar"><div class="cf-brand">{logo_image()}</div>'
            f'<span class="cf-topmeta">{CHINESE_NAME}</span></div>',
            unsafe_allow_html=True,
        )


def page_header(page, project):
    eyebrow, description = META[page]
    st.markdown(f'<p class="cf-eyebrow">{eyebrow}</p>', unsafe_allow_html=True)
    st.title(page)
    st.markdown(f'<p class="cf-module-description">{description}</p>', unsafe_allow_html=True)
    if project is not None and page not in ('新建活动', '经验知识库'):
        st.header(project.name)


def project_progress(project):
    from services.workspace_shell import render_freshness_chips
    render_freshness_chips(project, clickable=True)


def overview_next_step(project):
    states = module_states(project)
    page = next(
        ({'planning': '智能策划', 'publicity': '宣传运营', 'execution': '执行管理'}[key]
         for key, state in states.items() if state != '最新'),
        '活动复盘' if not review_current(project) else '交付中心',
    )
    st.markdown(
        '<div class="cf-note-card"><span class="cf-section-number">YOUR NEXT MOVE</span>'
        f'<strong>{escape(page)}</strong>'
        '<p>按当前已保存成果推荐下一步。你也可以从左侧进入任一模块。</p></div>',
        unsafe_allow_html=True,
    )
    if st.button('前往' + page, type='primary', use_container_width=True):
        navigate(page)


def flow_skeleton(*, live: bool = False) -> str:
    stage_class = 'cf-flow-stage is-live' if live else 'cf-flow-stage'
    return f'''<div class="{stage_class}" aria-label="准备到交付流程">
<div class="cf-flow-node" data-stage="prepare"><i></i><strong>准备</strong><span>需求 · 知识</span></div>
<div class="cf-flow-edge"></div>
<div class="cf-flow-node" data-stage="operate"><i></i><strong>运营</strong><span>策划 · 宣传 · 执行</span></div>
<div class="cf-flow-edge"></div>
<div class="cf-flow-node" data-stage="deliver"><i></i><strong>交付</strong><span>复盘 · 运营包</span></div>
</div>'''


MEDIA_SCRIPT = '''<script>
(()=>{const root=document.getElementById('__ROOT__');if(!root||root.dataset.bound)return;root.dataset.bound='1';const video=root.querySelector('video');const button=root.querySelector('button');const reduced=matchMedia('(prefers-reduced-motion: reduce)');let manual=false;
const update=()=>{if(!button)return;button.textContent=reduced.matches?'静态展示':manual?'播放背景视频':'暂停背景视频';button.setAttribute('aria-label',button.textContent);button.disabled=reduced.matches;};
const play=()=>{if(!video||!video.isConnected||manual||reduced.matches||document.visibilityState==='hidden'){if(video)video.pause();return;}video.muted=true;const attempt=video.play();if(attempt&&attempt.catch)attempt.catch(()=>{});};
if(button)button.addEventListener('click',()=>{manual=!manual;update();play();});const preference=()=>{update();play();};reduced.addEventListener('change',preference);update();play();
const retry=setInterval(()=>{if(!video||!video.isConnected){clearInterval(retry);reduced.removeEventListener('change',preference);document.removeEventListener('click',play);document.removeEventListener('touchstart',play);return;}if(document.visibilityState==='hidden'||reduced.matches||manual){video.pause();return;}if(video.paused)play();},1000);
document.addEventListener('click',play,{once:true});document.addEventListener('touchstart',play,{once:true,passive:true});})();
</script>'''


def media(kind):
    root_id = 'cf-' + kind + '-media'
    media_file = ROOT / 'static' / 'media' / f'{kind}.mp4'
    if not media_file.exists():
        st.markdown('<div class="cf-fallback-scene" aria-hidden="true"></div>', unsafe_allow_html=True)
        return
    if kind == 'hero':
        body = (
            f'<div class="cf-media-root" id="{root_id}"><div class="cf-fallback-scene" aria-hidden="true"></div>'
            f'<video autoplay muted loop playsinline preload="auto" aria-hidden="true">'
            f'<source src="app/static/media/hero.mp4" type="video/mp4"></video>'
            f'<div class="cf-hero-scrim"></div></div>'
        )
    else:
        body = (
            f'<div class="cf-about-media" id="{root_id}"><div class="cf-fallback-scene" aria-hidden="true"></div>'
            f'<video autoplay muted loop playsinline preload="metadata" aria-hidden="true">'
            f'<source src="app/static/media/about.mp4" type="video/mp4"></video>'
            f'<div class="cf-about-tint"></div></div>'
        )
    if 'unsafe_allow_javascript' in inspect.signature(st.html).parameters:
        st.html(body + MEDIA_SCRIPT.replace('__ROOT__', root_id), unsafe_allow_javascript=True)
    else:
        st.markdown('<div class="cf-fallback-scene" aria-hidden="true"></div>', unsafe_allow_html=True)


def render_home(project):
    live = bool(st.session_state.get('show_run_timeline') and project is not None)
    with st.container(key='home_hero'):
        media('hero')
        st.markdown(
            f'''<section class="cf-hero-copy" id="clubflow-hero" aria-label="ClubFlow 介绍">
<div class="cf-hero-brand">{logo_image()}</div>
<p class="cf-hero-zh">{escape(CHINESE_NAME)}</p>
<p class="cf-eyebrow">CAMPUS ACTIVITY WORKSPACE</p>
<h1 class="cf-hero-title"><span class="cf-hero-line">一场活动的</span><span class="cf-hero-line">运营<span class="accent">案头</span></span></h1>
<p class="cf-hero-tagline">准备 → 运营 → 交付。Agent 生成，工具校验。</p>
<p class="cf-hero-description">把策划、宣传、执行与复盘放在同一条工作流上；你确认事实与分工，Agent 产出可审核、可保存、可交付的成果。</p>
</section>''',
            unsafe_allow_html=True,
        )
        st.markdown(flow_skeleton(live=live), unsafe_allow_html=True)
        if project is not None:
            facts = [
                project.name,
                project.event_date.isoformat(),
                project.location,
                f'{project.expected_attendees} 人',
                f'预算 ¥{project.budget_limit:,.2f}',
            ]
            st.markdown(
                '<div class="cf-hero-facts">' + ''.join(f'<span>{escape(str(x))}</span>' for x in facts) + '</div>',
                unsafe_allow_html=True,
            )
        left, right = st.columns(2)
        with left:
            if project is not None:
                if st.button('继续当前活动', type='primary', key='home_continue', use_container_width=True):
                    navigate('活动概览')
            else:
                if st.button('新建活动', type='primary', key='home_start', use_container_width=True):
                    navigate('新建活动')
        with right:
            if project is not None:
                if st.button('查看流程与运行日志', key='home_run_flow', use_container_width=True):
                    st.session_state.show_run_timeline = True
                    navigate('活动概览')
            else:
                if st.button('填入比赛示例需求', key='home_example', use_container_width=True):
                    st.session_state.use_example = True
                    navigate('新建活动')

    if project is not None:
        from tools.operations import task_progress
        progress = task_progress(project)
        with st.container(key='home_progress'):
            st.markdown('<p class="cf-eyebrow">CURRENT PROJECT</p>', unsafe_allow_html=True)
            st.subheader(project.name)
            if project.tasks and module_states(project)['execution'] != '最新':
                st.warning('以下任务来自尚待同步的执行安排；请同步后用于本次活动执行。')
            st.progress(progress['fraction'], text=f"已确认完成 {progress['completed']} / {progress['total']} 项任务")
            st.caption(
                f"待审核 {progress['pending_review']} 项 · 未设置 DDL {progress['unknown_ddl']} 项；"
                '取消任务不计入分母，历史未确认完成不计入分子。'
            )
            if progress['deadlines']:
                with st.expander('最紧迫 DDL · 北京时间', expanded=False):
                    st.dataframe(
                        [{k: v for k, v in row.items() if k != '任务ID'} for row in progress['deadlines'][:8]],
                        hide_index=True,
                        use_container_width=True,
                    )
                    if any(row['提醒'] == '逾期' for row in progress['deadlines']):
                        st.warning('存在逾期且尚未确认完成的任务，请优先处理。')

    with st.container(key='home_about'):
        left, right = st.columns([1.1, 1], gap='large')
        with left:
            st.markdown(
                '''<section id="clubflow-about" aria-label="工作流程介绍">
<p class="cf-eyebrow">A WORKSPACE THAT WORKS WITH YOU</p>
<h2 class="cf-about-title">FROM IDEA<span class="cf-about-accent">TO IMPACT.</span></h2>
<p class="cf-about-description">ClubFlow 把校园活动的每个环节连接起来：从有来源的历史经验，到可校验的策划预算，再到可跟进的执行任务和真实反馈。你负责判断与决策，Agent 协助生成可审核、可保存、可交付的成果。</p>
</section>''',
                unsafe_allow_html=True,
            )
            for number, title, body in [
                ('01', '准备与理解', '记录活动需求，查阅历史经验，确认时间和资源。'),
                ('02', '策划与运营', '生成方案和宣传内容，检查预算，安排执行任务。'),
                ('03', '复盘与交付', '填写真实反馈，把最新成果整理为活动运营包。'),
            ]:
                st.markdown(
                    f'<div class="cf-path-item"><span>{number}</span><div><strong>{title}</strong><p>{body}</p></div></div>',
                    unsafe_allow_html=True,
                )
            if st.button('查看经验知识库', type='primary', key='home_knowledge'):
                navigate('经验知识库')
        with right:
            media('about')
