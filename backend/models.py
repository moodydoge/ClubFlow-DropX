"""Validated project contracts. Money uses Decimal, never binary float."""
from datetime import date, datetime, time, timezone
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_validator

Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2, allow_inf_nan=False)]
Text = Annotated[str, Field(min_length=1, max_length=10000)]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, validate_assignment=True)


class KnowledgeChunk(Record):
    id: UUID = Field(default_factory=uuid4)
    document_id: UUID
    text: str = Field(min_length=1, max_length=700)
    page_number: int = Field(gt=0)
    category: str = "其他经验"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    source_file: str = Field(min_length=1, max_length=160)
    warnings: list[str] = Field(default_factory=list)
    privacy_blocked: bool = False
    approved_for_model: bool = False


class KnowledgeDocument(Record):
    id: UUID = Field(default_factory=uuid4)
    source_file: str = Field(min_length=1, max_length=160)
    sha256: str = Field(min_length=64, max_length=64)
    page_count: int = Field(gt=0)
    chunk_count: int = Field(ge=0)
    years: list[int] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class KnowledgePreview(Record):
    document: KnowledgeDocument
    chunks: list[KnowledgeChunk]


class KnowledgeCitation(Record):
    chunk_id: UUID
    document_id: UUID
    source_file: str
    page_number: int
    excerpt: str
    evidence_type: Literal["历史文档原文（本地脱敏）"] = "历史文档原文（本地脱敏）"
    warnings: list[str] = Field(default_factory=list)


class KnowledgeInsight(Record):
    id: UUID
    document_id: UUID
    chunk_id: UUID
    source_file: str
    page_number: int = Field(gt=0)
    category: str
    text: str = Field(min_length=1, max_length=360)
    method: Literal['本地自动摘录'] = '本地自动摘录'


class Plan(Record):
    objectives: list[Text] = Field(default_factory=list)
    summary: Text
    agenda: list[Text] = Field(default_factory=list)
    risks: list[Text] = Field(default_factory=list)


class BudgetItem(Record):
    name: Text
    quantity: int = Field(gt=0, strict=True)
    unit_price: Money
    notes: str = ""


class AgendaStep(Record):
    title: Text
    duration_minutes: int = Field(gt=0, le=10080, strict=True)
    details: Text


class PlanningOutput(Record):
    positioning: Text
    objectives: list[Text] = Field(min_length=1)
    audience_analysis: Text
    highlights: list[Text] = Field(min_length=1)
    agenda: list[AgendaStep] = Field(min_length=1)
    resources: list[Text] = Field(min_length=1)
    risks: list[Text] = Field(min_length=1)
    budget_items: list[BudgetItem] = Field(min_length=1)
    preparation: list[Text] = Field(min_length=1)
    knowledge_used_ids: list[UUID] = Field(default_factory=list, max_length=4)


class TokenUsage(Record):
    attempt: int
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    total_tokens: int | None = None


class BudgetValidation(Record):
    valid: bool
    total: Decimal | None = None
    limit: Decimal | None = None
    overspend: Decimal | None = None
    issues: list[str] = Field(default_factory=list)


class PlanningResult(Record):
    output: PlanningOutput
    budget: BudgetValidation
    compliant: bool
    issues: list[str] = Field(default_factory=list)
    revisions: int = 0
    source_fingerprint: str
    usage: list[TokenUsage] = Field(default_factory=list)
    knowledge_sources: list[KnowledgeCitation] = Field(default_factory=list, max_length=4)


class PublicitySchedule(Record):
    day_offset: int = Field(ge=-365, le=0, strict=True)
    channel: Text
    action: Text


class PublicityOutput(Record):
    wechat_article: Text
    title: Text
    short_intro: Text
    group_notice: Text
    poster_copy: Text
    schedule: list[PublicitySchedule] = Field(min_length=1, max_length=20)


class Publicity(Record):
    announcement: str = ""  # 活动推文
    recruitment: str = ""  # 群聊通知
    social_copy: str = ""
    poster_prompt: str = Field(default="", max_length=20000)  # AI 海报提示词
    summary_article: str = Field(default="", max_length=20000)  # 活动总结推文
    content: PublicityOutput | None = None
    source_fingerprint: str = ""
    generated_at: datetime | None = None
    usage: list[TokenUsage] = Field(default_factory=list)


