"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import { api, type ClubFlowProject } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Link2,
  MapPin,
  MoreHorizontal,
  PartyPopper,
  Presentation,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

type AgendaItem = {
  time?: string;
  title: string;
  detail?: string;
};

const TYPE_META: Record<
  string,
  { label: string; icon: typeof Briefcase; gradient: string }
> = {
  会议研讨: { label: "会议", icon: Briefcase, gradient: "from-sky-500 to-blue-600" },
  工作坊: { label: "工坊", icon: Presentation, gradient: "from-amber-500 to-orange-600" },
  团建活动: { label: "团建", icon: PartyPopper, gradient: "from-pink-500 to-rose-500" },
  其它活动: { label: "其它", icon: MoreHorizontal, gradient: "from-slate-500 to-slate-700" },
};

function splitGuests(value: string | undefined | null): string[] {
  if (!value?.trim()) return [];
  return value
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatDateLabel(value: string | undefined) {
  if (!value) return "（待补充）";
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return value;
  return `${y}年${m}月${d}日`;
}

function formatTimeRange(project: ClubFlowProject) {
  const start = project.start_time?.slice(0, 5);
  if (!start) return "（待补充）";
  if (!project.duration_minutes) return start;
  const [h, m] = start.split(":").map(Number);
  const total = h * 60 + m + project.duration_minutes;
  const eh = Math.floor(total / 60) % 24;
  const em = total % 60;
  return `${start} – ${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}`;
}

function stripBullet(line: string) {
  return line.replace(/^[-*•·●○]+[、.．)\s]+/, "").trim();
}

function parseAgendaText(agendaText: string): AgendaItem[] {
  const timeLine =
    /^(\d{1,2}[:：]\d{2}(?:\s*[-–—~～至到]\s*\d{1,2}[:：]\d{2})?)\s*[、.．:\-–—]?\s*(.+)$/;
  const items: AgendaItem[] = [];
  for (const raw of agendaText.split(/\r?\n/)) {
    const line = stripBullet(raw.trim());
    if (!line) continue;
    const matched = line.match(timeLine);
    if (matched) {
      items.push({
        time: matched[1].replace(/：/g, ":"),
        title: matched[2].trim(),
      });
    } else {
      items.push({ title: line });
    }
  }
  return items;
}

function parseDetailsText(detailsText: string): string[] {
  return detailsText
    .split(/\r?\n/)
    .map((line) => stripBullet(line.trim()))
    .filter(Boolean);
}

function projectPayload(project: ClubFlowProject, guests: string[]) {
  return {
    name: project.name,
    activity_type: project.activity_type,
    target_audience: project.target_audience,
    description: project.description,
    agenda_text: project.agenda_text ?? "",
    details_text: project.details_text ?? "",
    location: project.location,
    event_date: project.event_date,
    duration_minutes: project.duration_minutes,
    expected_attendees: project.expected_attendees,
    budget_limit: project.budget_limit,
    requirements: project.requirements ?? "",
    organizer: project.organizer ?? "",
    guests: guests.join("、"),
    registration_url: project.registration_url || null,
    start_time: project.start_time?.slice(0, 5) || null,
  };
}

