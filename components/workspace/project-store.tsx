"use client";

import { api, type ClubFlowProject, type ProjectSummary } from "@/lib/api";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type ProjectStore = {
  projects: ProjectSummary[];
  project: ClubFlowProject | null;
  projectId: string | null;
  apiConfigured: boolean;
  loading: boolean;
  error: string | null;
  setProjectId: (id: string | null) => void;
  setProject: (project: ClubFlowProject | null) => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<ProjectStore | null>(null);
export const ACTIVE_PROJECT_KEY = "eventflow.active_project";

/** Set active project for workspace pages (works even when Header is outside ProjectProvider). */
export function selectActiveProject(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(ACTIVE_PROJECT_KEY, id);
  else localStorage.removeItem(ACTIVE_PROJECT_KEY);
  window.dispatchEvent(new CustomEvent<string | null>("eventflow:set-project", { detail: id }));
}

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [project, setProject] = useState<ClubFlowProject | null>(null);
  const [projectId, setProjectIdState] = useState<string | null>(null);
  const [apiConfigured, setApiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booted, setBooted] = useState(false);

  const setProjectId = useCallback((id: string | null) => {
    setProjectIdState(id);
    if (typeof window !== "undefined") {
      if (id) localStorage.setItem(ACTIVE_PROJECT_KEY, id);
      else localStorage.removeItem(ACTIVE_PROJECT_KEY);
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [health, list] = await Promise.all([api.health(), api.listProjects()]);
      setApiConfigured(health.api_configured);
      setProjects(list);

      const preferred =
        (typeof window !== "undefined" ? localStorage.getItem(ACTIVE_PROJECT_KEY) : null) ??
        list[0]?.id ??
        null;
      const nextId = preferred && list.some((item) => item.id === preferred) ? preferred : null;

      setProjectIdState(nextId);
      if (nextId) {
        localStorage.setItem(ACTIVE_PROJECT_KEY, nextId);
        setProject(await api.getProject(nextId));
      } else {
        setProject(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setBooted(true);
    }
  }, []);

  useEffect(() => {
    // Initial hydrate from API + localStorage preferred project.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- bootstrapping store
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onSetProject = (event: Event) => {
      const id = (event as CustomEvent<string | null>).detail ?? null;
      setProjectId(id);
    };
    window.addEventListener("eventflow:set-project", onSetProject);
    return () => window.removeEventListener("eventflow:set-project", onSetProject);
  }, [setProjectId]);

  useEffect(() => {
    if (!booted) return;
    if (!projectId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear when selection emptied
      setProject(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const full = await api.getProject(projectId);
        if (!cancelled) {
          setProject(full);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, booted]);

  const value = useMemo(
    () => ({
      projects,
      project,
      projectId,
      apiConfigured,
      loading,
      error,
      setProjectId,
      setProject,
      refresh,
    }),
    [projects, project, projectId, apiConfigured, loading, error, setProjectId, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProjectStore() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useProjectStore must be used within ProjectProvider");
  return value;
}
