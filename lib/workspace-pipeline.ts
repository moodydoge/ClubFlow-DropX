import type { ClubFlowProject } from "@/lib/api";

export type NextAction = {
  title: string;
  href: string;
  description: string;
};

/** Suggest the next step along the DropX document pipeline. */
export function nextAction(project: ClubFlowProject | null): NextAction {
  if (!project) {
    return {
      title: "新建活动",
      href: "/workspace/new",
      description: "创建活动事实，开启准备 → 运营 → 交付流水线。",
    };
  }
  if (!project.plan_markdown?.trim()) {
    return {
      title: "确认活动事实",
      href: "/workspace/overview",
      description: "先在活动概览核对信息，再进入智能策划。",
    };
  }
  if (project.freshness?.planning?.state !== "最新") {
    return {
      title: "生成 / 更新策划案",
      href: "/workspace/plan",
      description: "策划案待同步，建议重新生成或提出修改。",
    };
  }
  if (!project.schedule_events?.length && !project.flow_steps?.length) {
    return {
      title: "部署执行日程",
      href: "/workspace/execution",
      description: "从策划案一键部署准备工作与活动当天流程。",
    };
  }
  const pub = project.publicity;
  const pubDone = Boolean(
    pub?.recruitment?.trim() && pub?.poster_prompt?.trim() && pub?.announcement?.trim(),
  );
  if (!pubDone) {
    return {
      title: "完善宣传物料",
      href: "/workspace/publicity",
      description: "群聊通知、海报提示词与活动推文可一键生成。",
    };
  }
  if (!project.retrospective?.report_markdown?.trim()) {
    return {
      title: project.feedback ? "运行复盘 Agent" : "录入反馈并复盘",
      href: "/workspace/review",
      description: project.feedback
        ? "反馈已就绪，生成活动复盘报告 Markdown。"
        : "补充活动反馈后，生成复盘报告与报销汇总。",
    };
  }
  return {
    title: "查看活动概览",
    href: "/workspace/overview",
    description: "全流程产物已齐，可回顾事实或继续润色各模块。",
  };
}
