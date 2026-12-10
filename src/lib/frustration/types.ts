/**
 * Client frustration signals, sent through `activity.track` (server:
 * services/activity/frustration-signal.ts — keep these lists identical).
 *
 * Privacy: never text content, input values, answers or speech. A target is
 * described by tag, ARIA role, `data-testid`, a fixed aria-label category and
 * a tag/role/testid chain; a route by its pattern (`/workspace/[id]`), never
 * the raw URL.
 */

export const FRUSTRATION_EVENTS = [
  "frustration.rage_click",
  "frustration.dead_click",
  "frustration.js_error",
  "frustration.slow_wait",
  "frustration.back_bounce",
  "frustration.overflow_seen",
] as const;
export type FrustrationEvent = (typeof FRUSTRATION_EVENTS)[number];

export const ARIA_CATEGORIES = [
  "none",
  "close",
  "back",
  "next",
  "menu",
  "open",
  "submit",
  "delete",
  "add",
  "edit",
  "play",
  "search",
  "settings",
  "share",
  "more",
  "other",
] as const;
export type AriaCategory = (typeof ARIA_CATEGORIES)[number];

export const ERROR_SOURCES = ["error", "rejection", "boundary"] as const;
export type ErrorSource = (typeof ERROR_SOURCES)[number];

/** `data-wait` values on the shared wait screens; any other `aria-busy` region is "busy". */
export const WAIT_KINDS = ["session", "screen", "boot", "route", "busy"] as const;
export type WaitKind = (typeof WAIT_KINDS)[number];

/** A target described without any of its text. */
export interface TargetHint {
  tag?: string;
  role?: string;
  testid?: string;
  aria?: AriaCategory;
  selector?: string;
}

export interface FrustrationProps extends TargetHint {
  route?: string;
  viewportWidth?: number;
  viewportHeight?: number;
  touch?: boolean;
  clicks?: number;
  errorSource?: ErrorSource;
  msgHash?: string;
  msg?: string;
  wait?: WaitKind;
  durationMs?: number;
  overflowX?: number;
  overflowY?: number;
  pageScroll?: boolean;
}

/** Tunables (the thresholds the founder asked for). */
export const LIMITS = {
  rageClicks: 3,
  rageWindowMs: 1_000,
  rageRadiusPx: 30,
  deadClickWindowMs: 1_000,
  slowWaitMs: 20_000,
  backBounceMs: 5_000,
  overflowMinPx: 24,
  pageScrollMinPx: 8,
  /** At most one event per signal type per route in this window. */
  throttleMs: 10_000,
  /** Safety cap per page load, whatever happens. */
  maxEventsPerPage: 60,
  /** overflow_seen: events per browser session, and the share of sessions that measure at all. */
  overflowPerSession: 5,
  overflowSampleRate: 0.25,
  flushDelayMs: 5_000,
  maxBatch: 10,
} as const;