ExpenseStatus = Literal["已整理", "待确认", "有出入"]


class ExpenseItem(Record):
    """Reimbursement checklist row for the review board."""

    id: UUID = Field(default_factory=uuid4)
    name_qty: str = Field(min_length=1, max_length=500)
    amount: Money
    owner: str = Field(default="（待补充）", max_length=200)
    notes: str = Field(default="", max_length=2000)
    status: ExpenseStatus = "待确认"
    source: Literal["manual", "plan"] = "manual"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


Phase = Literal["活动前", "活动当天", "活动后"]
Category = Literal["场地", "物料", "招募", "安全", "签到", "流程执行", "清场", "反馈", "其他"]


class ExecutionTaskSpec(Record):
    title: Text
    description: Text
    phase: Phase
    category: Category
    day_offset: int = Field(ge=-365, le=30, strict=True)
    deadline_time: time | None = None
    priority: Literal["高", "中", "低"]
    team_role: str = Field(default='待分配', min_length=1, max_length=80)

    @field_validator("deadline_time")
    @classmethod
    def local_minutes(cls, value):
        if value and (value.tzinfo is not None or value.second or value.microsecond):
            raise ValueError("截止时刻须为本地 HH:MM，不含秒和时区。")
        return value


class ExecutionStep(Record):
    agenda_index: int = Field(ge=0, strict=True)
    title: Text
    description: Text
    start_offset_minutes: int = Field(ge=0, le=10080, strict=True)
    duration_minutes: int = Field(gt=0, le=10080, strict=True)


class ExecutionOutput(Record):
    tasks: list[ExecutionTaskSpec] = Field(min_length=1, max_length=100)
    timeline: list[ExecutionStep] = Field(min_length=1, max_length=100)
    knowledge_used_ids: list[UUID] = Field(default_factory=list, max_length=4)


class ExecutionResult(Record):
    source_fingerprint: str
    timeline: list[ExecutionStep]
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    usage: list[TokenUsage] = Field(default_factory=list)
    knowledge_sources: list[KnowledgeCitation] = Field(default_factory=list, max_length=4)
    knowledge_used_ids: list[UUID] = Field(default_factory=list, max_length=4)


ScheduleStatus = Literal["未计划", "已规划", "待确认", "已完成"]


class ScheduleEvent(Record):
    """Calendar item for the DropX-style execution board."""

    id: UUID = Field(default_factory=uuid4)
    title: str = Field(min_length=1, max_length=200)
    date: date
    time: str = Field(default="09:00", max_length=8)
    status: ScheduleStatus = "未计划"
    notes: str = Field(default="", max_length=2000)
    source: Literal["manual", "plan"] = "manual"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @field_validator("status", mode="before")
    @classmethod
    def migrate_legacy_status(cls, value: object) -> object:
        # Older boards used「进行中」for the blue planned state.
        if value == "进行中":
            return "已规划"
        return value


class FlowStep(Record):
    """Event-day timeline step from「五、活动流程」."""

    id: UUID = Field(default_factory=uuid4)
    time: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(default="", max_length=4000)
    owner: str = Field(default="", max_length=200)
    source: Literal["manual", "plan"] = "manual"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Task(Record):
    id: UUID = Field(default_factory=uuid4)
    title: Text
    description: str = ""
    phase: Phase = "活动前"
    category: Category = "其他"
    priority: Literal["高", "中", "低"] = "中"
    deadline_at: datetime | None = None
    due_date: date | None = None
    owner_role: str = "待分配"
    status: Literal["待开始", "进行中", "待审核", "已完成", "已取消"] = "待开始"
    duration_minutes: int | None = Field(default=None, gt=0)
    project_id: UUID | None = None
    team_role: str = Field(default='待分配', min_length=1, max_length=80)
    owner_person_id: UUID | None = None
    participant_person_ids: list[UUID] = Field(default_factory=list, max_length=100)
    depends_on: list[UUID] = Field(default_factory=list, max_length=100)
    deliverable: str = Field(default='', max_length=2000)
    actual_completed_at: datetime | None = None
    completion_confirmed: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @model_validator(mode='before')
    @classmethod
    def legacy_role(cls, data):
        if isinstance(data, dict) and 'team_role' not in data:
            data = {**data, 'team_role': data.get('owner_role') or '待分配'}
        return data


