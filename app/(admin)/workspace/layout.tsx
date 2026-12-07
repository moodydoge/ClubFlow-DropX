"use client";

import { ContextBar } from "@/components/workspace/context-bar";
import { ProjectProvider } from "@/components/workspace/project-store";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProjectProvider>
      <ContextBar />
      {children}
    </ProjectProvider>
  );
}
