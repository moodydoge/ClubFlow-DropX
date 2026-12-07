"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ExecutionDayFlow,
  type FlowStep,
} from "@/components/workspace/execution-day-flow";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type ExecTab = "prep" | "day";

function emptyFlowForm() {
  return { time: "", title: "", content: "", owner: "" };
}

type EventStatus = "未计划" | "已规划" | "待确认" | "已完成";

type ScheduleEvent = {
  id: string;
  title: string;
  date: string;
  time: string;
  status: EventStatus;
  notes?: string;
  source?: "manual" | "plan";
};

const STATUS_META: Record<
  EventStatus,
  { color: "destructive" | "info" | "warning" | "success"; label: string }
> = {
  未计划: { color: "destructive", label: "红色·未计划" },
  已规划: { color: "info", label: "蓝色·已规划" },
  待确认: { color: "warning", label: "黄色·待确认" },
  已完成: { color: "success", label: "绿色·已完成" },
};

const colorStyles = {
  info: { dot: "bg-info", chip: "border-info/60 bg-info/10 text-info" },
  success: { dot: "bg-success", chip: "border-success/60 bg-success/10 text-success" },
  warning: { dot: "bg-warning", chip: "border-warning/60 bg-warning/10 text-warning" },
  destructive: {
    dot: "bg-destructive",
    chip: "border-destructive/60 bg-destructive/10 text-destructive",
  },
} as const;

const weekDays = ["日", "一", "二", "三", "四", "五", "六"];

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function emptyForm(date = ""): {
  title: string;
  date: string;
  time: string;
  status: EventStatus;
  notes: string;
} {
  return { title: "", date, time: "09:00", status: "未计划", notes: "" };
}

