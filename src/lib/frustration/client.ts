/**
 * Frustration signals in the browser: listens for rage clicks, dead clicks,
 * JS errors, long waits, quick backs and clipped content, and sends them to
 * `activity.track` in small batches (tRPC batch requests, `keepalive`, so a
 * batch sent as the tab closes still arrives). Throttled to one event per
 * signal per route per 10 s. Nothing here may throw into the page.
 *
 * What is sent never includes text content, input values, answers or speech:
 * see ./types.ts and ./detectors.ts (`selectorHint`, `ariaCategory`,
 * `sanitizeErrorMessage`).
 */
import { apiUrl } from "../api/config";
import {
  DeadClickWatch,
  RageClickDetector,
  SignalThrottle,
  SlowWaitTracker,
  ariaCategory,
  backBounce,
  deadClickCandidate,
  hashMessage,
  impliedRole,
  isIgnorableError,
  measureOverflow,
  pageHorizontalOverflow,
  safeRole,
  safeTag,
  safeTestId,
  sampleRate,
  sanitizeErrorMessage,
  selectorHint,
  signalsEnabled,
  waitKind,
  worstOverflow,
  type ClickTargetInfo,
  type HintNode,
} from "./detectors";
import { LIMITS, type ErrorSource, type FrustrationEvent, type FrustrationProps, type TargetHint } from "./types";

/** The kill switch (`NEXT_PUBLIC_FRUSTRATION_SIGNALS=off`); on by default. */
export const FRUSTRATION_ENABLED = signalsEnabled(process.env.NEXT_PUBLIC_FRUSTRATION_SIGNALS);
const OVERFLOW_SAMPLE = sampleRate(process.env.NEXT_PUBLIC_FRUSTRATION_OVERFLOW_SAMPLE, LIMITS.overflowSampleRate);

const TRACK_PATH = "activity.track";
const SESSION_SAMPLED = "scribe.frustration.overflowSampled";
const SESSION_OVERFLOW_COUNT = "scribe.frustration.overflowCount";

interface QueuedEvent {
  event: FrustrationEvent;
  props: FrustrationProps;
}

// ── DOM reading (no text is ever read) ──────────────────────────────

function hintNodes(el: Element | null, depth = 4): HintNode[] {
  const out: HintNode[] = [];
  for (let n: Element | null = el; n && out.length < depth && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    out.push({ tag: n.tagName.toLowerCase(), role: n.getAttribute("role"), testid: n.getAttribute("data-testid") });
  }
  return out;
}

function nearestTestId(el: Element): string | undefined {
  const holder = el.closest("[data-testid]");
  return holder ? safeTestId(holder.getAttribute("data-testid")) : undefined;
}

/** Tag, role, test id, aria-label category and a selector chain. */
export function targetHint(el: Element): TargetHint {
  const tag = el.tagName.toLowerCase();
  return {
    tag: safeTag(tag),
    role: safeRole(el.getAttribute("role")) ?? impliedRole(tag, el.hasAttribute("href")),
    testid: nearestTestId(el),
    aria: ariaCategory(el.getAttribute("aria-label")),
    selector: selectorHint(hintNodes(el)),
  };
}

const INTERACTIVE_SELECTOR = 'button, a[href], summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"]';

/** The element a click was meant for: the nearest interactive ancestor, else the target itself. */
function clickTarget(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  return target.closest(INTERACTIVE_SELECTOR) ?? target;
}

function targetInfo(el: Element): ClickTargetInfo {
  const tag = el.tagName.toLowerCase();
  let cursor: string | null = null;
  try {
    cursor = getComputedStyle(el).cursor;
  } catch {
    /* detached */
  }
  return {
    tag,
    role: el.getAttribute("role"),
    cursor,
    hasHref: el.hasAttribute("href"),
    opensElsewhere: tag === "a" && (el.getAttribute("target") === "_blank" || el.hasAttribute("download")),
    disabled: (el as HTMLButtonElement).disabled === true || el.closest("fieldset:disabled, [inert]") !== null,
    ariaDisabled: el.closest('[aria-disabled="true"]') !== null,
    contentEditable: (el as HTMLElement).isContentEditable === true,
  };
}

