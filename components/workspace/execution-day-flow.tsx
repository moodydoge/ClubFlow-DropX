"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  Coffee,
  Flag,
  MessageCircle,
  Mic2,
  Pencil,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { useState } from "react";

export type FlowStep = {
  id: string;
  time: string;
  title: string;
  content: string;
  owner?: string;
  source?: "manual" | "plan";
};

const FLOW_ICONS = [Mic2, Users, Coffee, Wrench, MessageCircle, Flag, Sparkles];
const DOT_COLORS = ["bg-primary", "bg-info", "bg-success", "bg-warning", "bg-destructive", "bg-primary"];

function AnimatedPanel({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "grid transition-all duration-300 ease-out",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
    >
      <div className="overflow-hidden">{children}</div>
    </div>
  );
}

function FeaturedStepCard({
  step,
  index,
  open,
  onToggle,
  onEdit,
}: {
  step: FlowStep;
  index: number;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const Icon = FLOW_ICONS[index % FLOW_ICONS.length];
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border transition-all duration-300",
        open
          ? "border-primary/30 bg-gradient-to-br from-primary/10 via-card to-info/10 shadow-card"
          : "border-border bg-card hover:border-primary/20",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-3 p-4 text-left sm:p-5"
        aria-expanded={open}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">{step.title}</span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {step.owner ? `负责：${step.owner}` : "负责岗位（待补充）"}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "mt-1 h-4 w-4 shrink-0 transition-transform duration-300",
            open && "rotate-180",
          )}
        />
      </button>
      <AnimatedPanel open={open}>
        <div className="space-y-3 px-4 pb-4 pl-[68px] sm:px-5 sm:pb-5 sm:pl-[76px]">
          <p className="text-sm leading-6 text-muted-foreground">
            {step.content || "（暂无活动内容说明）"}
          </p>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(event) => {
                event.stopPropagation();
                onEdit();
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              编辑
            </Button>
          </div>
        </div>
      </AnimatedPanel>
    </div>
  );
}

export function ExecutionDayFlow({
  steps,
  eventDate,
  onDeploy,
  onCreate,
  onEdit,
  deploying = false,
}: {
  steps: FlowStep[];
  eventDate?: string;
  onDeploy: () => void;
  onCreate: () => void;
  onEdit: (step: FlowStep) => void;
  deploying?: boolean;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  if (!steps.length) {
    return (
      <Card>
        <CardContent className="py-6">
          <EmptyState
            icon={<Sparkles className="h-8 w-8" />}
            title="尚未部署活动当天流程"
            description="点击下方按钮，将智能策划「五、活动流程」自动落到时间线；也可先手动新建流程环节。"
            action={{ label: "一键部署活动流程", onClick: onDeploy }}
          />
          <div className="mt-4 flex justify-center">
            <Button variant="outline" size="sm" onClick={onCreate} disabled={deploying}>
              新流程
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">活动当天流程</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              来自智能策划「五、活动流程」
              {eventDate ? ` · 活动日 ${eventDate}` : ""}
            </p>
          </div>
          <span className="rounded-md bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
            共 {steps.length} 个环节
          </span>
        </div>

        <div className="relative ml-3 space-y-6 border-l-2 border-border pl-6 sm:ml-4">
          {steps.map((step, index) => (
            <div key={step.id} className="relative">
              <div
                className={cn(
                  "absolute -left-[33px] top-2 h-4 w-4 rounded-full ring-4 ring-card",
                  DOT_COLORS[index % DOT_COLORS.length],
                )}
              />
              <div className="mb-3 inline-flex max-w-full items-center rounded-lg bg-primary/10 px-3 py-1.5 text-base font-semibold tracking-tight text-primary sm:text-lg">
                {step.time}
              </div>
              <FeaturedStepCard
                step={step}
                index={index}
                open={openIndex === index}
                onToggle={() => setOpenIndex(openIndex === index ? null : index)}
                onEdit={() => onEdit(step)}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
