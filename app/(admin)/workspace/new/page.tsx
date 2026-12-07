"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProjectStore } from "@/components/workspace/project-store";
import { api, type ClubFlowProject } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Briefcase,
  CalendarPlus,
  Check,
  CheckCircle2,
  Link2,
  MapPin,
  MoreHorizontal,
  PartyPopper,
  Presentation,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

type EventType = "meeting" | "social" | "workshop" | "other";

interface Guest {
  id: number;
  name: string;
}

let guestSeq = 100;

const typeOptions: {
  id: EventType;
  label: string;
  apiType: string;
  audience: string;
  icon: typeof Briefcase;
  gradient: string;
  hint: string;
}[] = [
  {
    id: "meeting",
    label: "会议",
    apiType: "会议研讨",
    audience: "社团核心成员与协作同学",
    icon: Briefcase,
    gradient: "from-sky-500 to-blue-600",
    hint: "例会、评审、同步",
  },
  {
    id: "workshop",
    label: "工坊",
    apiType: "工作坊",
    audience: "希望深入学习的在校学生",
    icon: Presentation,
    gradient: "from-amber-500 to-orange-600",
    hint: "培训、专题研讨",
  },
  {
    id: "social",
    label: "团建",
    apiType: "团建活动",
    audience: "对活动感兴趣的在校学生",
    icon: PartyPopper,
    gradient: "from-pink-500 to-rose-500",
    hint: "联谊、迎新、晚会",
  },
  {
    id: "other",
    label: "其它",
    apiType: "其它活动",
    audience: "全体在校学生",
    icon: MoreHorizontal,
    gradient: "from-slate-500 to-slate-700",
    hint: "自定义活动",
  },
];