function hasSelection(): boolean {
  try {
    const s = window.getSelection();
    return !!s && !s.isCollapsed;
  } catch {
    return false;
  }
}

function visible(el: Element): boolean {
  return el.getClientRects().length > 0;
}

/** The containers checked for clipped content: page landmarks, dialogs and anything marked as a layout region. */
const LAYOUT_SELECTOR = 'main, aside, nav, header, footer, section, article, dialog, [role="dialog"], [role="main"], [role="region"], [role="navigation"], [role="complementary"], [data-layout]';

// ── The tracker ─────────────────────────────────────────────────────

export interface FrustrationTracker {
  setRoute(route: string): void;
  reportError(error: unknown, source: ErrorSource): void;
  flush(): void;
  stop(): void;
}

let active: FrustrationTracker | null = null;

/** For the root error boundary (app/error.tsx): reports the error if signals are on. */
export function reportBoundaryError(error: unknown): void {
  active?.reportError(error, "boundary");
}

/** Starts the listeners. `send` defaults to batched POSTs to `activity.track`. */
export function startFrustrationTracking(opts: { send?: (events: QueuedEvent[]) => void } = {}): FrustrationTracker {
  if (active) return active;
  const send = opts.send ?? sendBatch;
  const throttle = new SignalThrottle();
  const rage = new RageClickDetector();
  const dead = new DeadClickWatch();
  const waits = new SlowWaitTracker();
  const queue: QueuedEvent[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let route = "/";
  let arrivedAt: number | null = null;
  let historyIndex = navigationIndex();
  let prevRoute: { route: string; arrivedAt: number | null; historyIndex: number | null } | null = null;
  let routeChangedAt = -1;
  const cleanups: Array<() => void> = [];

  const common = (): FrustrationProps => ({
    route,
    viewportWidth: clampInt(window.innerWidth, 10_000),
    viewportHeight: clampInt(window.innerHeight, 10_000),
    touch: typeof window.matchMedia === "function" ? window.matchMedia("(pointer: coarse)").matches : undefined,
  });

  /** Queues the event unless throttled; true when queued. */
  const emit = (event: FrustrationEvent, props: FrustrationProps, forRoute = route): boolean => {
    try {
      if (!throttle.allow(event, forRoute, Date.now())) return false;
      queue.push({ event, props: { ...common(), route: forRoute, ...props } });
      if (queue.length >= LIMITS.maxBatch) flush();
      else if (!flushTimer) flushTimer = setTimeout(flush, LIMITS.flushDelayMs);
      return true;
    } catch {
      return false; // never break the page
    }
  };

  const flush = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
    while (queue.length) send(queue.splice(0, LIMITS.maxBatch));
  };

  const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, options?: AddEventListenerOptions) => {
    const safe = (e: WindowEventMap[K]) => {
      try {
        fn(e);
      } catch {
        /* never break the page */
      }
    };
    window.addEventListener(type, safe, options);
    cleanups.push(() => window.removeEventListener(type, safe, options));
  };

  // Rage and dead clicks.
  const observer = new MutationObserver(() => dead.noteMutation());
  on(
    "click",
    (e) => {
      if (!e.isTrusted || e.button !== 0) return;
      const el = clickTarget(e.target);
      if (!el) return;
      const modifier = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      const selection = hasSelection();
      const tag = el.tagName.toLowerCase();
      if (!selection && tag !== "input" && tag !== "textarea") {
        const clicks = rage.add({ t: e.timeStamp || performance.now(), x: e.clientX, y: e.clientY });
        if (clicks) {
          dead.cancel();
          observer.disconnect();
          emit("frustration.rage_click", { ...targetHint(el), clicks });
          return;
        }
      }
      if (!deadClickCandidate(targetInfo(el), { hasSelection: selection, modifier })) return;
      const hrefAtClick = location.href;
      const hint = targetHint(el);
      const clickRoute = route;
      observer.disconnect();
      observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      dead.start(
        () => {
          if (location.href !== hrefAtClick) return;
          emit("frustration.dead_click", hint, clickRoute);
        },
        () => observer.disconnect(),
      );
    },
    { capture: true },
  );
  cleanups.push(() => {
    dead.cancel();
    observer.disconnect();
  });

  // Requests started after a click count as a response (our own events don't).
  const origFetch = window.fetch;
  const wrappedFetch: typeof fetch = function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!url.includes(`/trpc/${TRACK_PATH}`)) dead.noteRequest();
    } catch {
      /* ignore */
    }
    return origFetch.call(this ?? window, input, init);
  };
  window.fetch = wrappedFetch;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, ...args: Parameters<XMLHttpRequest["send"]>) {
    dead.noteRequest();
    return origSend.apply(this, args);
  };
  cleanups.push(() => {
    if (window.fetch === wrappedFetch) window.fetch = origFetch;
    XMLHttpRequest.prototype.send = origSend;
  });

  // Navigation: a response to a click, and maybe a quick back.
  // The app router may render the page we go back to (and so call setRoute)
  // while this popstate is still being dispatched; the event's timestamp tells
  // which route state was current when the back began.
  on(
    "popstate",
    (e) => {
      dead.noteNavigation();
      const left = prevRoute && routeChangedAt >= e.timeStamp ? prevRoute : { route, arrivedAt, historyIndex };
      const index = navigationIndex();
      const isBack = index === null || left.historyIndex === null ? true : index < left.historyIndex;
      const spent = backBounce(left.arrivedAt, Date.now(), isBack);
      if (spent !== null) emit("frustration.back_bounce", { durationMs: spent }, left.route);
    },
    { capture: true },
  );
  on("hashchange", () => dead.noteNavigation());
  on("pagehide", () => {
    dead.cancel();
    flush();
  });
  const onVisibility = () => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", onVisibility);
  cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));

  // JS errors.
  const reportError = (error: unknown, source: ErrorSource) => {
    try {
      const raw = error instanceof Error ? error.message : typeof error === "string" ? error : error == null ? "" : "Non-error value";
      if (isIgnorableError(raw)) return;
      const msg = sanitizeErrorMessage(raw || "Unknown error");
      emit("frustration.js_error", { errorSource: source, msgHash: hashMessage(msg), msg });
    } catch {
      /* never break the page */
    }
  };
  on("error", (e) => {
    // Resource load errors (img, script) bubble without a message; skip them.
    if (!(e instanceof ErrorEvent)) return;
    reportError(e.error ?? e.message, "error");
  });
  on("unhandledrejection", (e) => reportError(e.reason, "rejection"));

  // Long waits: shared wait screens carry data-wait; loading regions aria-busy.
  const waitKeys = new WeakMap<Element, string>();
  let waitSeq = 0;
  const waitInterval = setInterval(() => {
    try {
      if (document.visibilityState !== "visible") return;
      const els = [...document.querySelectorAll('[data-wait], [aria-busy="true"]')].filter(
        (el) => visible(el) && !el.parentElement?.closest('[data-wait], [aria-busy="true"]'),
      );
      const byKey = new Map<string, Element>();
      for (const el of els) {
        let key = waitKeys.get(el);
        if (!key) {
          key = `w${++waitSeq}`;
          waitKeys.set(el, key);
        }
        byKey.set(key, el);
      }
      for (const { key, durationMs } of waits.observe(byKey.keys(), Date.now())) {
        const el = byKey.get(key);
        if (!el) continue;
        emit("frustration.slow_wait", { wait: waitKind(el.getAttribute("data-wait")), durationMs: Math.round(durationMs), selector: selectorHint(hintNodes(el)) });
      }
    } catch {
      /* never break the page */
    }
  }, 2_000);
  cleanups.push(() => clearInterval(waitInterval));

  // Clipped content: sampled sessions only, capped per session.
  const overflowOn = overflowSampled();
  let overflowTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleOverflow = (delay: number) => {
    if (!overflowOn) return;
    if (overflowTimer) clearTimeout(overflowTimer);
    overflowTimer = setTimeout(() => {
      overflowTimer = null;
      try {
        scanOverflow();
      } catch {
        /* never break the page */
      }
    }, delay);
  };
  const scanOverflow = () => {
    if (overflowCount() >= LIMITS.overflowPerSession) return;
    const doc = document.documentElement;
    const pageX = pageHorizontalOverflow(doc.scrollWidth, doc.clientWidth);
    const boxes: Array<{ el: Element; x: number; y: number }> = [];
    for (const el of document.querySelectorAll(LAYOUT_SELECTOR)) {
      if (!visible(el)) continue;
      const cs = getComputedStyle(el);
      const m = measureOverflow({
        overflowX: cs.overflowX,
        overflowY: cs.overflowY,
        textOverflow: cs.textOverflow,
        whiteSpace: cs.whiteSpace,
        lineClamp: cs.getPropertyValue("-webkit-line-clamp") || cs.getPropertyValue("line-clamp"),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        hasElementChildren: el.childElementCount > 0,
      });
      if (m) boxes.push({ el, ...m });
    }
    const worst = worstOverflow(boxes);
    if (!worst && !pageX) return;
    const sent = emit("frustration.overflow_seen", {
      selector: worst ? selectorHint(hintNodes(worst.el)) : "html",
      overflowX: worst ? worst.x : pageX,
      overflowY: worst ? worst.y : 0,
      pageScroll: pageX > 0,
    });
    if (sent) bumpOverflowCount();
  };
  const onResize = () => scheduleOverflow(400);
  on("resize", onResize);
  cleanups.push(() => {
    if (overflowTimer) clearTimeout(overflowTimer);
  });

  const tracker: FrustrationTracker = {
    setRoute(next) {
      if (next === route && arrivedAt !== null) return;
      prevRoute = { route, arrivedAt, historyIndex };
      routeChangedAt = performance.now();
      route = next;
      arrivedAt = Date.now();
      historyIndex = navigationIndex();
      rage.reset();
      scheduleOverflow(1_500);
    },
    reportError,
    flush,
    stop() {
      flush();
      for (const fn of cleanups.splice(0)) fn();
      if (active === tracker) active = null;
    },
  };
  active = tracker;
  return tracker;
}

