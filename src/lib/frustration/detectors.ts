/**
 * The pure parts of the frustration signals: deciding what is a rage click,
 * a dead click, a long wait, a quick back or clipped content, and reducing
 * what is sent to something that holds no text. No DOM or framework imports,
 * so each can be unit-tested with fake timers.
 */
import { LIMITS, type AriaCategory, type FrustrationEvent, type WaitKind, WAIT_KINDS } from "./types";

// ── Rage clicks ──────────────────────────────────────────────────────

export interface ClickPoint {
  t: number;
  x: number;
  y: number;
}

/**
 * Rage clicks: `minClicks` or more within `windowMs`, all inside `radiusPx` of
 * the latest one. `add` returns the burst size when a burst completes (and
 * starts over, so one burst reports once), else null.
 */
export class RageClickDetector {
  private clicks: ClickPoint[] = [];
  private readonly minClicks: number;
  private readonly windowMs: number;
  private readonly radiusPx: number;

  constructor(minClicks: number = LIMITS.rageClicks, windowMs: number = LIMITS.rageWindowMs, radiusPx: number = LIMITS.rageRadiusPx) {
    this.minClicks = minClicks;
    this.windowMs = windowMs;
    this.radiusPx = radiusPx;
  }

  add(click: ClickPoint): number | null {
    this.clicks = this.clicks.filter((c) => click.t - c.t <= this.windowMs);
    this.clicks.push(click);
    const near = this.clicks.filter((c) => Math.hypot(c.x - click.x, c.y - click.y) <= this.radiusPx);
    if (near.length >= this.minClicks) {
      this.clicks = [];
      return near.length;
    }
    return null;
  }

  reset(): void {
    this.clicks = [];
  }
}

// ── Dead clicks ──────────────────────────────────────────────────────

/** What a click target (or its nearest interactive ancestor) looks like, read from the DOM. */
export interface ClickTargetInfo {
  tag: string;
  role?: string | null;
  cursor?: string | null;
  hasHref?: boolean;
  /** `target="_blank"` or `download` on a link: the response is outside this page. */
  opensElsewhere?: boolean;
  disabled?: boolean;
  ariaDisabled?: boolean;
  contentEditable?: boolean;
}

const INTERACTIVE_ROLES = new Set(["button", "link", "menuitem", "menuitemcheckbox", "menuitemradio", "tab", "option", "switch", "checkbox", "radio", "treeitem"]);
/** Clicking these answers without changing the DOM (focus, caret, native pickers), so they are never "dead". */
const NATIVE_INPUT_TAGS = new Set(["input", "textarea", "select", "label", "option", "video", "audio", "canvas", "iframe", "embed", "object"]);

/** Looks clickable: a button, a link, an interactive role, or a pointer cursor. */
export function looksInteractive(t: ClickTargetInfo): boolean {
  if (t.tag === "button" || t.tag === "summary") return true;
  if (t.tag === "a" && t.hasHref) return true;
  if (t.role && INTERACTIVE_ROLES.has(t.role)) return true;
  return t.cursor === "pointer";
}

/** Whether a click on this target is watched for a response at all. */
export function deadClickCandidate(t: ClickTargetInfo, ctx: { hasSelection: boolean; modifier: boolean }): boolean {
  if (ctx.hasSelection || ctx.modifier) return false;
  if (t.disabled || t.ariaDisabled || t.contentEditable || t.opensElsewhere) return false;
  if (NATIVE_INPUT_TAGS.has(t.tag) || t.role === "textbox" || t.role === "slider") return false;
  return looksInteractive(t);
}

/** What followed a click within the window. */
export interface ClickResponse {
  mutated: boolean;
  navigated: boolean;
  requested: boolean;
}

/** Dead: nothing at all followed (no DOM change, no navigation, no request). */
export function isDeadClick(r: ClickResponse): boolean {
  return !r.mutated && !r.navigated && !r.requested;
}

/**
 * Watches one click for `windowMs`. The page calls `note*` as responses are
 * seen; `onDead` runs once if none arrived. A new click cancels the previous
 * watch (its outcome is unknown, so it is not reported).
 */
export class DeadClickWatch {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private response: ClickResponse = { mutated: false, navigated: false, requested: false };
  private readonly windowMs: number;

  constructor(windowMs: number = LIMITS.deadClickWindowMs) {
    this.windowMs = windowMs;
  }

  get pending(): boolean {
    return this.timer !== null;
  }

  start(onDead: () => void, onSettled?: () => void): void {
    this.cancel();
    this.response = { mutated: false, navigated: false, requested: false };
    this.timer = setTimeout(() => {
      this.timer = null;
      onSettled?.();
      if (isDeadClick(this.response)) onDead();
    }, this.windowMs);
  }

  noteMutation(): void {
    if (this.timer) this.response.mutated = true;
  }

  noteNavigation(): void {
    if (this.timer) this.response.navigated = true;
  }

  noteRequest(): void {
    if (this.timer) this.response.requested = true;
  }

