"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";

const SECTIONS = [
  { id: "introduction", title: "Introduction" },
  { id: "getting-started", title: "Getting Started" },
  { id: "configuration", title: "Configuration" },
  { id: "advanced", title: "Advanced" },
  { id: "api-reference", title: "API Reference" },
] as const;

const COPY: Record<(typeof SECTIONS)[number]["id"], string> = {
  introduction:
    "Scrollspy tracks the scroll position and highlights the corresponding navigation link. As you scroll through sections, the active nav item updates automatically.",
  "getting-started":
    "Set up scrollspy by assigning IDs to your content sections and configuring the navigation to observe scroll events. The component uses IntersectionObserver for performance.",
  configuration:
    "Configure offset, threshold, and smooth scrolling behavior. Customize the active class and transition effects to match your design system.",
  advanced:
    "Advanced patterns include nested scrollspy, dynamic sections, and integration with routing for single-page applications.",
  "api-reference":
    "Full API documentation including props, events, methods, and TypeScript interfaces for the scrollspy component.",
};

export function ScrollspyView() {
  const [activeId, setActiveId] = useState<string>(SECTIONS[0].id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) setActiveId(visible[0].target.id);
      },
      { root: null, rootMargin: "-18% 0px -62% 0px", threshold: [0.1, 0.35, 0.6] },
    );
    SECTIONS.forEach((section) => {
      const node = document.getElementById(section.id);
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scrollspy"
        description="Automatically highlight navigation based on scroll position."
      />

      <div className="grid gap-6 lg:grid-cols-4">
        <Card className="h-fit lg:sticky lg:top-20 lg:col-span-1">
          <CardContent>
            <nav className="space-y-1" aria-label="Scrollspy navigation">
              {SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => {
                    document.getElementById(section.id)?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                    setActiveId(section.id);
                  }}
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
            {SECTIONS.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-24">
                <h3 className="text-lg font-semibold">{section.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{COPY[section.id]}</p>
              </section>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
