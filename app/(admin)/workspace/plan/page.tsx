"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Loader2, PencilLine, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";

const PLAN_SECTIONS = [
  { id: "sec-background", title: "一、活动背景", match: /一[、.．]\s*活动背景/ },
  { id: "sec-purpose", title: "二、活动目的及意义", match: /二[、.．]\s*活动目的/ },
  { id: "sec-overview", title: "三、活动概况", match: /三[、.．]\s*活动概况/ },
  { id: "sec-org", title: "四、活动组织与筹办", match: /四[、.．]\s*活动组织/ },
  { id: "sec-flow", title: "五、活动流程", match: /五[、.．]\s*活动流程/ },
  { id: "sec-staff", title: "六、人员安排", match: /六[、.．]\s*人员安排/ },
  { id: "sec-budget", title: "七、经费预算及物资", match: /七[、.．]\s*经费预算/ },
  { id: "sec-risk", title: "八、应急预案", match: /八[、.．]\s*应急预案/ },
] as const;

type PlanChunk = {
  id: string;
  title: string;
  body: string;
};

function extractTitle(markdown: string): string | null {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() || null;
}

function splitPlanSections(markdown: string): PlanChunk[] {
  const headingRegex = /^##\s+(.+)$/gm;
  const hits: { index: number; heading: string }[] = [];
  let found: RegExpExecArray | null;
  while ((found = headingRegex.exec(markdown)) !== null) {
    hits.push({ index: found.index, heading: found[1].trim() });
  }

  const chunks: PlanChunk[] = PLAN_SECTIONS.map((section) => ({
    id: section.id,
    title: section.title,
    body: "",
  }));

  if (!hits.length) {
    chunks[0].body = markdown.trim();
    return chunks;
  }

  hits.forEach((hit, index) => {
    const end = index + 1 < hits.length ? hits[index + 1].index : markdown.length;
    const raw = markdown.slice(hit.index, end).trim();
    const body = raw.replace(/^##\s+.+\n?/, "").trim();
    const target = chunks.find((chunk) =>
      PLAN_SECTIONS.some((section) => section.id === chunk.id && section.match.test(hit.heading)),
    );
    if (target) target.body = body;
  });

  return chunks;
}

const markdownComponents = {
  h3: ({ children }: { children?: React.ReactNode }) => (
    <h3 className="mb-2 mt-4 text-base font-semibold text-foreground">{children}</h3>
  ),
  p: ({ children }: { children?: React.ReactNode }) => (
    <p className="mb-3 text-sm leading-relaxed text-muted-foreground">{children}</p>
  ),
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">{children}</ol>
  ),
  li: ({ children }: { children?: React.ReactNode }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }: { children?: React.ReactNode }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  table: ({ children }: { children?: React.ReactNode }) => (
    <div className="mb-4 overflow-x-auto rounded-lg border border-border">
      <table className="data-table w-full min-w-[480px] text-left text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }: { children?: React.ReactNode }) => (
    <thead className="bg-muted/50 text-foreground">{children}</thead>
  ),
  th: ({ children }: { children?: React.ReactNode }) => (
    <th className="border-b border-border px-3 py-2 font-medium">{children}</th>
  ),
  td: ({ children }: { children?: React.ReactNode }) => (
    <td className="border-b border-border px-3 py-2 text-muted-foreground">{children}</td>
  ),
};

