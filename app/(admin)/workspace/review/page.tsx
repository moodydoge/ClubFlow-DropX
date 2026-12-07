"use client";

import { PageHeader } from "@/components/layout/page-header";
import { AdvancedTable } from "@/components/ui/advanced-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FreshnessChips } from "@/components/workspace/freshness-chips";
import { useProjectStore } from "@/components/workspace/project-store";
import { api } from "@/lib/api";
import {
  CheckCircle2,
  Copy,
  Loader2,
  Newspaper,
  Plus,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";

type ExpenseStatus = "已整理" | "待确认" | "有出入";

type ExpenseRow = {
  id: string;
  name_qty: string;
  amount: string;
  owner: string;
  notes: string;
  status: ExpenseStatus;
  source?: "manual" | "plan";
};

const STATUS_VARIANT: Record<ExpenseStatus, "success" | "warning" | "destructive"> = {
  已整理: "success",
  待确认: "warning",
  有出入: "destructive",
};

const markdownComponents = {
  h1: ({ children }: { children?: React.ReactNode }) => (
    <h1 className="mb-3 text-xl font-semibold text-foreground">{children}</h1>
  ),
  h2: ({ children }: { children?: React.ReactNode }) => (
    <h2 className="mb-2 mt-5 text-base font-semibold text-foreground">{children}</h2>
  ),
  h3: ({ children }: { children?: React.ReactNode }) => (
    <h3 className="mb-2 mt-4 text-sm font-semibold text-foreground">{children}</h3>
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
};

const emptyExpenseForm = {
  name_qty: "",
  amount: "",
  owner: "（待补充）",
  notes: "",
  status: "待确认" as ExpenseStatus,
};

export default function ReviewPage() {
  const router = useRouter();
  const { project, loading, setProject } = useProjectStore();

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [summaryGenerating, setSummaryGenerating] = useState(false);
  const [summarySaving, setSummarySaving] = useState(false);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);
  const [expenseBusy, setExpenseBusy] = useState(false);

  const [feedbackDraft, setFeedbackDraft] = useState<{
    key: string;
    actual_attendees: string;
    anonymous_summary: string;
    problems: string;
    suggestions: string;
  } | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);

  const expenses: ExpenseRow[] = useMemo(
    () =>
      (project?.expense_items ?? []).map((item) => ({
        id: item.id,
        name_qty: item.name_qty,
        amount: String(item.amount),
        owner: item.owner?.trim() || "（待补充）",
        notes: item.notes ?? "",
        status: item.status,
        source: item.source,
      })),
    [project?.expense_items],
  );

  const summaryDone = Boolean(project?.publicity?.summary_article?.trim());
  const reportMarkdown = project?.retrospective?.report_markdown?.trim() || "";
  const feedbackKey = project ? `${project.id}:${project.updated_at ?? ""}` : "";
  const feedbackForm =
    feedbackDraft && feedbackDraft.key === feedbackKey
      ? feedbackDraft
      : {
          key: feedbackKey,
          actual_attendees:
            project?.feedback?.actual_attendees != null
              ? String(project.feedback.actual_attendees)
              : "",
          anonymous_summary: project?.feedback?.anonymous_summary ?? "",
          problems: project?.feedback?.problems ?? "",
          suggestions: project?.feedback?.suggestions ?? "",
        };

  function patchFeedback(
    patch: Partial<{
      actual_attendees: string;
      anonymous_summary: string;
      problems: string;
      suggestions: string;
    }>,
  ) {
    setFeedbackDraft({ ...feedbackForm, ...patch, key: feedbackKey });
  }

  function openSummary() {
    if (!project) {
      toast.error("请先选择活动");
      return;
    }
    setSummaryDraft(project.publicity?.summary_article ?? "");
    setSummaryOpen(true);
  }

  async function handleGenerateSummary() {
    if (!project) return;
    setSummaryGenerating(true);
    try {
      const updated = await api.generatePublicity(project.id, "summary_article");
      setProject(updated);
      setSummaryDraft(updated.publicity?.summary_article ?? "");
      toast.success("总结推文已生成");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成失败");
    } finally {
      setSummaryGenerating(false);
    }
  }

  async function handleSaveSummary() {
    if (!project) return;
    const text = summaryDraft.trim();
    if (!text) {
      toast.error("文案不能为空");
      return;
    }
    setSummarySaving(true);
    try {
      const updated = await api.savePublicityCopy(project.id, {
        channel: "summary_article",
        text,
      });
      setProject(updated);
      toast.success("已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSummarySaving(false);
    }
  }

  async function handleCopySummary() {
    const text = summaryDraft.trim();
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

  function openCreateExpense() {
    setEditingExpenseId(null);
    setExpenseForm(emptyExpenseForm);
    setExpenseModalOpen(true);
  }

  function openEditExpense(row: ExpenseRow) {
    setEditingExpenseId(row.id);
    setExpenseForm({
      name_qty: row.name_qty,
      amount: row.amount,
      owner: row.owner || "（待补充）",
      notes: row.notes,
      status: row.status,
    });
    setExpenseModalOpen(true);
  }

  async function handleImportExpenses() {
    if (!project) return;
    setExpenseBusy(true);
    try {
      const updated = await api.importExpenses(project.id);
      setProject(updated);
      toast.success("已从策划案导入报销条目");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导入失败");
    } finally {
      setExpenseBusy(false);
    }
  }

  async function handleExpenseSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!project) return;
    if (!expenseForm.name_qty.trim() || !expenseForm.amount.trim()) {
      toast.error("请填写名称与数量、金额");
      return;
    }
    setExpenseBusy(true);
    try {
      const body = {
        name_qty: expenseForm.name_qty.trim(),
        amount: expenseForm.amount.trim(),
        owner: expenseForm.owner.trim() || "（待补充）",
        notes: expenseForm.notes.trim(),
        status: expenseForm.status,
      };
      const updated = editingExpenseId
        ? await api.updateExpense(project.id, editingExpenseId, body)
        : await api.createExpense(project.id, body);
      setProject(updated);
      setExpenseModalOpen(false);
      toast.success(editingExpenseId ? "条目已更新" : "条目已添加");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setExpenseBusy(false);
    }
  }

  async function handleExpenseDelete() {
    if (!project || !editingExpenseId) return;
    setExpenseBusy(true);
    try {
      const updated = await api.deleteExpense(project.id, editingExpenseId);
      setProject(updated);
      setExpenseModalOpen(false);
      toast.success("条目已删除");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setExpenseBusy(false);
    }
  }

  async function handleSaveFeedback() {
    if (!project) return;
    setFeedbackBusy(true);
    try {
      const updated = await api.saveFeedback(project.id, {
        actual_attendees:
          feedbackForm.actual_attendees === "" ? null : Number(feedbackForm.actual_attendees),
        responses: project.feedback?.responses ?? 0,
        average_rating: project.feedback?.average_rating ?? null,
        actual_spend: project.feedback?.actual_spend ?? null,
        anonymous_summary: feedbackForm.anonymous_summary,
        completion: project.feedback?.completion ?? "",
        problems: feedbackForm.problems,
        suggestions: feedbackForm.suggestions,
        is_test_data: project.feedback?.is_test_data ?? true,
      });
      setProject(updated);
      toast.success("反馈已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setFeedbackBusy(false);
    }
  }

  async function handleRunReview() {
    if (!project) return;
    setReviewBusy(true);
    try {
      const updated = await api.runReview(project.id);
      setProject(updated);
      toast.success("复盘报告已生成");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "复盘失败");
    } finally {
      setReviewBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="活动复盘"
        description="生成总结推文、整理报销汇总，录入活动反馈后运行复盘 Agent 产出报告。"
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
        <>
          <button
            type="button"
            onClick={openSummary}
            className="group relative w-full overflow-hidden rounded-xl text-left shadow-card outline-none transition-shadow hover:shadow-dropdown focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <div className="relative flex min-h-40 items-center justify-between gap-4 bg-gradient-to-br from-info/35 to-info/10 p-5 transition-transform duration-300 group-hover:scale-[1.01] sm:min-h-44 sm:p-6">
              {summaryDone ? (
                <CheckCircle2
                  className="absolute right-4 top-4 h-6 w-6 text-success sm:right-5 sm:top-5"
                  aria-label="已完成"
                />
              ) : null}
              <div className="flex items-center gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-info text-white">
                  <Newspaper className="h-5 w-5" aria-hidden />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-foreground">总结推文</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    基于策划案与反馈，一键生成活动回顾型公众号推文
                  </p>
                </div>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 translate-y-full bg-gradient-to-t from-black/70 to-transparent transition-transform duration-300 group-hover:translate-y-0" />
          </button>

          <AdvancedTable<ExpenseRow>
            title="报销汇总"
            description="可从策划案「七、经费预算及物资」一键导入，也可手动添加；点击行编辑状态。"
            searchable
            searchPlaceholder="搜索名称、负责人…"
            emptyMessage="暂无报销条目"
            pageSize={8}
            actions={
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleImportExpenses()}
                  disabled={expenseBusy}
                >
                  <Upload className="h-4 w-4" />
                  从策划案导入
                </Button>
                <Button type="button" size="sm" onClick={openCreateExpense} disabled={expenseBusy}>
                  <Plus className="h-4 w-4" />
                  添加条目
                </Button>
              </div>
            }
            columns={[
              { key: "name_qty", header: "名称与数量", sortable: true },
              {
                key: "amount",
                header: "金额",
                sortable: true,
                sortValue: (row) => Number(String(row.amount).replace(/,/g, "")),
                cell: (row) => `¥ ${row.amount}`,
              },
              { key: "owner", header: "负责人", sortable: true },
              {
                key: "notes",
                header: "备注",
                sortable: true,
                cell: (row) => row.notes || "—",
              },
              {
                key: "status",
                header: "状态",
                sortable: true,
                cell: (row) => (
                  <Badge variant={STATUS_VARIANT[row.status]}>{row.status}</Badge>
                ),
              },
            ]}
            data={expenses}
            onRowClick={openEditExpense}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>活动反馈</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  label="实际参与人数"
                  type="number"
                  min={0}
                  value={feedbackForm.actual_attendees}
                  onChange={(e) => patchFeedback({ actual_attendees: e.target.value })}
                  disabled={feedbackBusy || reviewBusy}
                />
                <Textarea
                  label="反馈摘要"
                  value={feedbackForm.anonymous_summary}
                  onChange={(e) => patchFeedback({ anonymous_summary: e.target.value })}
                  className="min-h-24"
                  disabled={feedbackBusy || reviewBusy}
                />
                <Textarea
                  label="出现的问题"
                  value={feedbackForm.problems}
                  onChange={(e) => patchFeedback({ problems: e.target.value })}
                  className="min-h-24"
                  disabled={feedbackBusy || reviewBusy}
                />
                <Textarea
                  label="复盘建议"
                  value={feedbackForm.suggestions}
                  onChange={(e) => patchFeedback({ suggestions: e.target.value })}
                  className="min-h-24"
                  disabled={feedbackBusy || reviewBusy}
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    onClick={() => void handleSaveFeedback()}
                    disabled={feedbackBusy || reviewBusy}
                    isLoading={feedbackBusy}
                  >
                    保存反馈
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleRunReview()}
                    disabled={feedbackBusy || reviewBusy}
                    isLoading={reviewBusy}
                  >
                    {!reviewBusy ? <Sparkles className="h-4 w-4" /> : null}
                    运行复盘 Agent
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>活动复盘报告.md</CardTitle>
              </CardHeader>
              <CardContent>
                {!reportMarkdown ? (
                  <p className="text-sm text-muted-foreground">
                    尚未生成复盘报告。请先保存反馈，再点击「运行复盘 Agent」。
                  </p>
                ) : (
                  <div className="max-h-[34rem] overflow-y-auto pr-1">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                      {reportMarkdown}
                    </ReactMarkdown>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {summaryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !summaryGenerating && !summarySaving && setSummaryOpen(false)}
          role="presentation"
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-border bg-card p-5 shadow-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="summary-modal-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="summary-modal-title" className="text-base font-semibold">
                  总结推文
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  生成活动回顾型公众号文案，可继续人工润色后保存。
                </p>
              </div>
              <button
                type="button"
                onClick={() => !summaryGenerating && !summarySaving && setSummaryOpen(false)}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="关闭"
                disabled={summaryGenerating || summarySaving}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => void handleGenerateSummary()}
                disabled={summaryGenerating || summarySaving}
                isLoading={summaryGenerating}
              >
                {!summaryGenerating ? <Sparkles className="h-4 w-4" /> : null}
                一键生成
              </Button>
              <span className="text-2xs text-muted-foreground">
                调用宣传运营 Agent（DeepSeek · 回顾型）
              </span>
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
              <Textarea
                label="总结推文文案"
                value={summaryDraft}
                onChange={(e) => setSummaryDraft(e.target.value)}
                placeholder="点击「一键生成」后，总结推文将出现在这里。"
                className="min-h-64 font-mono text-sm"
                disabled={summaryGenerating || summarySaving}
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleCopySummary()}
                disabled={summaryGenerating || summarySaving || !summaryDraft.trim()}
              >
                <Copy className="h-4 w-4" />
                复制
              </Button>
              <Button
                type="button"
                variant="success"
                onClick={() => void handleSaveSummary()}
                disabled={summaryGenerating || summarySaving || !summaryDraft.trim()}
                isLoading={summarySaving}
              >
                保存
              </Button>
            </div>
          </div>
        </div>
      )}

      {expenseModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !expenseBusy && setExpenseModalOpen(false)}
          role="presentation"
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-modal-title"
          >
            <div className="flex items-center justify-between">
              <h3 id="expense-modal-title" className="text-base font-semibold">
                {editingExpenseId ? "编辑报销条目" : "添加报销条目"}
              </h3>
              <button
                type="button"
                onClick={() => !expenseBusy && setExpenseModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="关闭"
                disabled={expenseBusy}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleExpenseSubmit(e)} className="mt-4 space-y-4">
              <Input
                label="名称与数量"
                value={expenseForm.name_qty}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, name_qty: e.target.value }))}
                placeholder="例如：矿泉水 × 24 瓶"
                required
                disabled={expenseBusy}
              />
              <Input
                label="金额（元）"
                value={expenseForm.amount}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder="例如：48.00"
                required
                disabled={expenseBusy}
              />
              <Input
                label="负责人"
                value={expenseForm.owner}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, owner: e.target.value }))}
                placeholder="例如：后勤组"
                disabled={expenseBusy}
              />
              <Textarea
                label="备注"
                value={expenseForm.notes}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="例如：需人工核实单价 / 可借用"
                className="min-h-20"
                disabled={expenseBusy}
              />
              <Select
                label="状态"
                value={expenseForm.status}
                onChange={(e) =>
                  setExpenseForm((prev) => ({
                    ...prev,
                    status: e.target.value as ExpenseStatus,
                  }))
                }
                disabled={expenseBusy}
              >
                <option value="已整理">已整理</option>
                <option value="待确认">待确认</option>
                <option value="有出入">有出入</option>
              </Select>

              <div className="flex items-center justify-between gap-2 pt-1">
                {editingExpenseId ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => void handleExpenseDelete()}
                    disabled={expenseBusy}
                  >
                    删除
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setExpenseModalOpen(false)}
                    disabled={expenseBusy}
                  >
                    取消
                  </Button>
                  <Button type="submit" size="sm" disabled={expenseBusy} isLoading={expenseBusy}>
                    {editingExpenseId ? "保存" : "添加"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {(expenseBusy || reviewBusy) && (
        <div className="pointer-events-none fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-2xs text-muted-foreground shadow-dropdown">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          处理中…
        </div>
      )}
    </div>
  );
}
