"use client";

import { selectActiveProject } from "@/components/workspace/project-store";
import { navigation } from "@/config/navigation";
import { api, type ProjectSummary } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  CalendarDays,
  FilePlus2,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

type SearchItem = {
  id: string;
  title: string;
  description: string;
  href: string;
  group: string;
  keywords: string[];
  projectId?: string;
  icon?: ReactNode;
};

const MODULE_KEYWORDS: Record<string, string[]> = {
  "/workspace": ["首页", "工作台", "home", "dashboard"],
  "/workspace/new": ["新建", "创建", "new", "活动"],
  "/workspace/overview": ["概览", "事实", "overview", "确认"],
  "/workspace/plan": ["策划", "方案", "plan", "markdown", "智能策划"],
  "/workspace/execution": ["执行", "日程", "流程", "日历", "execution", "schedule"],
  "/workspace/publicity": ["宣传", "推文", "海报", "群聊", "publicity", "文案"],
  "/workspace/review": ["复盘", "反馈", "报销", "报告", "review"],
};

function flattenModules(): SearchItem[] {
  return navigation.flatMap((group) =>
    group.items.map((item) => {
      const Icon = item.icon;
      return {
        id: `module:${item.href}`,
        title: item.title,
        description: group.label,
        href: item.href,
        group: "功能模块",
        keywords: [
          item.title,
          group.label,
          item.href,
          ...(MODULE_KEYWORDS[item.href] ?? []),
        ],
        icon: Icon ? <Icon className="h-4 w-4" /> : undefined,
      };
    }),
  );
}

function matchQuery(item: SearchItem, query: string) {
  if (!query) return true;
  const hay = [item.title, item.description, item.href, ...item.keywords]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

type CommandSearchProps = {
  open: boolean;
  sessionKey: number;
  onOpenChange: (open: boolean) => void;
};

export function CommandSearch({ open, sessionKey, onOpenChange }: CommandSearchProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-[12vh]">
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="关闭搜索"
        onClick={() => onOpenChange(false)}
      />
      <CommandSearchPanel key={sessionKey} onClose={() => onOpenChange(false)} />
    </div>
  );
}

function CommandSearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const modules = useMemo(() => flattenModules(), []);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    let cancelled = false;
    void api
      .listProjects()
      .then((list) => {
        if (!cancelled) setProjects(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setProjects([]);
          setLoadError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProjects(false);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, []);

  const results = useMemo(() => {
    const q = query.trim();
    const createItem: SearchItem = {
      id: "action:new",
      title: "新建活动",
      description: "创建活动事实，开启流水线",
      href: "/workspace/new",
      group: "快捷操作",
      keywords: ["新建", "创建", "new"],
      icon: <FilePlus2 className="h-4 w-4" />,
    };
    return [
      createItem,
      ...modules.filter((item) => item.href !== "/workspace/new"),
      ...projects.map((project) => ({
        id: `project:${project.id}`,
        title: project.name,
        description: "切换当前活动并打开概览",
        href: "/workspace/overview",
        group: "活动项目",
        keywords: [project.name, "活动", "项目", "project"],
        projectId: project.id,
        icon: <CalendarDays className="h-4 w-4" />,
      })),
    ].filter((item) => matchQuery(item, q));
  }, [modules, projects, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, SearchItem[]>();
    for (const item of results) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [results]);

  const flatResults = useMemo(() => grouped.flatMap(([, items]) => items), [grouped]);
  const safeIndex =
    flatResults.length === 0 ? 0 : Math.min(activeIndex, flatResults.length - 1);

  const runItem = useCallback(
    (item: SearchItem) => {
      if (item.projectId) selectActiveProject(item.projectId);
      onClose();
      router.push(item.href);
    },
    [onClose, router],
  );

  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(flatResults.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = flatResults[safeIndex];
      if (item) runItem(item);
    }
  };

  let runningIndex = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全局搜索"
      className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card shadow-modal"
    >
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onInputKeyDown}
          placeholder="搜索活动、策划、宣传、执行、复盘…"
          className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          aria-controls={listId}
          aria-autocomplete="list"
          role="combobox"
          aria-expanded
          aria-activedescendant={
            flatResults[safeIndex] ? `${listId}-${flatResults[safeIndex].id}` : undefined
          }
        />
        {loadingProjects && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <kbd className="hidden rounded-md border border-border bg-muted px-1.5 py-0.5 text-2xs font-semibold text-muted-foreground sm:inline">
          Esc
        </kbd>
        <button
          type="button"
          className="rounded-md p-1 text-muted-foreground hover:text-foreground sm:hidden"
          aria-label="关闭"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div id={listId} role="listbox" className="max-h-[min(420px,55vh)] overflow-y-auto p-2">
        {loadError && (
          <p className="px-2 py-2 text-xs text-destructive">活动列表加载失败：{loadError}</p>
        )}

        {flatResults.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            没有匹配结果。试试「策划」「复盘」或活动名称。
          </p>
        ) : (
          grouped.map(([group, items]) => (
            <div key={group} className="mb-2">
              <p className="px-2 py-1.5 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  runningIndex += 1;
                  const index = runningIndex;
                  const active = index === safeIndex;
                  return (
                    <li key={item.id}>
                      <button
                        id={`${listId}-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                          active
                            ? "bg-primary/10 text-foreground"
                            : "text-foreground hover:bg-accent",
                        )}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => runItem(item)}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/80",
                            active
                              ? "border-primary/30 bg-primary/10 text-primary"
                              : "bg-muted/40 text-muted-foreground",
                          )}
                        >
                          {item.icon ?? <Search className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{item.title}</span>
                          <span className="block truncate text-2xs text-muted-foreground">
                            {item.description}
                          </span>
                        </span>
                        <ArrowRight
                          className={cn(
                            "h-3.5 w-3.5 shrink-0 text-muted-foreground",
                            active ? "opacity-100" : "opacity-0",
                          )}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-2xs text-muted-foreground">
        <span>↑↓ 选择 · Enter 打开 · Esc 关闭</span>
        <span>{flatResults.length} 项</span>
      </div>
    </div>
  );
}