export default function PlanPage() {
  const { project, loading, refresh, setProject } = useProjectStore();
  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [reviseSection, setReviseSection] = useState<string>(PLAN_SECTIONS[0].title);
  const [reviseInstruction, setReviseInstruction] = useState("");
  const [reviseError, setReviseError] = useState<{ section?: string; instruction?: string }>({});
  const [activeId, setActiveId] = useState<string>(PLAN_SECTIONS[0].id);

  const markdown = project?.plan_markdown?.trim() || "";
  const busy = generating || revising;
  const docTitle = useMemo(() => (markdown ? extractTitle(markdown) : null), [markdown]);
  const sections = useMemo(() => (markdown ? splitPlanSections(markdown) : []), [markdown]);

  useEffect(() => {
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        root: null,
        rootMargin: "-18% 0px -62% 0px",
        threshold: [0.1, 0.35, 0.6],
      },
    );

    sections.forEach((section) => {
      const node = document.getElementById(section.id);
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [sections]);

  const scrollToSection = useCallback((id: string) => {
    const node = document.getElementById(id);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveId(id);
  }, []);

  async function handleGenerate() {
    if (!project?.id) {
      toast.error("请先选择或新建一个活动。");
      return;
    }
    setGenerating(true);
    try {
      const updated = await api.generatePlan(project.id);
      setProject(updated);
      toast.success("策划案已生成");
      setActiveId(PLAN_SECTIONS[0].id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成失败");
      await refresh();
    } finally {
      setGenerating(false);
    }
  }

  function openReviseModal() {
    setReviseSection(PLAN_SECTIONS.find((item) => item.id === activeId)?.title ?? PLAN_SECTIONS[0].title);
    setReviseInstruction("");
    setReviseError({});
    setReviseOpen(true);
  }

  async function handleReviseSubmit() {
    if (!project?.id) {
      toast.error("请先选择或新建一个活动。");
      return;
    }
    const errors: { section?: string; instruction?: string } = {};
    if (!reviseSection) errors.section = "请选择要修改的板块。";
    if (reviseInstruction.trim().length < 4) errors.instruction = "请至少用一句话描述修改方向。";
    setReviseError(errors);
    if (Object.keys(errors).length) return;

    setRevising(true);
    try {
      const updated = await api.revisePlan(project.id, {
        section: reviseSection,
        instruction: reviseInstruction.trim(),
      });
      setProject(updated);
      setReviseOpen(false);
      setReviseInstruction("");
      const matched = PLAN_SECTIONS.find((item) => item.title === reviseSection);
      if (matched) {
        setActiveId(matched.id);
        requestAnimationFrame(() => {
          document.getElementById(matched.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
      toast.success("已按修改意见更新策划案");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "修改失败");
      await refresh();
    } finally {
      setRevising(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="智能策划"
        description="根据活动信息生成结构化策划案；滚动右侧内容时，左侧导航自动高亮。"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FreshnessChips />
            {project && (
              <>
                {markdown && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openReviseModal}
                    disabled={busy}
                  >
                    <PencilLine className="h-4 w-4" />
                    提出修改
                  </Button>
                )}
                <Button onClick={handleGenerate} disabled={busy} size="sm">
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {markdown ? "重新生成" : "智能策划"}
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

      {project && !markdown && !generating && (
        <Card>
          <CardContent className="py-6">
            <EmptyState
              icon={<Sparkles className="h-8 w-8" />}
              title="尚未生成策划案"
              description="点击「智能策划」，将根据当前活动信息调用 DeepSeek 生成完整策划案看板。"
              action={{ label: "智能策划", onClick: handleGenerate }}
            />
          </CardContent>
        </Card>
      )}

      {project && generating && !markdown && (
        <Card>
          <CardContent className="flex items-center gap-3 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            正在生成策划案，通常需要数十秒，请稍候…
          </CardContent>
        </Card>
      )}

      {project && markdown && (
        <div className="grid gap-6 lg:grid-cols-4">
          <Card className="h-fit lg:sticky lg:top-20 lg:col-span-1">
            <CardContent>
              <nav className="space-y-1" aria-label="策划案目录">
                {PLAN_SECTIONS.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => scrollToSection(section.id)}
                    className={cn(
                      "w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm transition-colors",
                      activeId === section.id
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-muted-foreground hover:bg-muted/50",
                    )}
                  >
                    {section.title}
                  </button>
                ))}
              </nav>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardContent className="space-y-8">
              {docTitle && (
                <div className="border-b border-border pb-4">
                  <p className="text-xs font-medium text-muted-foreground">策划案</p>
                  <h2 className="mt-1 text-xl font-semibold text-foreground">{docTitle}</h2>
                  {busy && (
                    <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {revising ? "正在按修改意见更新策划案…" : "正在重新生成…"}
                    </p>
                  )}
                </div>
              )}

              {sections.map((section) => (
                <section key={section.id} id={section.id} className="scroll-mt-24">
                  <h3 className="text-lg font-semibold text-foreground">{section.title}</h3>
                  <div className="mt-2">
                    {section.body ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                        {section.body}
                      </ReactMarkdown>
                    ) : (
                      <p className="text-sm text-muted-foreground">（本节暂无内容）</p>
                    )}
                  </div>
                </section>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {reviseOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !revising && setReviseOpen(false)}
          role="presentation"
        >
          <div
            className="mx-auto w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="plan-revise-title"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id="plan-revise-title" className="text-lg font-semibold text-foreground">
                对策划案提出修改
              </h3>
              <button
                type="button"
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                onClick={() => !revising && setReviseOpen(false)}
                aria-label="关闭"
                disabled={revising}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <Select
                label="修改板块"
                value={reviseSection}
                onChange={(event) => setReviseSection(event.target.value)}
                error={reviseError.section}
                disabled={revising}
              >
                {PLAN_SECTIONS.map((section) => (
                  <option key={section.id} value={section.title}>
                    {section.title}
                  </option>
                ))}
              </Select>

              <Textarea
                label="修改内容 / 方向"
                value={reviseInstruction}
                onChange={(event) => setReviseInstruction(event.target.value)}
                placeholder="用自然语言说明希望如何调整，例如：把应急预案增加停电场景，或压缩活动流程到 90 分钟。"
                className="min-h-40"
                error={reviseError.instruction}
                disabled={revising}
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setReviseOpen(false)}
                disabled={revising}
              >
                取消
              </Button>
              <Button size="sm" onClick={handleReviseSubmit} disabled={revising}>
                {revising ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                提交修改
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