  cancel(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

// ── Clipped content ──────────────────────────────────────────────────

/** A box's computed overflow and sizes (from getComputedStyle and the element's scroll/client sizes). */
export interface OverflowBox {
  overflowX: string;
  overflowY: string;
  textOverflow?: string;
  whiteSpace?: string;
  lineClamp?: string;
  scrollWidth: number;
  clientWidth: number;
  scrollHeight: number;
  clientHeight: number;
  /** Whether it has element children (a nowrap box with only text is a one-line label). */
  hasElementChildren: boolean;
}

const CLIPS = new Set(["hidden", "clip"]);

/**
 * How far content is cut off by a box that hides its overflow, in px per axis,
 * or null when nothing is cut by more than `minPx`. Text truncated on purpose
 * (ellipsis, line clamp, a one-line nowrap label) does not count.
 */
export function measureOverflow(box: OverflowBox, minPx: number = LIMITS.overflowMinPx): { x: number; y: number } | null {
  if (box.textOverflow === "ellipsis") return null;
  if (box.lineClamp && box.lineClamp !== "none" && box.lineClamp !== "0") return null;
  if (box.whiteSpace === "nowrap" && !box.hasElementChildren) return null;
  if (box.clientWidth <= 0 || box.clientHeight <= 0) return null;
  const x = CLIPS.has(box.overflowX) ? Math.max(0, Math.round(box.scrollWidth - box.clientWidth)) : 0;
  const y = CLIPS.has(box.overflowY) ? Math.max(0, Math.round(box.scrollHeight - box.clientHeight)) : 0;
  const cx = x > minPx ? x : 0;
  const cy = y > minPx ? y : 0;
  return cx || cy ? { x: cx, y: cy } : null;
}

/** The page itself scrolls sideways by more than `minPx`: px of overflow, else 0. */
export function pageHorizontalOverflow(scrollWidth: number, viewportWidth: number, minPx: number = LIMITS.pageScrollMinPx): number {
  const over = Math.round(scrollWidth - viewportWidth);
  return over > minPx ? over : 0;
}

/** Of several measured boxes, the one cut off the most (ties: the first). */
export function worstOverflow<T extends { x: number; y: number }>(items: T[]): T | null {
  let best: T | null = null;
  for (const item of items) if (!best || item.x + item.y > best.x + best.y) best = item;
  return best;
}

// ── Long waits ───────────────────────────────────────────────────────

/**
 * Long waits: `observe` is called with the waits on screen now (by key);
 * a wait still showing `thresholdMs` after it was first seen is returned once.
 * A wait that leaves the screen is forgotten.
 */
export class SlowWaitTracker {
  private firstSeen = new Map<string, number>();
  private reported = new Set<string>();
  private readonly thresholdMs: number;

  constructor(thresholdMs: number = LIMITS.slowWaitMs) {
    this.thresholdMs = thresholdMs;
  }

  observe(visible: Iterable<string>, now: number): Array<{ key: string; durationMs: number }> {
    const keys = new Set(visible);
    for (const key of [...this.firstSeen.keys()]) {
      if (!keys.has(key)) {
        this.firstSeen.delete(key);
        this.reported.delete(key);
      }
    }
    const out: Array<{ key: string; durationMs: number }> = [];
    for (const key of keys) {
      const at = this.firstSeen.get(key);
      if (at === undefined) {
        this.firstSeen.set(key, now);
        continue;
      }
      if (!this.reported.has(key) && now - at >= this.thresholdMs) {
        this.reported.add(key);
        out.push({ key, durationMs: now - at });
      }
    }
    return out;
  }
}

export function waitKind(value: string | null | undefined): WaitKind {
  return (WAIT_KINDS as readonly string[]).includes(value ?? "") ? (value as WaitKind) : "busy";
}

// ── Quick back ───────────────────────────────────────────────────────

/** A back within `windowMs` of arriving on the route: the ms spent there, else null. */
export function backBounce(arrivedAt: number | null, now: number, isBack: boolean, windowMs: number = LIMITS.backBounceMs): number | null {
  if (!isBack || arrivedAt === null) return null;
  const spent = now - arrivedAt;
  return spent >= 0 && spent < windowMs ? spent : null;
}

// ── Throttle ─────────────────────────────────────────────────────────

/** At most one event per signal per route per `windowMs`, and `maxTotal` per page load. */
export class SignalThrottle {
  private last = new Map<string, number>();
  private total = 0;
  private readonly windowMs: number;
  private readonly maxTotal: number;

  constructor(windowMs: number = LIMITS.throttleMs, maxTotal: number = LIMITS.maxEventsPerPage) {
    this.windowMs = windowMs;
    this.maxTotal = maxTotal;
  }

  allow(event: FrustrationEvent, route: string, now: number): boolean {
    if (this.total >= this.maxTotal) return false;
    const key = `${event}|${route}`;
    const at = this.last.get(key);
    if (at !== undefined && now - at < this.windowMs) return false;
    this.last.set(key, now);
    this.total += 1;
    return true;
  }
}

// ── Text reduction ───────────────────────────────────────────────────

export const MAX_ERROR_MESSAGE = 120;

/**
 * An error message with anything that could identify a person or a record
 * removed: emails, URLs, quoted parts (which often echo input) and every
 * digit; then cut to 120 characters. Idempotent (the server applies it again).
 */
export function sanitizeErrorMessage(message: string): string {
  return message
    .replace(/[^\s@<>]+@[^\s@<>]+/g, "<email>")
    .replace(/\b(?:https?|wss?|file|blob|data):[^\s<>]*/gi, "<url>")
    .replace(/(["'`])(?:(?!\1).){0,200}\1/g, "<q>")
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_ERROR_MESSAGE);
}

/** FNV-1a 32-bit hash as 8 hex characters (groups the same error across users). */
export function hashMessage(message: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < message.length; i++) {
    h ^= message.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** A benign browser warning reported as an error; never a user's problem. */
export function isIgnorableError(message: string): boolean {
  return /ResizeObserver loop/i.test(message);
}

const ARIA_WORDS: Array<[AriaCategory, RegExp]> = [
  ["close", /\b(close|dismiss|cancel)\b/],
  ["back", /\b(back|previous|prev|return)\b/],
  ["next", /\b(next|continue|forward|skip)\b/],
  ["menu", /\b(menu|sidebar|navigation)\b/],
  ["delete", /\b(delete|remove|trash|clear)\b/],
  ["add", /\b(add|new|create|upload)\b/],
  ["edit", /\b(edit|rename)\b/],
  ["play", /\b(play|pause|record|stop|mute|unmute|sound|audio|video)\b/],
  ["search", /\b(search|find)\b/],
  ["settings", /\b(settings|preferences)\b/],
  ["share", /\b(share|copy|link)\b/],
  ["submit", /\b(submit|send|save|done|check|confirm)\b/],
  ["open", /\b(open|expand|show|view)\b/],
  ["more", /\b(more|options|actions)\b/],
];

/** What an aria-label is about, from a fixed list; the label itself is never sent. */
export function ariaCategory(label: string | null | undefined): AriaCategory {
  const s = (label ?? "").trim().toLowerCase();
  if (!s) return "none";
  for (const [category, re] of ARIA_WORDS) if (re.test(s)) return category;
  return "other";
}

// ── Target hints ─────────────────────────────────────────────────────

/** One element of a selector chain, as read from the DOM. */
export interface HintNode {
  tag: string;
  role?: string | null;
  testid?: string | null;
}

const TAG_RE = /^[a-z][a-z0-9-]{0,23}$/;
const ROLE_RE = /^[a-z][a-z-]{0,31}$/;
const TESTID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

export const safeTag = (tag: string | null | undefined) => {
  const t = (tag ?? "").toLowerCase();
  return TAG_RE.test(t) ? t : undefined;
};
export const safeRole = (role: string | null | undefined) => {
  const r = (role ?? "").trim().toLowerCase().split(/\s+/)[0] ?? "";
  return ROLE_RE.test(r) ? r : undefined;
};
export const safeTestId = (id: string | null | undefined) => (id && TESTID_RE.test(id) ? id : undefined);

/**
 * A short chain from an outer element to the target (`nodes` innermost
 * first): tag, plus `[role=…]` and `[data-testid=…]` when set. No text, no
 * classes, no ids (which can be generated or carry record ids).
 */
export function selectorHint(nodes: HintNode[], maxDepth = 4, maxLength = 240): string | undefined {
  const parts: string[] = [];
  for (const node of nodes.slice(0, maxDepth)) {
    const tag = safeTag(node.tag);
    if (!tag) continue;
    const role = safeRole(node.role);
    const testid = safeTestId(node.testid);
    parts.unshift(`${tag}${role ? `[role=${role}]` : ""}${testid ? `[data-testid=${testid}]` : ""}`);
  }
  let out = parts.join(">");
  while (out.length > maxLength && parts.length > 1) {
    parts.shift();
    out = parts.join(">");
  }
  return out && out.length <= maxLength ? out : undefined;
}

/** The ARIA role a tag implies when none is set. */
export function impliedRole(tag: string, hasHref: boolean): string | undefined {
  if (tag === "button" || tag === "summary") return "button";
  if (tag === "a" && hasHref) return "link";
  if (["main", "nav", "aside", "header", "footer", "dialog"].includes(tag))
    return { main: "main", nav: "navigation", aside: "complementary", header: "banner", footer: "contentinfo", dialog: "dialog" }[tag];
  return undefined;
}

// ── Kill switch and sampling ─────────────────────────────────────────

/** The kill switch: on unless the env value is off / false / 0 / no. */
export function signalsEnabled(value: string | undefined): boolean {
  return !/^(off|false|0|no)$/i.test((value ?? "").trim());
}

/** A sample rate from env, clamped to 0..1, with a default. */
export function sampleRate(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value.trim() !== "" && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}
