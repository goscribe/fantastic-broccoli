"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * "Plan my weeks for me" (StudyPlan.autoPlan). Off by default: the week holds only the study times the student
 * adds. In English like the planner screens it sits on (the week setup and the timetable).
 */
export function PlanSwitch({ on, onChange, disabled = false, className }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean; className?: string }) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-help`}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn("flex w-full items-start gap-3 rounded-xl border border-border bg-card px-3.5 py-3 text-left hover:border-border-strong disabled:opacity-60", className)}
    >
      <span className="min-w-0 flex-1">
        <span id={`${id}-label`} className="block text-[14px] font-semibold">Plan my weeks for me</span>
        <span id={`${id}-help`} className="mt-0.5 block text-[12.5px] leading-snug text-muted-foreground">
          Scribe puts study times in your free slots. You can move or remove any of them.
        </span>
      </span>
      <span aria-hidden className={cn("relative mt-0.5 inline-flex h-6 w-10 shrink-0 rounded-full transition-colors", on ? "bg-accent" : "bg-border-strong")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform", on ? "translate-x-[18px]" : "translate-x-0.5")} />
      </span>
    </button>
  );
}
