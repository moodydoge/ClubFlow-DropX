"use client";

/**
 * 工作台首页 · 方案 E 美化版（SaaS/CRM GradientCard + Timeline + AnimatedProgress）
 *
 * 回滚：
 * - 旧仪表盘：`page.legacy-dashboard.tsx`
 * - 方案 E 朴素版：`page.scheme-e-plain.tsx`
 * 覆盖回本文件即可。
 */

import { PageHeader } from "@/components/layout/page-header";
import { AnimatedProgress } from "@/components/ui/animated-progress";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GradientCard } from "@/components/ui/gradient-card";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import type { ClubFlowProject } from "@/lib/api";
import { nextAction } from "@/lib/workspace-pipeline";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  GraduationCap,
  Layers,
  Megaphone,
  Package,
  Sparkles,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

const PIPELINE = [
  {
    key: "new",
    title: "新建活动",
    href: "/workspace/new",
    icon: FilePlus2,
    color: "bg-primary",
  },
  {
    key: "overview",
    title: "活动概览",
    href: "/workspace/overview",
    icon: ClipboardList,
    color: "bg-info",
  },
  {
    key: "planning",
    title: "智能策划",
    href: "/workspace/plan",
    icon: Sparkles,
    color: "bg-[var(--chart-2)]",
  },
  {
    key: "execution",
    title: "执行管理",
    href: "/workspace/execution",
    icon: Briefcase,
    color: "bg-success",
  },
  {
    key: "publicity",
    title: "宣传运营",
    href: "/workspace/publicity",
    icon: Megaphone,
    color: "bg-warning",
  },
  {
    key: "review",
    title: "活动复盘",
    href: "/workspace/review",
    icon: GraduationCap,
    color: "bg-[var(--chart-5)]",
  },
] as const;

type StageState = "完成" | "进行中" | "待开始";

function stageStates(project: ClubFlowProject | null): Record<string, StageState> {
  if (!project) {
    return {
      new: "进行中",
      overview: "待开始",
      planning: "待开始",
      execution: "待开始",
      publicity: "待开始",
      review: "待开始",
    };
  }

  const hasPlan = Boolean(project.plan_markdown?.trim());
  const planFresh = project.freshness?.planning?.state === "最新";
  const hasExec =
    Boolean(project.schedule_events?.length) || Boolean(project.flow_steps?.length);
  const execFresh = project.freshness?.execution?.state === "最新";
  const pub = project.publicity;
  const pubDone = Boolean(
    pub?.recruitment?.trim() && pub?.poster_prompt?.trim() && pub?.announcement?.trim(),
  );
  const pubFresh = project.freshness?.publicity?.state === "最新";
  const hasReport = Boolean(project.retrospective?.report_markdown?.trim());
  const reviewFresh = project.freshness?.review?.state === "最新";

  return {
    new: "完成",
    overview: hasPlan || planFresh ? "完成" : "进行中",
    planning: hasPlan && planFresh ? "完成" : hasPlan ? "进行中" : "待开始",
    execution: hasExec && execFresh ? "完成" : hasExec || hasPlan ? "进行中" : "待开始",
    publicity: pubDone && pubFresh ? "完成" : pubDone || hasPlan ? "进行中" : "待开始",
    review: hasReport && reviewFresh ? "完成" : project.feedback || hasReport ? "进行中" : "待开始",
  };
}

const NEXT_GRADIENT: Record<string, string> = {
  "/workspace/new": "from-primary via-primary-600 to-[var(--chart-2)]",
  "/workspace/overview": "from-info via-sky-500 to-primary",
  "/workspace/plan": "from-[var(--chart-2)] via-primary to-info",
  "/workspace/execution": "from-success via-emerald-500 to-teal-500",
  "/workspace/publicity": "from-warning via-amber-500 to-orange-500",
  "/workspace/review": "from-[var(--chart-5)] via-rose-500 to-pink-500",
};

const stateTone: Record<StageState, "success" | "warning" | "secondary"> = {
  完成: "success",
  进行中: "warning",
  待开始: "secondary",
};

const artifactVariants = ["primary", "success", "info", "warning", "gradient", "primary"] as const;