export default function ExecutionPage() {
  const { project, loading, setProject, refresh } = useProjectStore();
  const [tab, setTab] = useState<ExecTab>("prep");
  const [viewDate, setViewDate] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [deploying, setDeploying] = useState(false);
  const [deployingFlow, setDeployingFlow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [flowModalOpen, setFlowModalOpen] = useState(false);
  const [editingFlowId, setEditingFlowId] = useState<string | null>(null);
  const [flowForm, setFlowForm] = useState(emptyFlowForm());
  const [savingFlow, setSavingFlow] = useState(false);

  const events = (project?.schedule_events ?? []).map((event) => ({
    ...event,
    status: (event.status === ("进行中" as EventStatus) ? "已规划" : event.status) as EventStatus,
  }));
  const flowSteps = (project?.flow_steps ?? []) as FlowStep[];

  useEffect(() => {
    const now = new Date();
    setViewDate(now);
    setSelectedDate(toIsoDate(now.getFullYear(), now.getMonth(), now.getDate()));
  }, []);

  useEffect(() => {
    if (!viewDate || selectedDate) return;
    setSelectedDate(
      toIsoDate(viewDate.getFullYear(), viewDate.getMonth(), viewDate.getDate()),
    );
  }, [viewDate, selectedDate]);

  const year = viewDate?.getFullYear() ?? 0;
  const month = viewDate?.getMonth() ?? 0;
  const firstDay = viewDate ? new Date(year, month, 1).getDay() : 0;
  const daysInMonth = viewDate ? new Date(year, month + 1, 0).getDate() : 0;
  const today = new Date();
  const isCurrentMonth =
    !!viewDate && today.getFullYear() === year && today.getMonth() === month;

  const monthLabel = viewDate
    ? viewDate.toLocaleString("zh-CN", { year: "numeric", month: "long" })
    : "";

  const eventsByDate = useMemo(() => {
    const map: Record<string, ScheduleEvent[]> = {};
    for (const event of events) {
      (map[event.date] ??= []).push(event);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => a.time.localeCompare(b.time));
    }
    return map;
  }, [events]);

  const selectedEvents = selectedDate ? (eventsByDate[selectedDate] ?? []) : [];
  const monthEvents = events.filter((event) => {
    const [y, m] = event.date.split("-").map(Number);
    return y === year && m === month + 1;
  });

  const statusCounts = useMemo(() => {
    const counts: Record<EventStatus, number> = {
      未计划: 0,
      已规划: 0,
      待确认: 0,
      已完成: 0,
    };
    for (const event of monthEvents) counts[event.status] += 1;
    return counts;
  }, [monthEvents]);

  function moveMonth(offset: number) {
    if (!viewDate) return;
    setViewDate(new Date(year, month + offset, 1));
  }

  function goToday() {
    const now = new Date();
    setViewDate(now);
    setSelectedDate(toIsoDate(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  function openCreateModal(date?: string) {
    setEditingId(null);
    setForm(
      emptyForm(
        date ||
          selectedDate ||
          (viewDate
            ? toIsoDate(viewDate.getFullYear(), viewDate.getMonth(), viewDate.getDate())
            : ""),
      ),
    );
    setModalOpen(true);
  }

  function openEditModal(event: ScheduleEvent) {
    setEditingId(event.id);
    setForm({
      title: event.title,
      date: event.date,
      time: event.time,
      status: event.status,
      notes: event.notes ?? "",
    });
    setModalOpen(true);
  }

  async function handleDeploy() {
    if (!project?.id) {
      toast.error("请先选择或新建一个活动。");
      return;
    }
    if (!project.plan_markdown?.trim()) {
      toast.error("请先在「智能策划」生成策划案。");
      return;
    }
    setDeploying(true);
    try {
      const updated = await api.deploySchedule(project.id);
      setProject(updated);
      const first = updated.schedule_events?.[0]?.date;
      if (first) {
        const [y, m] = first.split("-").map(Number);
        setViewDate(new Date(y, m - 1, 1));
        setSelectedDate(first);
      }
      toast.success(`已部署 ${updated.schedule_events?.length ?? 0} 项日程`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "部署失败");
      await refresh();
    } finally {
      setDeploying(false);
    }
  }

  async function handleDeployFlow() {
    if (!project?.id) {
      toast.error("请先选择或新建一个活动。");
      return;
    }
    if (!project.plan_markdown?.trim()) {
      toast.error("请先在「智能策划」生成策划案。");
      return;
    }
    setDeployingFlow(true);
    try {
      const updated = await api.deployFlow(project.id);
      setProject(updated);
      toast.success(`已部署 ${updated.flow_steps?.length ?? 0} 项流程`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "部署失败");
      await refresh();
    } finally {
      setDeployingFlow(false);
    }
  }

  function openCreateFlowModal() {
    setEditingFlowId(null);
    setFlowForm(emptyFlowForm());
    setFlowModalOpen(true);
  }

  function openEditFlowModal(step: FlowStep) {
    setEditingFlowId(step.id);
    setFlowForm({
      time: step.time,
      title: step.title,
      content: step.content,
      owner: step.owner ?? "",
    });
    setFlowModalOpen(true);
  }

  async function handleFlowSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!project?.id) return;
    if (!flowForm.time.trim() || !flowForm.title.trim()) {
      toast.error("请填写时间与环节名称。");
      return;
    }
    setSavingFlow(true);
    try {
      const payload = {
        time: flowForm.time.trim(),
        title: flowForm.title.trim(),
        content: flowForm.content.trim(),
        owner: flowForm.owner.trim(),
      };
      const updated = editingFlowId
        ? await api.updateFlowStep(project.id, editingFlowId, payload)
        : await api.createFlowStep(project.id, payload);
      setProject(updated);
      setFlowModalOpen(false);
      toast.success(editingFlowId ? "流程已更新" : "流程已添加");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSavingFlow(false);
    }
  }

  async function handleFlowDelete() {
    if (!project?.id || !editingFlowId) return;
    setSavingFlow(true);
    try {
      const updated = await api.deleteFlowStep(project.id, editingFlowId);
      setProject(updated);
      setFlowModalOpen(false);
      toast.success("流程已删除");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setSavingFlow(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!project?.id) return;
    if (!form.title.trim() || !form.date) {
      toast.error("请填写标题和日期。");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        date: form.date,
        time: form.time || "09:00",
        status: form.status,
        notes: form.notes.trim(),
      };
      const updated = editingId
        ? await api.updateScheduleEvent(project.id, editingId, payload)
        : await api.createScheduleEvent(project.id, payload);
      setProject(updated);
      setSelectedDate(form.date);
      const [y, m] = form.date.split("-").map(Number);
      setViewDate(new Date(y, m - 1, 1));
      setModalOpen(false);
      toast.success(editingId ? "日程已更新" : "日程已添加");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!project?.id || !editingId) return;
    setSaving(true);
    try {
      const updated = await api.deleteScheduleEvent(project.id, editingId);
      setProject(updated);
      setModalOpen(false);
      toast.success("日程已删除");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setSaving(false);
    }
  }

  const hasEvents = events.length > 0;
  const hasFlow = flowSteps.length > 0;
  const selectedLabel = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString("zh-CN", {
        year: "numeric",
        month: "long",
        day: "numeric",
        weekday: "short",
      })
    : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="执行管理"
        description="准备工作对应策划案「四、活动组织与筹办」；活动当天对应「五、活动流程」。"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FreshnessChips />
            {project && tab === "prep" && hasEvents && (
              <>
                <Button variant="outline" size="sm" onClick={handleDeploy} disabled={deploying}>
                  {deploying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  重新部署
                </Button>
                <Button size="sm" onClick={() => openCreateModal()}>
                  <Plus className="h-4 w-4" />
                  新日程
                </Button>
              </>
            )}
            {project && tab === "day" && hasFlow && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDeployFlow}
                  disabled={deployingFlow}
                >
                  {deployingFlow ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  重新部署
                </Button>
                <Button size="sm" onClick={openCreateFlowModal}>
                  <Plus className="h-4 w-4" />
                  新流程
                </Button>
              </>
            )}
          </div>
        }
      />

      {!loading && !project && (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            请先在顶部选择活动，或前往「新建活动」。
          </CardContent>
        </Card>
      )}

      {project && (
        <div className="flex flex-wrap gap-1 rounded-xl bg-muted/50 p-1">
          <button
            type="button"
            onClick={() => setTab("prep")}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-medium transition-colors",
              tab === "prep"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            准备工作
          </button>
          <button
            type="button"
            onClick={() => setTab("day")}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-medium transition-colors",
              tab === "day"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            活动当天
          </button>
        </div>
      )}

      {project && tab === "prep" && !hasEvents && !deploying && (
        <Card>
          <CardContent className="py-6">
            <EmptyState
              icon={<CalendarDays className="h-8 w-8" />}
              title="尚未部署准备工作日程"
              description="点击下方按钮，将智能策划「四、活动组织与筹办」中的事项自动落到日历；也可先手动新建日程。"
              action={{ label: "一键部署策划案日程", onClick: handleDeploy }}
            />
            <div className="mt-4 flex justify-center">
              <Button variant="outline" size="sm" onClick={() => openCreateModal()}>
                <Plus className="h-4 w-4" />
                新日程
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {project && tab === "prep" && deploying && !hasEvents && (
        <Card>
          <CardContent className="flex items-center gap-3 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            正在从策划案解析并部署日程…
          </CardContent>
        </Card>
      )}

      {project && tab === "day" && (
        <ExecutionDayFlow
          steps={flowSteps}
          eventDate={project.event_date}
          onDeploy={handleDeployFlow}
          onCreate={openCreateFlowModal}
          onEdit={openEditFlowModal}
          deploying={deployingFlow}
        />
      )}

      {project && tab === "prep" && hasEvents && viewDate && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-card lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                  <CalendarDays className="h-4 w-4 text-primary" />
                </div>
                <h2 className="text-base font-semibold">{monthLabel}</h2>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={goToday}>
                  今天
                </Button>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="上一月"
                    onClick={() => moveMonth(-1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="下一月"
                    onClick={() => moveMonth(1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="p-2 sm:p-3">
              <div className="grid grid-cols-7 gap-1">
                {weekDays.map((day) => (
                  <div
                    key={day}
                    className="py-1 text-center text-2xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {day}
                  </div>
                ))}
                {Array.from({ length: firstDay }).map((_, index) => (
                  <div key={`empty-${index}`} className="min-h-[84px] rounded-lg" />
                ))}
                {Array.from({ length: daysInMonth }, (_, index) => index + 1).map((day) => {
                  const iso = toIsoDate(year, month, day);
                  const isToday = isCurrentMonth && today.getDate() === day;
                  const isSelected = selectedDate === iso;
                  const dayEvents = eventsByDate[iso] ?? [];
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDate(iso)}
                      className={cn(
                        "group flex min-h-[84px] flex-col gap-1 rounded-lg border p-1.5 text-left transition-colors",
                        isSelected
                          ? "border-primary bg-primary/[0.06] shadow-card"
                          : "border-border hover:border-primary/40 hover:bg-primary/[0.03]",
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                            isToday
                              ? "bg-primary text-white"
                              : "text-foreground group-hover:text-primary",
                          )}
                        >
                          {day}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="flex gap-0.5">
                            {dayEvents.slice(0, 2).map((item) => (
                              <span
                                key={item.id}
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  colorStyles[STATUS_META[item.status].color].dot,
                                )}
                              />
                            ))}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        {dayEvents.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className={cn(
                              "flex items-center gap-1 overflow-hidden rounded-md border-l-2 px-1.5 py-0.5",
                              colorStyles[STATUS_META[item.status].color].chip,
                            )}
                          >
                            <span className="truncate text-2xs font-medium leading-none">
                              {item.title}
                            </span>
                            <span className="ml-auto shrink-0 text-2xs opacity-70">
                              {item.time}
                            </span>
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <span className="px-1 text-2xs font-medium text-muted-foreground">
                            +{dayEvents.length - 3} 项
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">本月摘要</h3>
                <Sparkles className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-primary/10 p-3">
                  <p className="text-xs text-muted-foreground">日程数</p>
                  <p className="mt-1 text-xl font-bold text-primary">{monthEvents.length}</p>
                </div>
                <div className="rounded-lg bg-success/10 p-3">
                  <p className="text-xs text-muted-foreground">已完成</p>
                  <p className="mt-1 text-xl font-bold text-success">{statusCounts["已完成"]}</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border p-4">
                <h3 className="text-sm font-semibold">当日事件</h3>
                <span className="rounded-md bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
                  {selectedLabel || "未选择日期"}
                </span>
              </div>
              <div className="divide-y divide-border">
                {selectedEvents.length === 0 && (
                  <p className="p-4 text-sm text-muted-foreground">这一天暂无日程。</p>
                )}
                {selectedEvents.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-muted/40"
                  >
                    <div className="flex min-w-14 flex-col items-center justify-center rounded-lg border border-border bg-muted/40 px-2.5 py-1.5">
                      <span className="text-sm font-bold leading-none">{item.time}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.title}</p>
                      <p className="text-2xs text-muted-foreground">{item.status}</p>
                    </div>
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        colorStyles[STATUS_META[item.status].color].dot,
                      )}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold">状态</h3>
              <div className="mt-3 space-y-2">
                {(Object.keys(STATUS_META) as EventStatus[]).map((status) => (
                  <div key={status} className="flex items-center gap-2 text-sm">
                    <span
                      className={cn(
                        "h-2.5 w-2.5 rounded-full",
                        colorStyles[STATUS_META[status].color].dot,
                      )}
                    />
                    <span className="font-medium">{STATUS_META[status].label}</span>
                    <span className="ml-auto text-muted-foreground">
                      {statusCounts[status]} 本月
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {flowModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !savingFlow && setFlowModalOpen(false)}
          role="presentation"
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="flow-step-title"
          >
            <div className="flex items-center justify-between">
              <h3 id="flow-step-title" className="text-base font-semibold">
                {editingFlowId ? "编辑流程" : "新流程"}
              </h3>
              <button
                type="button"
                onClick={() => !savingFlow && setFlowModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="关闭"
                disabled={savingFlow}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFlowSubmit} className="mt-4 space-y-4">
              <Input
                label="时间 / 预计用时"
                placeholder="例如：09:30—09:40（10分钟）"
                value={flowForm.time}
                onChange={(e) => setFlowForm((prev) => ({ ...prev, time: e.target.value }))}
                autoFocus
                required
                disabled={savingFlow}
              />
              <Input
                label="活动环节"
                placeholder="例如：开场介绍"
                value={flowForm.title}
                onChange={(e) => setFlowForm((prev) => ({ ...prev, title: e.target.value }))}
                required
                disabled={savingFlow}
              />
              <Input
                label="负责岗位"
                placeholder="例如：主持人"
                value={flowForm.owner}
                onChange={(e) => setFlowForm((prev) => ({ ...prev, owner: e.target.value }))}
                disabled={savingFlow}
              />
              <Textarea
                label="活动内容"
                value={flowForm.content}
                onChange={(e) => setFlowForm((prev) => ({ ...prev, content: e.target.value }))}
                placeholder="说明该环节的具体安排与执行要点"
                className="min-h-28"
                disabled={savingFlow}
              />

              <div className="flex items-center justify-between gap-2 pt-1">
                {editingFlowId ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleFlowDelete}
                    disabled={savingFlow}
                  >
                    删除
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFlowModalOpen(false)}
                    disabled={savingFlow}
                  >
                    取消
                  </Button>
                  <Button type="submit" size="sm" disabled={savingFlow}>
                    {savingFlow ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {editingFlowId ? "保存" : "添加流程"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !saving && setModalOpen(false)}
          role="presentation"
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-event-title"
          >
            <div className="flex items-center justify-between">
              <h3 id="schedule-event-title" className="text-base font-semibold">
                {editingId ? "编辑日程" : "新日程"}
              </h3>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="关闭"
                disabled={saving}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <Input
                label="日程标题"
                placeholder="例如：场地设备检查"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                autoFocus
                required
                disabled={saving}
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="日期"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                  required
                  disabled={saving}
                />
                <Input
                  label="时间"
                  type="time"
                  value={form.time}
                  onChange={(e) => setForm((prev) => ({ ...prev, time: e.target.value }))}
                  required
                  disabled={saving}
                />
              </div>

              <div>
                <span className="text-sm font-medium leading-none text-foreground">状态</span>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(Object.keys(STATUS_META) as EventStatus[]).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, status }))}
                      disabled={saving}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-lg border p-2.5 transition-colors",
                        form.status === status
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/40",
                      )}
                    >
                      <span
                        className={cn(
                          "h-3 w-3 rounded-full",
                          colorStyles[STATUS_META[status].color].dot,
                        )}
                      />
                      <span className="text-2xs font-medium text-muted-foreground">
                        {status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <Textarea
                label="备注"
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="可选：负责人、地点或其他说明"
                className="min-h-24"
                disabled={saving}
              />

              <div className="flex items-center justify-between gap-2 pt-1">
                {editingId ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleDelete}
                    disabled={saving}
                  >
                    删除
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setModalOpen(false)}
                    disabled={saving}
                  >
                    取消
                  </Button>
                  <Button type="submit" size="sm" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {editingId ? "保存" : "添加日程"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