function computeDurationMinutes(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
): number | null {
  if (!startDate) return null;
  const start = new Date(`${startDate}T${startTime || "00:00"}:00`);
  const end = new Date(`${endDate || startDate}T${endTime || startTime || "01:30"}:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
  if (minutes <= 0) return null;
  return Math.min(minutes, 10080);
}

function matchEventType(activityType: string | undefined): EventType {
  const hit = typeOptions.find((item) => item.apiType === activityType);
  return hit?.id ?? "other";
}

function endClock(startTime: string | undefined, durationMinutes: number | undefined) {
  if (!startTime || !durationMinutes) return "";
  const [h, m] = startTime.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "";
  const total = h * 60 + m + durationMinutes;
  const eh = Math.floor(total / 60) % 24;
  const em = total % 60;
  return `${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}`;
}

function buildInitial(project: ClubFlowProject | null | undefined) {
  if (!project) {
    return {
      name: "",
      type: "meeting" as EventType,
      startDate: "",
      startTime: "",
      endDate: "",
      endTime: "",
      location: "",
      virtual: false,
      meetingUrl: "",
      capacity: "",
      budgetLimit: "",
      description: "",
      agendaText: "",
      detailsText: "",
      guests: [] as Guest[],
    };
  }
  const isVirtual =
    Boolean(project.registration_url) ||
    project.location === "线上" ||
    (project.requirements ?? "").includes("线上");
  const names = (project.guests ?? "")
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
  return {
    name: project.name ?? "",
    type: matchEventType(project.activity_type),
    startDate: project.event_date ?? "",
    startTime: project.start_time?.slice(0, 5) ?? "",
    endDate: project.event_date ?? "",
    endTime: endClock(project.start_time?.slice(0, 5), project.duration_minutes),
    location: project.location === "线上" ? "" : project.location ?? "",
    virtual: isVirtual,
    meetingUrl: project.registration_url ?? "",
    capacity: project.expected_attendees ? String(project.expected_attendees) : "",
    budgetLimit: project.budget_limit ?? "",
    description: project.description ?? "",
    agendaText: project.agenda_text ?? "",
    detailsText: project.details_text ?? "",
    guests: names.map((guestName) => ({ id: guestSeq++, name: guestName })),
  };
}

export default function NewProjectPage() {
  const searchParams = useSearchParams();
  const editing = searchParams.get("edit") === "1";
  const { project } = useProjectStore();
  const formKey = editing ? `edit-${project?.id ?? "none"}` : "create";
  return <NewProjectForm key={formKey} editing={editing} initialProject={editing ? project : null} />;
}

function NewProjectForm({
  editing,
  initialProject,
}: {
  editing: boolean;
  initialProject: ClubFlowProject | null;
}) {
  const router = useRouter();
  const { setProjectId, setProject, refresh } = useProjectStore();
  const initial = buildInitial(initialProject);

  const [name, setName] = useState(initial.name);
  const [type, setType] = useState<EventType>(initial.type);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [location, setLocation] = useState(initial.location);
  const [virtual, setVirtual] = useState(initial.virtual);
  const [meetingUrl, setMeetingUrl] = useState(initial.meetingUrl);
  const [capacity, setCapacity] = useState(initial.capacity);
  const [budgetLimit, setBudgetLimit] = useState(initial.budgetLimit);
  const [description, setDescription] = useState(initial.description);
  const [agendaText, setAgendaText] = useState(initial.agendaText);
  const [detailsText, setDetailsText] = useState(initial.detailsText);
  const [guestInput, setGuestInput] = useState("");
  const [guestError, setGuestError] = useState("");
  const [guests, setGuests] = useState<Guest[]>(initial.guests);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    date?: string;
    location?: string;
    budget?: string;
    duration?: string;
  }>({});
  const [notice, setNotice] = useState<"created" | "saved" | "error" | null>(null);
  const [busy, setBusy] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);

  const selectedType = typeOptions.find((item) => item.id === type)!;
  const duration = useMemo(
    () => computeDurationMinutes(startDate, startTime, endDate, endTime),
    [startDate, startTime, endDate, endTime],
  );

  const addGuest = () => {
    const guestName = guestInput.trim().replace(/,$/, "");
    if (!guestName) return;
    if (guestName.length > 40) {
      setGuestError("姓名过长，请控制在 40 字以内。");
      return;
    }
    if (guests.some((g) => g.name === guestName)) {
      setGuestError("该嘉宾已添加。");
      return;
    }
    setGuests((prev) => [...prev, { id: guestSeq++, name: guestName }]);
    setGuestInput("");
    setGuestError("");
  };

  const removeGuest = (id: number) => {
    setGuests((prev) => prev.filter((g) => g.id !== id));
  };

  const handleGuestKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addGuest();
    }
  };

  const resetForm = () => {
    setName("");
    setType("meeting");
    setStartDate("");
    setStartTime("");
    setEndDate("");
    setEndTime("");
    setLocation("");
    setVirtual(false);
    setMeetingUrl("");
    setCapacity("");
    setBudgetLimit("");
    setDescription("");
    setAgendaText("");
    setDetailsText("");
    setGuests([]);
    setGuestInput("");
    setGuestError("");
    setFieldErrors({});
  };

  const createEvent = async () => {
    const errors: typeof fieldErrors = {};
    if (!name.trim()) errors.name = "请填写活动名称。";
    if (!startDate) errors.date = "请选择开始日期。";
    if (!virtual && !location.trim()) errors.location = "请填写地点，或勾选线上活动。";
    if (virtual && !meetingUrl.trim() && !location.trim()) {
      errors.location = "线上活动请填写链接或补充地点说明。";
    }
    if (!budgetLimit.trim()) errors.budget = "请填写预算上限（元）。";
    else if (Number.isNaN(Number(budgetLimit)) || Number(budgetLimit) < 0) {
      errors.budget = "预算须为非负数字。";
    }
    const minutes = duration ?? 90;
    if (startDate && startTime && endDate && endTime && duration == null) {
      errors.duration = "结束时间须晚于开始时间。";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setNotice("error");
      return;
    }

    setBusy(true);
    try {
      const locationValue = virtual
        ? location.trim() || "线上"
        : location.trim();
      const payload = {
        name: name.trim(),
        activity_type: selectedType.apiType,
        target_audience: selectedType.audience,
        description:
          description.trim() ||
          `${selectedType.label}活动「${name.trim()}」。请根据后续策划补充活动说明。`,
        agenda_text: agendaText.trim(),
        details_text: detailsText.trim(),
        location: locationValue,
        event_date: startDate,
        start_time: startTime || null,
        duration_minutes: minutes,
        expected_attendees: capacity.trim() ? Math.max(1, Number(capacity)) : 50,
        budget_limit: Number(budgetLimit).toFixed(2),
        guests: guests.map((g) => g.name).join("、"),
        registration_url: virtual && meetingUrl.trim() ? meetingUrl.trim() : null,
        requirements: virtual ? "线上活动" : "",
        organizer: "",
      };
      if (editing && initialProject) {
        const updated = await api.updateProject(initialProject.id, payload);
        setProject(updated);
        setNotice("saved");
        toast.success("活动信息已更新");
        router.push("/workspace/overview");
      } else {
        const created = await api.createProject(payload);
        setProjectId(created.id);
        await refresh();
        setNotice("created");
        toast.success("活动已创建");
        resetForm();
        router.push("/workspace/overview");
      }
    } catch (err) {
      setNotice("error");
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={editing ? "修改活动" : "新建活动"}
        description={
          editing
            ? "调整活动信息后返回活动概览确认。"
            : "安排一场校园活动，并邀请嘉宾或核心成员。"
        }
      />

      {editing && !initialProject && (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            当前没有可修改的活动，请先创建活动，或在顶部选择已有活动。
          </CardContent>
        </Card>
      )}

      {notice && (
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm",
            notice === "error"
              ? "border-destructive/30 bg-destructive/5 text-destructive"
              : "border-success/30 bg-success/5 text-success",
          )}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice === "created"
            ? "活动已创建，正在进入活动概览。"
            : notice === "saved"
              ? "活动信息已更新，正在返回活动概览。"
              : "请先修正高亮字段，再提交。"}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-7 px-2"
            onClick={() => setNotice(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="space-y-6 p-5">
          <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
            <div className="space-y-5">
              <Input
                label="活动名称"
                placeholder="请输入活动名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={fieldErrors.name}
              />

              <div>
                <label className="mb-2 block text-sm font-medium leading-none text-foreground">
                  活动类型
                </label>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {typeOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setType(option.id)}
                      aria-pressed={type === option.id}
                      className={cn(
                        "flex items-center gap-3 rounded-lg border p-3 text-left transition-all",
                        type === option.id
                          ? "border-transparent bg-gradient-to-br text-white shadow-dropdown"
                          : "border-border hover:border-primary/40 hover:bg-muted/50",
                        type === option.id && option.gradient,
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                          type === option.id ? "bg-white/20" : "bg-muted text-muted-foreground",
                        )}
                      >
                        <option.icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium leading-tight">
                          {option.label}
                        </span>
                        <span
                          className={cn(
                            "block truncate text-xs",
                            type === option.id ? "text-white/80" : "text-muted-foreground",
                          )}
                        >
                          {option.hint}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="开始日期"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  error={fieldErrors.date}
                />
                <Input
                  label="开始时间"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="结束日期"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  error={fieldErrors.duration}
                />
                <Input
                  label="结束时间"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
              {duration != null && (
                <p className="text-xs text-muted-foreground">预计时长 {duration} 分钟</p>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium leading-none text-foreground">
                  地点
                </label>
                <div className="space-y-2">
                  <Input
                    icon={<MapPin className="h-4 w-4" />}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="教室、楼栋或地址"
                    error={fieldErrors.location}
                  />
                  <button
                    type="button"
                    onClick={() => setVirtual((prev) => !prev)}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                      virtual
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-md border",
                        virtual
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input",
                      )}
                    >
                      {virtual && <Check className="h-3 w-3" />}
                    </span>
                    <Video className="h-3.5 w-3.5" />
                    线上活动（填写会议链接）
                  </button>
                  {virtual && (
                    <Input
                      className="animate-fade-in"
                      icon={<Link2 className="h-4 w-4" />}
                      value={meetingUrl}
                      onChange={(e) => setMeetingUrl(e.target.value)}
                      placeholder="https://meeting.example.com/join/abc"
                    />
                  )}
                </div>
              </div>

              <div>
                <Textarea
                  label="活动描述"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  placeholder="说明活动目的、面向谁、希望达成什么…"
                />
                <p className="mt-1 text-right text-xs text-muted-foreground">
                  {description.length} 字
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium leading-none text-foreground">
                  邀请嘉宾
                </label>
                <Input
                  icon={<UserPlus className="h-4 w-4" />}
                  value={guestInput}
                  onChange={(e) => {
                    setGuestInput(e.target.value);
                    if (guestError) setGuestError("");
                  }}
                  onKeyDown={handleGuestKeyDown}
                  onBlur={addGuest}
                  placeholder="输入姓名后按 Enter"
                />
                {guestError && <p className="mt-1 text-xs text-destructive">{guestError}</p>}
                {guests.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {guests.map((g) => (
                      <span
                        key={g.id}
                        className="flex items-center gap-1.5 rounded-full border border-border bg-muted/50 py-1 pl-2.5 pr-1 text-xs font-medium"
                      >
                        {g.name}
                        <button
                          type="button"
                          onClick={() => removeGuest(g.id)}
                          aria-label={`移除 ${g.name}`}
                          className="flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-5">
              <Card className="bg-muted/40">
                <CardContent className="space-y-3 p-5">
                  <p className="text-sm font-semibold">摘要</p>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">名称</span>
                      <span className="max-w-[150px] truncate text-xs font-medium">
                        {name.trim() || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">类型</span>
                      <Badge variant="outline">{selectedType.label}</Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">日期</span>
                      <span className="max-w-[150px] truncate text-xs font-medium">
                        {startDate || "—"}
                        {startTime ? ` · ${startTime}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">形式</span>
                      <span className="text-xs font-medium">
                        {virtual ? "线上" : location.trim() ? "线下" : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">嘉宾</span>
                      <span className="text-xs font-medium">已邀 {guests.length} 人</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">预算</span>
                      <span className="text-xs font-medium">
                        {budgetLimit.trim() ? `¥${budgetLimit}` : "—"}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div>
                <Input
                  label="预计人数（选填）"
                  type="number"
                  min={1}
                  placeholder="不限"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  hint="留空则按 50 人估算，便于后续策划。"
                />
              </div>

              <div>
                <Input
                  label="预算上限（元）"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="例如 800"
                  value={budgetLimit}
                  onChange={(e) => setBudgetLimit(e.target.value)}
                  error={fieldErrors.budget}
                  hint="EventFlow 策划与校验会使用该上限。"
                />
              </div>

              <Textarea
                label="议程（可选）"
                value={agendaText}
                onChange={(e) => setAgendaText(e.target.value)}
                rows={4}
                placeholder={"每行一项，可写时间。例如：\n14:00 签到入场\n14:30 开场介绍\n互动破冰"}
              />

              <Textarea
                label="活动细节（可选）"
                value={detailsText}
                onChange={(e) => setDetailsText(e.target.value)}
                rows={3}
                placeholder={"需要准备的事项，每行一条。例如：\n自备笔记本\n提前安装指定软件"}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-5">
            <Button variant="outline" disabled={busy} onClick={() => setClearOpen(true)}>
              清空
            </Button>
            <Button disabled={busy || (editing && !initialProject)} onClick={() => void createEvent()}>
              <CalendarPlus className="h-4 w-4" />
              {busy ? "提交中…" : editing ? "保存修改" : "创建活动"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {clearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setClearOpen(false)}
          role="presentation"
        >
          <div
            className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-form-title"
          >
            <h3 id="clear-form-title" className="text-base font-semibold">
              确认清空表单？
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              已填写的内容将被清空，且无法撤销。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setClearOpen(false)}>
                取消
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  resetForm();
                  setClearOpen(false);
                  toast.success("表单已清空");
                }}
              >
                确认清空
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
