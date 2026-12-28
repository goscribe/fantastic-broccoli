/** Words for the steps of a generation trace (server: src/lib/ai/generation-trace.ts). Admin only. */

export interface TraceStep {
  at: number;
  from: "server" | "backend";
  kind: "call" | "check";
  step: string;
  [field: string]: unknown;
}

const LABELS: Record<string, string> = {
  material: "Material it was written from",
  study_plan: "Planned the session",
  activity_content: "Wrote the questions or activity",
  quick_start_check: "Checked each question is about the material",
  coherence_revisions: "Checked the whole session",
  "question one": "Wrote question 1 early",
  "no early question one": "Question 1 was not shown early",
  "activity written again": "Sent back to be written again",
  "quick 5 questions flagged, writing again": "Questions flagged, written again",
  "quick 5 questions flagged after the rewrite": "Still flagged after the rewrite",
  "answers worked out again": "Worked out the answers again",
  verifier: "Fixed or dropped by the checker",
  "server checks": "Final checks",
  "plan attempt failed": "This attempt failed",
  failed: "Failed",
};

export const traceStepLabel = (step: string): string => {
  const known = LABELS[step];
  if (known) return known;
  const text = step.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const SHOWN_APART = new Set(["at", "from", "kind", "step", "model", "effort", "ms", "promptTokens", "completionTokens", "thinkingTokens", "thinking", "output"]);

const parsed = (value: unknown): unknown => {
  if (typeof value !== "string" || !/^\s*[[{]/.test(value)) return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const isEmpty = (value: unknown): boolean =>
  value == null || value === "" || (Array.isArray(value) && value.length === 0) || (typeof value === "object" && !Array.isArray(value) && Object.keys(value as object).length === 0);

/** What a step found, without the fields shown on their own and the empty ones; null when there is nothing. */
export function traceStepDetail(step: TraceStep): unknown {
  const rest = Object.entries(step)
    .filter(([key]) => !SHOWN_APART.has(key))
    .map(([key, value]) => [key, parsed(value)] as const)
    .filter(([, value]) => !isEmpty(value));
  if (rest.length === 0) return null;
  return rest.length === 1 && rest[0]![0] === "detail" ? rest[0]![1] : Object.fromEntries(rest);
}

/** What the model wrote: formatted when it is JSON (a long reply is cut, so it may not be). */
export const traceStepOutput = (step: TraceStep): unknown => parsed(step.output);

/** "gpt-6-luna, low effort, 10.8 s, 1,467 tokens (50 thinking)" */
export function traceStepMeta(step: TraceStep): string {
  const count = (v: unknown) => (typeof v === "number" ? v : null);
  const written = count(step.completionTokens);
  const thinking = count(step.thinkingTokens);
  const ms = count(step.ms);
  return [
    typeof step.model === "string" ? step.model : null,
    typeof step.effort === "string" ? `${step.effort} effort` : null,
    ms != null ? `${(ms / 1000).toFixed(1)} s` : null,
    written != null ? `${written.toLocaleString("en-US")} tokens${thinking ? ` (${thinking.toLocaleString("en-US")} thinking)` : ""}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
