"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { JsonBlock } from "@/components/admin/admin-ui";
import { adminApi } from "@/lib/api/admin";
import { traceStepDetail, traceStepLabel, traceStepMeta, traceStepOutput, type TraceStep } from "@/lib/generation-trace";
import { formatRelativeDate } from "@/lib/utils";

/** How a session was written, step by step, so a bad quiz can be explained. */
export function GenerationTrace({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "generation-traces", sessionId],
    queryFn: () => adminApi.getGenerationTraces(sessionId),
    enabled: open,
  });

  return (
    <details
      className="rounded-lg border border-border bg-card p-3"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-[13px] font-medium">
        How this session was written
      </summary>
      <div className="mt-3 space-y-5">
        {isLoading && <Skeleton className="h-16 w-full" />}
        {error && (
          <p className="text-sm text-rose">Could not load how this session was written.</p>
        )}
        {data?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nothing is saved for this session. Steps are kept for 30 days, and
            only for sessions written since 28 December 2026.
          </p>
        )}
        {data?.map((attempt) => (
          <section key={attempt.id}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={attempt.failed ? "warning" : "muted"}>
                {attempt.failed ? "Failed" : "Ready"}
              </Badge>
              <p className="text-[12px] text-muted-foreground">
                {formatRelativeDate(attempt.createdAt)}, took{" "}
                {(attempt.durationMs / 1000).toFixed(1)} s
              </p>
            </div>
            {attempt.error && (
              <p className="mt-1 text-[12px] text-rose">{attempt.error}</p>
            )}
            <ol className="mt-2 divide-y divide-border">
              {attempt.steps.map((step, index) => (
                <Step key={index} step={step} />
              ))}
            </ol>
            {attempt.leftOut > 0 && (
              <p className="mt-2 text-[12px] text-muted-foreground">
                {attempt.leftOut} more {attempt.leftOut === 1 ? "step" : "steps"} not saved (size limit).
              </p>
            )}
          </section>
        ))}
      </div>
    </details>
  );
}

function Step({ step }: { step: TraceStep }) {
  const meta = traceStepMeta(step);
  const detail = traceStepDetail(step);
  const output = traceStepOutput(step);
  return (
    <li className="space-y-1.5 py-2.5">
      <p className="text-[13px] font-medium">{traceStepLabel(step.step)}</p>
      {meta && <p className="text-[12px] text-muted-foreground">{meta}</p>}
      {typeof step.thinking === "string" && (
        <p className="whitespace-pre-line text-[13px]">
          <span className="text-muted-foreground">Thinking (summary): </span>
          {step.thinking.replace(/\*\*/g, "")}
        </p>
      )}
      {detail != null && <JsonBlock value={detail} />}
      {output != null && (
        <details>
          <summary className="cursor-pointer text-[12px] text-accent">What it wrote</summary>
          <div className="mt-2">
            <JsonBlock value={output} />
          </div>
        </details>
      )}
    </li>
  );
}
