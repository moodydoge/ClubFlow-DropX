"use client";

import { demoUser } from "@/config/site";
import { getInitials } from "@/lib/utils";
import { ShieldCheck } from "lucide-react";

/** Display-only identity chip; menu interactions are locked for the DropX demo. */
export function UserMenu() {
  return (
    <div className="relative ml-1">
      <div
        aria-label={`${demoUser.name} · ${demoUser.role}`}
        className="flex h-9 cursor-default select-none items-center gap-2 rounded-xl border border-border/80 bg-background px-1 shadow-card sm:px-2.5"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-teal-500 text-2xs font-bold text-white">
          {getInitials(demoUser.name)}
        </span>
        <span className="hidden text-left md:block">
          <span className="block text-xs font-semibold leading-none">{demoUser.name}</span>
          <span className="mt-0.5 flex items-center gap-1 text-2xs text-muted-foreground">
            <ShieldCheck className="h-3 w-3 text-success" />
            {demoUser.role}
          </span>
        </span>
      </div>
    </div>
  );
}