function clampInt(n: number, max: number): number {
  return Math.min(max, Math.max(0, Math.round(n)));
}

/** The Navigation API's index of the current entry, where the browser has it. */
function navigationIndex(): number | null {
  const nav = (window as unknown as { navigation?: { currentEntry?: { index?: number } } }).navigation;
  const i = nav?.currentEntry?.index;
  return typeof i === "number" && i >= 0 ? i : null;
}

function overflowSampled(): boolean {
  try {
    const kept = sessionStorage.getItem(SESSION_SAMPLED);
    if (kept === "1" || kept === "0") return kept === "1";
    const on = Math.random() < OVERFLOW_SAMPLE;
    sessionStorage.setItem(SESSION_SAMPLED, on ? "1" : "0");
    return on;
  } catch {
    return false;
  }
}

function overflowCount(): number {
  try {
    return Number(sessionStorage.getItem(SESSION_OVERFLOW_COUNT)) || 0;
  } catch {
    return LIMITS.overflowPerSession;
  }
}

function bumpOverflowCount(): void {
  try {
    sessionStorage.setItem(SESSION_OVERFLOW_COUNT, String(overflowCount() + 1));
  } catch {
    /* storage blocked */
  }
}

/** One tRPC batch request to `activity.track` (`?batch=1`), fire-and-forget. */
function sendBatch(events: QueuedEvent[]): void {
  if (!apiUrl || events.length === 0) return;
  try {
    const paths = events.map(() => TRACK_PATH).join(",");
    const body: Record<string, { json: QueuedEvent }> = {};
    events.forEach((e, i) => {
      body[i] = { json: { event: e.event, props: stripUndefined(e.props) } };
    });
    void fetch(`${apiUrl}/trpc/${paths}?batch=1`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => {});
  } catch {
    /* never break the page */
  }
}

function stripUndefined(props: FrustrationProps): FrustrationProps {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) if (v !== undefined) out[k] = v;
  return out as FrustrationProps;
}