DemoRole = Literal['总策划', '活动组负责人', '宣传组负责人', '志管组负责人', '后勤组负责人', '晚会组负责人', '志愿者']


class Person(Record):
    id: UUID = Field(default_factory=uuid4)
    display_name: str = Field(min_length=1, max_length=80)
    role: str = Field(min_length=1, max_length=80)
    team: str = Field(min_length=1, max_length=80)
    active: bool = True
    is_demo: bool = False


class ProjectMember(Record):
    project_id: UUID
    person_id: UUID
    project_role: str = Field(min_length=1, max_length=80)
    joined_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class DemoIdentity(Record):
    """UI demonstration context, never an authentication or security boundary."""
    role: DemoRole = '总策划'
    project_id: UUID | None = None
    person_id: UUID | None = None


class CompletionApplication(Record):
    id: UUID = Field(default_factory=uuid4)
    task_id: UUID
    person_id: UUID
    evidence: str = Field(min_length=1, max_length=2000)
    task_revision: datetime
    status: Literal['待审核', '通过', '驳回'] = '待审核'
    submitted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    reviewed_at: datetime | None = None
    review_note: str = Field(default='', max_length=2000)
    reviewer: str = ''
    is_demo: bool = False


class WorkTimeRecord(Record):
    id: UUID = Field(default_factory=uuid4)
    person_id: UUID
    task_id: UUID
    started_at: datetime
    ended_at: datetime
    break_minutes: int = Field(default=0, ge=0, strict=True)
    description: str = Field(min_length=1, max_length=2000)
    is_demo: bool = False
    status: Literal['待审核', '通过', '驳回'] = '待审核'
    submitted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    reviewed_at: datetime | None = None
    review_note: str = Field(default='', max_length=2000)
    reviewer: str = ''

    @model_validator(mode='after')
    def valid_interval(self):
        if any(d.tzinfo is None or d.utcoffset() is None for d in (self.started_at,self.ended_at)):
            raise ValueError('工时起止必须包含时区。')
        seconds = (self.ended_at-self.started_at).total_seconds()
        if seconds <= 0 or seconds > 24*3600 or seconds % 60 or self.break_minutes*60 >= seconds:
            raise ValueError('单条工时须为正数整分钟、最长24小时，休息时间须小于总时长。')
        return self


class Feedback(Record):
    actual_attendees: int | None = Field(default=None, ge=0, strict=True)
    responses: int = Field(default=0, ge=0)
    average_rating: float | None = Field(default=None, ge=1, le=5, allow_inf_nan=False)
    anonymous_summary: str = ""
    actual_spend: Money | None = None
    completion: str = Field(default="", max_length=10000)
    problems: str = Field(default="", max_length=10000)
    suggestions: str = Field(default="", max_length=10000)
    is_test_data: bool = False


class ReviewAnalysis(Record):
    outcomes: Text
    objectives: Text
    positive_feedback: Text
    problems: Text
    recommendations: Text


class Retrospective(Record):
    summary: str = Field(default="", max_length=20000)
    achievements: list[Text] = Field(default_factory=list)
    improvements: list[Text] = Field(default_factory=list)
    analysis: ReviewAnalysis | None = None
    report_markdown: str = Field(default="", max_length=60000)
    source_fingerprint: str = ""
    usage: list[TokenUsage] = Field(default_factory=list)


class AgentRun(Record):
    module: str
    seconds: float = Field(ge=0)
    api_requests: int = Field(default=0, ge=0)
    succeeded: bool
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class WorkflowLog(Record):
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    module: str
    state: Literal["进行中", "已完成", "失败", "跳过"]
    detail: str