export default function OverviewPage() {
  const router = useRouter();
  const { project, loading, setProject } = useProjectStore();
  const [guestInput, setGuestInput] = useState("");
  const [guestBusy, setGuestBusy] = useState(false);

  const typeMeta = TYPE_META[project?.activity_type ?? ""] ?? {
    label: project?.activity_type || "活动",
    icon: ClipboardList,
    gradient: "from-primary to-primary-600",
  };
  const TypeIcon = typeMeta.icon;

  const guests = useMemo(() => splitGuests(project?.guests), [project?.guests]);
  const agenda = useMemo(
    () => parseAgendaText(project?.agenda_text ?? ""),
    [project?.agenda_text],
  );
  const prep = useMemo(
    () => parseDetailsText(project?.details_text ?? ""),
    [project?.details_text],
  );
  const virtualLink = project?.registration_url?.trim() || "";
  const isVirtual =
    Boolean(virtualLink) ||
    project?.location === "线上" ||
    (project?.requirements ?? "").includes("线上");

  async function persistGuests(next: string[]) {
    if (!project) return;
    setGuestBusy(true);
    try {
      const updated = await api.updateProject(project.id, projectPayload(project, next));
      setProject(updated);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "嘉宾更新失败");
    } finally {
      setGuestBusy(false);
    }
  }

  async function addGuest() {
    const name = guestInput.trim().replace(/,$/, "");
    if (!name || !project) return;
    if (name.length > 40) {
      toast.error("姓名过长，请控制在 40 字以内");
      return;
    }
    if (guests.includes(name)) {
      toast.error("该嘉宾已在列表中");
      return;
    }
    setGuestInput("");
    await persistGuests([...guests, name]);
    toast.success("已添加嘉宾");
  }

  async function removeGuest(name: string) {
    await persistGuests(guests.filter((item) => item !== name));
    toast.success("已移除嘉宾");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="活动概览"
        description="确认活动事实后进入智能策划；可返回修改表单或补充嘉宾。"
        actions={<FreshnessChips />}
      />

      {!loading && !project && (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              title="尚未选择活动"
              description="请先创建活动，或在顶部选择已有活动。"
              action={{ label: "新建活动", onClick: () => router.push("/workspace/new") }}
            />
          </CardContent>
        </Card>
      )}

      {project && (
        <>
          <Card className="overflow-hidden">
            <div
              className={cn(
                "relative bg-gradient-to-br px-6 pb-6 pt-16 text-white",
                typeMeta.gradient,
              )}
            >
              <div className="absolute right-5 top-5">
                <Badge variant="secondary" className="bg-white/20 text-white hover:bg-white/20">
                  待确认
                </Badge>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-white/80">
                <TypeIcon className="h-3.5 w-3.5" />
                {typeMeta.label}
              </div>
              <h2 className="mt-1 text-2xl font-semibold">{project.name}</h2>
              <p className="mt-1 max-w-2xl text-sm text-white/85">
                {project.description?.trim()
                  ? project.description.trim().slice(0, 120) +
                    (project.description.trim().length > 120 ? "…" : "")
                  : "请确认活动信息后进入智能策划。"}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  className="bg-white text-foreground hover:bg-white/90"
                  onClick={() => router.push("/workspace/new?edit=1")}
                >
                  修改一下
                </Button>
                <Button
                  variant="success"
                  onClick={() => router.push("/workspace/plan")}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  确认，进入智能策划
                </Button>
              </div>
            </div>
            <CardContent className="p-0">
              <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 sm:p-6">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    日期
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
                    <Calendar className="h-4 w-4 text-primary" />
                    {formatDateLabel(project.event_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    时间
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
                    <Clock className="h-4 w-4 text-primary" />
                    {formatTimeRange(project)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    地点
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
                    <MapPin className="h-4 w-4 text-primary" />
                    {project.location || "（待补充）"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    嘉宾人数
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
                    <Users className="h-4 w-4 text-primary" />
                    {guests.length} 人
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>议程</CardTitle>
                </CardHeader>
                <CardContent>
                  {agenda.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      暂未填写议程。可返回「修改一下」，在「议程」栏按条目补充。
                    </p>
                  ) : (
                    <div className="space-y-0">
                      {agenda.map((item, index) => (
                        <div key={`${item.title}-${index}`} className="relative flex gap-4 pb-6 last:pb-0">
                          {index < agenda.length - 1 && (
                            <span className="absolute left-[5px] top-4 h-full w-px bg-border" />
                          )}
                          <span
                            className={cn(
                              "relative mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-background",
                              index === 0 ? "bg-primary" : "bg-muted-foreground/40",
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2">
                              {item.time ? (
                                <span className="text-xs font-semibold text-muted-foreground">
                                  {item.time}
                                </span>
                              ) : null}
                              <span className="text-sm font-medium">{item.title}</span>
                            </div>
                            {item.detail ? (
                              <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>活动细节</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {isVirtual && virtualLink ? (
                    <div className="flex items-start gap-3">
                      <Video className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">虚拟链接</p>
                        <a
                          href={virtualLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-0.5 inline-flex items-center gap-1 break-all text-sm text-primary hover:underline"
                        >
                          <Link2 className="h-3.5 w-3.5 shrink-0" />
                          {virtualLink}
                        </a>
                      </div>
                    </div>
                  ) : isVirtual ? (
                    <div className="flex items-start gap-3">
                      <Video className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">虚拟链接</p>
                        <p className="text-sm text-muted-foreground">（待补充）</p>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex items-start gap-3">
                    <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">需要准备的事项</p>
                      {prep.length > 0 ? (
                        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                          {prep.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-sm text-muted-foreground">
                          暂未填写活动细节。可返回「修改一下」，在「活动细节」栏补充准备事项。
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="flex flex-col">
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>嘉宾列表</CardTitle>
                <Badge variant="secondary">{guests.length} 人</Badge>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <div className="flex-1 space-y-1">
                  {guests.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      暂无嘉宾。在下方输入姓名后按 Enter 添加。
                    </p>
                  ) : (
                    guests.map((name) => (
                      <div
                        key={name}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-2 hover:bg-muted/50"
                      >
                        <p className="truncate text-sm font-medium">{name}</p>
                        <button
                          type="button"
                          aria-label={`移除 ${name}`}
                          disabled={guestBusy}
                          onClick={() => void removeGuest(name)}
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <Input
                    icon={<UserPlus className="h-4 w-4" />}
                    value={guestInput}
                    disabled={guestBusy}
                    onChange={(e) => setGuestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        void addGuest();
                      }
                    }}
                    placeholder="输入姓名后按 Enter 添加"
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
