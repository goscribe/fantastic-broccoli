import type { PreviewLogEntry, PreviewRoute } from "./mock-server";

export type { PreviewLogEntry };

/** Counts per route, for the admin page's "what the frame sent" card. */
export function summarizePreviewLog(log: PreviewLogEntry[]): Record<Exclude<PreviewRoute, "same-origin">, number> {
  const out = { mock: 0, dropped: 0, catalogue: 0, real: 0, blocked: 0 };
  for (const e of log) if (e.route !== "same-origin") out[e.route] += 1;
  return out;
}
