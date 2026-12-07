"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import type { ReactNode } from "react";

export function ModulePage({
  title,
  description,
  children,
  requireProject = true,
}: {
  title: string;
  description: string;
  children?: ReactNode;
  requireProject?: boolean;
}) {
  const { project, loading } = useProjectStore();

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} actions={<FreshnessChips />} />
      {requireProject && !loading && !project && (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            请先在顶部选择活动，或前往「新建活动」。
          </CardContent>
        </Card>
      )}
      {children}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
