const API_BASE = process.env.NEXT_PUBLIC_CLUBFLOW_API_URL ?? "http://127.0.0.1:8000";

export type ProjectSummary = { id: string; name: string };

export type FreshnessState = "最新" | "待同步" | "进行中" | "失败";

export type ClubFlowProject = {
  id: string;
  name: string;
  activity_type: string;
  description: string;
  agenda_text?: string;
  details_text?: string;
  target_audience: string;
  event_date: string;
  start_time?: string | null;
  location: string;
  expected_attendees: number;
  budget_limit: string;
  duration_minutes: number;
  requirements?: string;
  organizer?: string;
  guests?: string;
  registration_url?: string | null;
  feedback?: {
    actual_attendees?: number | null;
    responses?: number;
    average_rating?: number | null;
    anonymous_summary?: string;
    actual_spend?: string | null;
    completion?: string;
    problems?: string;
    suggestions?: string;
    is_test_data?: boolean;
  } | null;
  plan_markdown?: string | null;
  schedule_events?: Array<{
    id: string;
    title: string;
    date: string;
    time: string;
    status: "未计划" | "已规划" | "待确认" | "已完成";
    notes?: string;
    source?: "manual" | "plan";
  }>;
  flow_steps?: Array<{
    id: string;
    time: string;
    title: string;
    content: string;
    owner?: string;
    source?: "manual" | "plan";
  }>;
  publicity?: {
    announcement?: string;
    recruitment?: string;
    social_copy?: string;
    poster_prompt?: string;
    summary_article?: string;
  } | null;
  expense_items?: Array<{
    id: string;
    name_qty: string;
    amount: string;
    owner?: string;
    notes?: string;
    status: "已整理" | "待确认" | "有出入";
    source?: "manual" | "plan";
  }>;
  retrospective?: {
    summary?: string;
    analysis?: Record<string, string> | null;
    report_markdown?: string;
  } | null;
  freshness?: Record<string, { label: string; state: FreshnessState | string }>;
  updated_at?: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = body.detail ?? JSON.stringify(body);
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  if (response.status === 204) return undefined as T;
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return response.json();
  return response as unknown as T;
}

export const api = {
  base: API_BASE,
  health: () => request<{ ok: boolean; api_configured: boolean; model: string | null }>("/api/health"),
  meta: () => request<{ wordmark: string; chinese_name: string }>("/api/meta"),
  listProjects: () => request<ProjectSummary[]>("/api/projects"),
  getProject: (id: string) => request<ClubFlowProject>(`/api/projects/${id}`),
  createProject: (body: Record<string, unknown>) =>
    request<ClubFlowProject>("/api/projects", { method: "POST", body: JSON.stringify(body) }),
  updateProject: (id: string, body: Record<string, unknown>) =>
    request<ClubFlowProject>(`/api/projects/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  generatePlan: (id: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/plan/generate`, {
      method: "POST",
      body: "{}",
    }),
  revisePlan: (id: string, body: { section: string; instruction: string }) =>
    request<ClubFlowProject>(`/api/projects/${id}/plan/revise`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  generatePublicity: (
    id: string,
    channel: "group_notice" | "poster_prompt" | "article" | "summary_article",
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/publicity/generate`, {
      method: "POST",
      body: JSON.stringify({ channel }),
    }),
  savePublicityCopy: (
    id: string,
    body: {
      channel: "group_notice" | "poster_prompt" | "article" | "summary_article";
      text: string;
    },
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/publicity/copy`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  importExpenses: (id: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/expenses/import`, {
      method: "POST",
      body: "{}",
    }),
  createExpense: (
    id: string,
    body: {
      name_qty: string;
      amount: string;
      owner?: string;
      notes?: string;
      status: "已整理" | "待确认" | "有出入";
    },
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/expenses`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateExpense: (
    id: string,
    itemId: string,
    body: {
      name_qty: string;
      amount: string;
      owner?: string;
      notes?: string;
      status: "已整理" | "待确认" | "有出入";
    },
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/expenses/${itemId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteExpense: (id: string, itemId: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/expenses/${itemId}`, {
      method: "DELETE",
    }),
  deploySchedule: (id: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/schedule/deploy`, {
      method: "POST",
      body: "{}",
    }),
  createScheduleEvent: (
    id: string,
    body: {
      title: string;
      date: string;
      time: string;
      status: "未计划" | "已规划" | "待确认" | "已完成";
      notes?: string;
    },
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/schedule/events`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateScheduleEvent: (
    id: string,
    eventId: string,
    body: {
      title: string;
      date: string;
      time: string;
      status: "未计划" | "已规划" | "待确认" | "已完成";
      notes?: string;
    },
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/schedule/events/${eventId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteScheduleEvent: (id: string, eventId: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/schedule/events/${eventId}`, {
      method: "DELETE",
    }),
  deployFlow: (id: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/flow/deploy`, {
      method: "POST",
      body: "{}",
    }),
  createFlowStep: (
    id: string,
    body: { time: string; title: string; content: string; owner?: string },
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/flow/steps`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateFlowStep: (
    id: string,
    stepId: string,
    body: { time: string; title: string; content: string; owner?: string },
  ) =>
    request<ClubFlowProject>(`/api/projects/${id}/flow/steps/${stepId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteFlowStep: (id: string, stepId: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/flow/steps/${stepId}`, {
      method: "DELETE",
    }),
  saveFeedback: (id: string, body: Record<string, unknown>) =>
    request<ClubFlowProject>(`/api/projects/${id}/feedback`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  runReview: (id: string) =>
    request<ClubFlowProject>(`/api/projects/${id}/review/run`, { method: "POST", body: "{}" }),
};
