"use client";

import { Badge } from "@/components/ui/badge";
import { useProjectStore } from "@/components/workspace/project-store";

const tone: Record<string, "success" | "secondary" | "warning" | "destructive" | "default"> = {
  最新: "success",
  待同步: "secondary",
  进行中: "warning",
  失败: "destructive",
};

const CHIP_ORDER = ["planning", "execution", "publicity", "review"] as const;

export function FreshnessChips() {
  const { project } = useProjectStore();
  if (!project?.freshness) return null;

  const ordered = [
    ...CHIP_ORDER.filter((key) => key in project.freshness!),
    ...Object.keys(project.freshness).filter(
      (key) => !CHIP_ORDER.includes(key as (typeof CHIP_ORDER)[number]),
    ),
  ];

  return (
    <div className="flex flex-wrap gap-2">
      {ordered.map((key) => {
        const item = project.freshness![key];
        return (
          <Badge key={key} variant={tone[item.state] ?? "default"}>
            {item.label} · {item.state}
          </Badge>
        );
      })}
    </div>
  );
}
