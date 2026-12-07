"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/textarea";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CheckCircle2, Copy, ImageIcon, Loader2, MessagesSquare, Newspaper, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

type PublicityChannel = "group_notice" | "poster_prompt" | "article";

type ThemeTone = {
  key: string;
  surface: string;
  accent: string;
};

const THEME_TONES: ThemeTone[] = [
  { key: "primary", surface: "from-primary/35 to-primary/10", accent: "bg-primary" },
  { key: "success", surface: "from-success/35 to-success/10", accent: "bg-success" },
  { key: "warning", surface: "from-warning/35 to-warning/10", accent: "bg-warning" },
  { key: "info", surface: "from-info/35 to-info/10", accent: "bg-info" },
  { key: "chart-2", surface: "from-[var(--chart-2)]/35 to-[var(--chart-2)]/10", accent: "bg-[var(--chart-2)]" },
  { key: "chart-5", surface: "from-[var(--chart-5)]/35 to-[var(--chart-5)]/10", accent: "bg-[var(--chart-5)]" },
];

const CHANNELS: {
  id: PublicityChannel;
  title: string;
  description: string;
  field: "recruitment" | "poster_prompt" | "announcement";
  icon: typeof MessagesSquare;
  placeholder: string;
}[] = [
  {
    id: "group_notice",
    title: "群聊通知",
    description: "适合微信群 / QQ 群直接发布的活动通知",
    field: "recruitment",
    icon: MessagesSquare,
    placeholder: "点击「一键生成」后，群聊通知文案将出现在这里，可继续人工润色。",
  },
  {
    id: "poster_prompt",
    title: "海报设计",
    description: "生成可提交给生图 AI 的海报提示词",
    field: "poster_prompt",
    icon: ImageIcon,
    placeholder: "点击「一键生成」后，海报提示词将出现在这里，可继续人工调整。",
  },
  {
    id: "article",
    title: "活动推文",
    description: "微信公众号活动预告 / 推文正文",
    field: "announcement",
    icon: Newspaper,
    placeholder: "点击「一键生成」后，活动推文将出现在这里，可继续人工编辑。",
  },
];

function shuffleTones(seed: string): ThemeTone[] {
  const pool = [...THEME_TONES];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

function readChannelText(
  publicity: { recruitment?: string; poster_prompt?: string; announcement?: string } | null | undefined,
  channel: PublicityChannel,
) {
  if (!publicity) return "";
  if (channel === "group_notice") return publicity.recruitment ?? "";
  if (channel === "poster_prompt") return publicity.poster_prompt ?? "";
  return publicity.announcement ?? "";
}

export default function PublicityPage() {
  const router = useRouter();
  const { project, loading, setProject } = useProjectStore();
  const [active, setActive] = useState<PublicityChannel | null>(null);
  const [draft, setDraft] = useState("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  const tones = useMemo(
    () => shuffleTones(project?.id ?? "eventflow-publicity"),
    [project?.id],
  );

  const activeMeta = CHANNELS.find((item) => item.id === active) ?? null;

  function openChannel(channel: PublicityChannel) {
    if (!project) {
      toast.error("请先选择活动");
      return;
    }
    setActive(channel);
    setDraft(readChannelText(project.publicity, channel));
  }

  async function handleGenerate() {
    if (!project || !active) return;
    setGenerating(true);
    try {
      const updated = await api.generatePublicity(project.id, active);
      setProject(updated);
      setDraft(readChannelText(updated.publicity, active));
      toast.success("已生成，可继续编辑后保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成失败");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave() {
    if (!project || !active) return;
    const text = draft.trim();
    if (!text) {
      toast.error("文案不能为空");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.savePublicityCopy(project.id, { channel: active, text });
      setProject(updated);
      toast.success("已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    const text = draft.trim();
    if (!text) {
      toast.error("暂无内容可复制");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制到剪贴板");
    } catch {
      toast.error("复制失败，请手动选择文本");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="宣传运营"
        description="基于策划案一键生成群聊通知、海报提示词与活动推文，支持人工润色后保存。"
        actions={<FreshnessChips />}
      />

      {!loading && !project && (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              title="尚未选择活动"
              description="请先在顶部选择活动，或前往「新建活动」。"
              action={{ label: "新建活动", onClick: () => router.push("/workspace/new") }}
            />
          </CardContent>
        </Card>
      )}

      {project && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {CHANNELS.map((channel, index) => {
            const Icon = channel.icon;
            const tone = tones[index % tones.length];
            const done = Boolean(readChannelText(project.publicity, channel.id).trim());
            return (
              <button
                key={channel.id}
                type="button"
                onClick={() => openChannel(channel.id)}
                className="group relative overflow-hidden rounded-xl text-left shadow-card outline-none transition-shadow hover:shadow-dropdown focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <div
                  className={cn(
                    "relative flex h-56 flex-col justify-between bg-gradient-to-br p-5 transition-transform duration-300 group-hover:scale-[1.02]",
                    tone.surface,
                  )}
                >
                  {done ? (
                    <CheckCircle2
                      className="absolute right-4 top-4 h-6 w-6 text-success"
                      aria-label="已完成"
                    />
                  ) : null}
                  <div className={cn("flex h-11 w-11 items-center justify-center rounded-lg text-white", tone.accent)}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">{channel.title}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{channel.description}</p>
                  </div>
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 translate-y-full bg-gradient-to-t from-black/70 to-transparent transition-transform duration-300 group-hover:translate-y-0" />
              </button>
            );
          })}
        </div>
      )}

      {active && activeMeta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !generating && !saving && setActive(null)}
          role="presentation"
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-border bg-card p-5 shadow-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="publicity-modal-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="publicity-modal-title" className="text-base font-semibold">
                  {activeMeta.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{activeMeta.description}</p>
              </div>
              <button
                type="button"
                onClick={() => !generating && !saving && setActive(null)}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="关闭"
                disabled={generating || saving}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button type="button" onClick={handleGenerate} disabled={generating || saving} isLoading={generating}>
                {!generating ? <Sparkles className="h-4 w-4" /> : null}
                一键生成
              </Button>
              <span className="text-2xs text-muted-foreground">
                将依据当前策划案调用宣传运营 Agent（DeepSeek）
              </span>
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
              <Textarea
                label={
                  active === "poster_prompt"
                    ? "生图提示词"
                    : active === "article"
                      ? "推文文案"
                      : "群聊通知文案"
                }
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={activeMeta.placeholder}
                className="min-h-64 font-mono text-sm"
                disabled={generating || saving}
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleCopy}
                disabled={generating || saving || !draft.trim()}
              >
                <Copy className="h-4 w-4" />
                复制
              </Button>
              <Button
                type="button"
                variant="success"
                onClick={handleSave}
                disabled={generating || saving || !draft.trim()}
                isLoading={saving}
              >
                保存
              </Button>
            </div>

            {(generating || saving) && (
              <div className="mt-3 flex items-center gap-2 text-2xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {generating ? "正在生成，请稍候…" : "正在保存…"}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