class EventProject(Record):
    id: UUID = Field(default_factory=uuid4)
    name: str = Field(min_length=1, max_length=120)
    activity_type: str = Field(min_length=1, max_length=80)
    description: Text
    agenda_text: str = Field(default="", max_length=10000)
    details_text: str = Field(default="", max_length=10000)
    target_audience: str = Field(min_length=1, max_length=500)
    event_date: date
    start_time: time | None = None
    organizer: str = Field(default="", max_length=500)
    guests: str = Field(default="", max_length=500)
    registration_url: HttpUrl | None = None
    duration_minutes: int = Field(gt=0, le=10080)
    expected_attendees: int = Field(gt=0, le=100000)
    budget_limit: Money
    location: str = Field(min_length=1, max_length=500)
    requirements: str = Field(default="", max_length=10000)
    plan: Plan | None = None
    planning_result: PlanningResult | None = None
    plan_markdown: str | None = Field(default=None, max_length=60000)
    schedule_events: list[ScheduleEvent] = Field(default_factory=list, max_length=500)
    flow_steps: list[FlowStep] = Field(default_factory=list, max_length=200)
    budget_items: list[BudgetItem] = Field(default_factory=list)
    expense_items: list[ExpenseItem] = Field(default_factory=list, max_length=500)
    publicity: Publicity | None = None
    tasks: list[Task] = Field(default_factory=list)
    people: list[Person] = Field(default_factory=list, max_length=500)
    members: list[ProjectMember] = Field(default_factory=list, max_length=500)
    task_history: list[Task] = Field(default_factory=list)
    completion_applications: list[CompletionApplication] = Field(default_factory=list, max_length=5000)
    work_time_records: list[WorkTimeRecord] = Field(default_factory=list, max_length=5000)
    collaboration_schema_version: Literal[1] = 1
    execution_result: ExecutionResult | None = None
    workflow_logs: list[WorkflowLog] = Field(default_factory=list)
    feedback: Feedback | None = None
    retrospective: Retrospective | None = None
    agent_runs: list[AgentRun] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @model_validator(mode='before')
    @classmethod
    def legacy_task_metadata(cls, data):
        if isinstance(data, dict):
            data = dict(data)
            tasks = []
            for item in data.get('tasks', []):
                if isinstance(item, Task):
                    tasks.append(item)
                    continue
                item = dict(item)
                if not item.get('project_id') and data.get('id'):
                    item['project_id'] = data['id']
                for key in ('created_at', 'updated_at'):
                    if key not in item and data.get(key):
                        item[key] = data[key]
                tasks.append(item)
            data['tasks'] = tasks
        return data

    @model_validator(mode='after')
    def project_membership(self):
        people = {p.id for p in self.people}
        if len(people) != len(self.people) or len({m.person_id for m in self.members}) != len(self.members):
            raise ValueError('项目成员标识重复。')
        if any(m.project_id != self.id or m.person_id not in people for m in self.members):
            raise ValueError('成员关系必须属于当前活动及当前人员。')
        member_ids = {m.person_id for m in self.members}
        if people != member_ids:
            raise ValueError('人员必须具有当前项目成员关系。')
        for records in (self.completion_applications, self.work_time_records):
            if len({r.id for r in records}) != len(records) or any(r.person_id not in people for r in records):
                raise ValueError('审核记录标识重复或人员不属于当前活动。')
        if len({t.id for t in self.tasks}) != len(self.tasks):
            raise ValueError('活动任务标识重复。')
        for task in self.tasks:
            if task.project_id is not None and task.project_id != self.id:
                raise ValueError('任务不能属于其他活动。')
            assigned = set(task.participant_person_ids)
            if task.owner_person_id:
                assigned.add(task.owner_person_id)
            if not assigned <= member_ids:
                raise ValueError('任务负责人和协作人员必须是当前活动成员。')
        return self

    @field_validator("start_time")
    @classmethod
    def local_minutes(cls, value):
        if value and (value.tzinfo is not None or value.second or value.microsecond):
            raise ValueError("开始时刻须为本地 HH:MM，不含秒和时区。")
        return value