export default function WorkspaceHomePage() {
  const { project, loading, error, apiConfigured } = useProjectStore();
  const stages = useMemo(() => stageStates(project), [project]);
  const action = useMemo(() => nextAction(project), [project]);
  const moduleFreshness = useMemo(() => {
    const order = ["planning", "execution", "publicity", "review"] as const;
    const freshness = project?.freshness ?? {};
    return order
      .filter((key) => key in freshness)
      .map((key) => ({ key, ...freshness[key]! }));
  }, [project?.freshness]);

  const freshCount = Object.values(project?.freshness ?? {}).filter(
    (item) => item.state === "最新",
  ).length;
  const doneStages = Object.values(stages).filter((s) => s === "完成").length;
  const pipelinePct = Math.round((doneStages / PIPELINE.length) * 100);

  const pub = project?.publicity;
  const artifacts = [
    {
      title: "策划案 Markdown",
      href: "/workspace/plan",
      value: project?.plan_markdown?.trim()
        ? project.freshness?.planning?.state === "最新"
          ? 100
          : 70
        : 0,
      detail: project?.plan_markdown?.trim()
        ? project.freshness?.planning?.state === "最新"
          ? "已就绪"
          : "已有文稿 · 待同步"
        : "尚未生成",
    },
    {
      title: "执行部署",
      href: "/workspace/execution",
      value:
        project?.schedule_events?.length || project?.flow_steps?.length
          ? Math.min(
              100,
              40 +
                (project.schedule_events?.length ? 30 : 0) +
                (project.flow_steps?.length ? 30 : 0),
            )
          : 0,
      detail: project
        ? `日程 ${project.schedule_events?.length ?? 0} · 流程 ${project.flow_steps?.length ?? 0}`
        : "尚未部署",
    },
    {
      title: "宣传三件套",
      href: "/workspace/publicity",
      value: (() => {
        let n = 0;
        if (pub?.recruitment?.trim()) n += 1;
        if (pub?.poster_prompt?.trim()) n += 1;
        if (pub?.announcement?.trim()) n += 1;
        return Math.round((n / 3) * 100);
      })(),
      detail: [
        pub?.recruitment?.trim() ? "群通知✓" : "群通知○",
        pub?.poster_prompt?.trim() ? "海报✓" : "海报○",
        pub?.announcement?.trim() ? "推文✓" : "推文○",
      ].join("  "),
    },
    {
      title: "报销汇总",
      href: "/workspace/review",
      value: (() => {
        const items = project?.expense_items ?? [];
        if (!items.length) return 0;
        const done = items.filter((i) => i.status === "已整理").length;
        return Math.max(20, Math.round((done / items.length) * 100));
      })(),
      detail: (() => {
        const items = project?.expense_items ?? [];
        if (!items.length) return "暂无条目";
        const yellow = items.filter((i) => i.status === "待确认").length;
        const red = items.filter((i) => i.status === "有出入").length;
        const green = items.filter((i) => i.status === "已整理").length;
        return `${items.length} 条 · 绿${green} / 黄${yellow} / 红${red}`;
      })(),
    },
    {
      title: "复盘报告",
      href: "/workspace/review",
      value: project?.retrospective?.report_markdown?.trim()
        ? 100
        : project?.feedback
          ? 45
          : 0,
      detail: project?.retrospective?.report_markdown?.trim()
        ? "活动复盘报告.md 已生成"
        : project?.feedback
          ? "反馈已录入 · 待跑 Agent"
          : "尚未生成",
    },
    {
      title: "总结推文",
      href: "/workspace/review",
      value: pub?.summary_article?.trim() ? 100 : 0,
      detail: pub?.summary_article?.trim() ? "回顾型推文已就绪" : "尚未生成",
    },
  ];

  const artifactDone = artifacts.filter((a) => a.value >= 100).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="工作台首页"
        description="准备 → 运营 → 交付。左侧跟进度，右侧看产物。"
        actions={<FreshnessChips />}
      />

      {error && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="py-3 text-sm text-destructive">
            无法连接 EventFlow API：{error}。请先启动 backend（127.0.0.1:8000）。
          </CardContent>
        </Card>
      )}

      {/* SaaS / CRM 风格指标卡 */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GradientCard
          title={project?.event_date ? `当前活动 · ${project.event_date}` : "当前活动"}
          value={loading ? "…" : project?.name ? truncate(project.name, 14) : "未选择"}
          icon={<CalendarDays className="h-4 w-4" />}
          variant="primary"
        />
        <GradientCard
          title="流水线进度"
          value={`${pipelinePct}%`}
          change={pipelinePct}
          changeLabel={`已完成 ${doneStages}/${PIPELINE.length} 段`}
          icon={<Layers className="h-4 w-4" />}
          variant="ocean"
        />
        <GradientCard
          title="模块新鲜度"
          value={`${freshCount}`}
          change={Math.round((freshCount / 4) * 100)}
          changeLabel="模块处于「最新」"
          icon={<Zap className="h-4 w-4" />}
          variant="success"
        />
        <GradientCard
          title="产物就绪"
          value={`${artifactDone}/${artifacts.length}`}
          change={Math.round((artifactDone / artifacts.length) * 100)}
          changeLabel={apiConfigured ? "API 已接通" : "API 未配置"}
          icon={<Package className="h-4 w-4" />}
          variant="sunset"
        />
      </div>

      {/* Event Detail 风格下一步 Hero */}
      <Card className="overflow-hidden border-0 shadow-card">
        <div
          className={cn(
            "relative bg-gradient-to-br px-6 py-7 text-white sm:px-8 sm:py-8",
            NEXT_GRADIENT[action.href] ?? "from-primary via-info to-success",
          )}
        >
          <div className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
          <div className="absolute -bottom-10 right-16 h-32 w-32 rounded-full bg-white/5" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <p className="text-2xs font-semibold uppercase tracking-wider text-white/75">
                建议下一步
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight">{action.title}</h2>
              <p className="mt-2 text-sm text-white/85">{action.description}</p>
            </div>
            <Link
              href={action.href}
              className={cn(
                buttonVariants({ size: "lg" }),
                "shrink-0 bg-white text-foreground shadow-dropdown hover:bg-white/90",
              )}
            >
              立即前往
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-5">
        {/* 左：Timeline 流水线 */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>运营流水线</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative ml-3 space-y-0 border-l-2 border-border pl-6">
              {PIPELINE.map((step) => {
                const state = stages[step.key];
                const Icon = step.icon;
                const active = state === "进行中";
                const done = state === "完成";
                return (
                  <Link key={step.key} href={step.href} className="group relative block pb-7 last:pb-0">
                    <span
                      className={cn(
                        "absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full ring-4 ring-card transition-transform group-hover:scale-110",
                        done || active ? step.color : "bg-muted-foreground/35",
                      )}
                    />
                    <div className="flex items-start justify-between gap-3 rounded-xl border border-transparent px-2 py-1.5 transition-colors group-hover:border-border group-hover:bg-muted/40">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "flex h-7 w-7 items-center justify-center rounded-md",
                              done || active
                                ? "bg-primary/10 text-primary"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <p className="text-sm font-semibold">{step.title}</p>
                        </div>
                        <p className="mt-1 pl-9 text-xs text-muted-foreground">
                          {done ? "本段已就绪，可点进查看" : active ? "当前焦点，建议优先处理" : "等待上游完成"}
                        </p>
                      </div>
                      <Badge variant={stateTone[state]} className="shrink-0">
                        {state}
                      </Badge>
                    </div>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* 右：产物进度 + 日志 */}
        <div className="space-y-6 xl:col-span-3">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>产物快览</CardTitle>
              <span className="text-xs text-muted-foreground">
                {artifactDone} / {artifacts.length} 完成
              </span>
            </CardHeader>
            <CardContent className="space-y-5">
              {!project ? (
                <p className="text-sm text-muted-foreground">
                  选择或新建活动后，这里会用进度条汇总策划、执行、宣传与复盘产物。
                </p>
              ) : (
                artifacts.map((item, index) => (
                  <Link key={item.title} href={item.href} className="block space-y-1.5 rounded-lg transition-opacity hover:opacity-90">
                    <AnimatedProgress
                      label={item.title}
                      value={item.value}
                      variant={artifactVariants[index % artifactVariants.length]}
                      size="md"
                    />
                    <p className="pl-0.5 text-2xs text-muted-foreground">{item.detail}</p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>模块同步状态</CardTitle>
              {moduleFreshness.length > 0 && (
                <Badge variant="secondary">{freshCount} 最新</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              {moduleFreshness.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
                  <CheckCircle2 className="h-8 w-8 text-muted-foreground/50" />
                  <p className="mt-3 text-sm text-muted-foreground">
                    选择活动后，这里会显示策划 / 执行 / 宣传 / 复盘的同步状态。
                  </p>
                </div>
              ) : (
                moduleFreshness.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-start gap-3 rounded-xl border border-border/80 bg-card px-3 py-2.5 shadow-card"
                  >
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                        item.state === "失败"
                          ? "bg-destructive"
                          : item.state === "进行中"
                            ? "bg-warning"
                            : item.state === "最新"
                              ? "bg-success"
                              : "bg-muted-foreground/40",
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium">{item.label}</p>
                        <Badge
                          variant={
                            item.state === "失败"
                              ? "destructive"
                              : item.state === "进行中"
                                ? "warning"
                                : item.state === "最新"
                                  ? "success"
                                  : "secondary"
                          }
                        >
                          {item.state}
                        </Badge>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 快捷入口 */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PIPELINE.map((step) => {
          const Icon = step.icon;
          const state = stages[step.key];
          return (
            <Link
              key={step.href}
              href={step.href}
              className="group flex items-center gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-dropdown"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary transition-colors group-hover:from-primary/25">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{step.title}</span>
                <span className="text-xs text-muted-foreground">{state}</span>
              </span>
              <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function truncate(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}
