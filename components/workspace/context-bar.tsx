"use client";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import { nextAction } from "@/lib/workspace-pipeline";
import { cn } from "@/lib/utils";
import { ArrowRight, FilePlus2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

export function ContextBar() {
  const {
    projects,
    project,
    projectId,
    setProjectId,
    apiConfigured,
    loading,
    refresh,
    error,
  } = useProjectStore();

  const action = useMemo(() => nextAction(project), [project]);

  return (
    <div className="mb-4 rounded-xl border border-border/80 bg-card p-3 shadow-card">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <select
            className="h-9 min-w-[180px] rounded-lg border border-border bg-background px-3 text-sm"
            value={projectId ?? ""}
            onChange={(e) => setProjectId(e.target.value || null)}
            aria-label="选择活动"
          >
            <option value="">未选择活动</option>
            {projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <Badge variant={apiConfigured ? "success" : "secondary"}>
            {apiConfigured ? "DeepSeek 已配置" : "API 未配置"}
          </Badge>
          {project && <FreshnessChips />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            同步
          </Button>
          <Link
            href="/workspace/new"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            新建活动
          </Link>
          <Link
            href={action.href}
            className={cn(buttonVariants({ size: "sm" }))}
            title={action.description}
          >
            {action.title}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

      {project ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{project.name}</span>
          <span>{project.event_date}</span>
          <span>{project.location}</span>
          <span>{project.expected_attendees} 人</span>
          <span>预算 ¥{project.budget_limit}</span>
          <span>{project.duration_minutes} 分钟</span>
          <span className="text-muted-foreground/80">下一步：{action.description}</span>
        </div>
      ) : (
        <p className="mt-3 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          未选择活动。可从上方选择已有项目，或点击「新建活动」开始。
        </p>
      )}
    </div>
  );
}
