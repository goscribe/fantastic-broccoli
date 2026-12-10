import type { Finding, OverflowRule } from "./detect";

/**
 * Intentional overflow the audit should not fail on. Every entry says why.
 * Match is by rule plus a substring of the element description (and
 * optionally the clipping container, route and viewport).
 */
export interface AllowEntry {
  rule: OverflowRule;
  target: string;
  by?: string;
  route?: string;
  viewport?: string;
  reason: string;
}

export const ALLOW: AllowEntry[] = [];

export function allowed(route: string, viewport: string, f: Finding): AllowEntry | undefined {
  return ALLOW.find(
    (a) =>
      a.rule === f.rule &&
      f.target.includes(a.target) &&
      (!a.by || (f.by ?? "").includes(a.by)) &&
      (!a.route || a.route === route) &&
      (!a.viewport || a.viewport === viewport),
  );
}
