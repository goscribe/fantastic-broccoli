/**
 * One wait from a start to the first question (founder report, Dec 2026:
 * "you click, that button loads, then another page loads saying generating,
 * then another page that says we're generating your stuff").
 *
 * Every screen a start passes through on its way to question 1 (the start
 * route while the session is made, the route's loading fallback, the session
 * page while it loads and while its questions are written) shows the same
 * wait (components/session/session-wait.tsx): the cat, the title, one line,
 * one bar, one hint. The bar carries on across those screens rather than
 * starting again on each: its start time is kept in sessionStorage, under the
 * pending start ("start:<id>") and then the session ("session:<id>").
 *
 * Pure parts here (tested in session-wait.test.ts): the keys, the start
 * time's hand-over, the bar, the copy, the registry of starts in flight, and
 * a start's first moment (nothing says "Writing…" before its call is back).
 */

/** sessionStorage-like (the tests pass a Map-backed one). */
export interface WaitStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const WAIT_STORAGE_PREFIX = "scribe.wait.v1:";
/** A wait start older than this is a different visit: the bar starts again. */
export const WAIT_START_TTL_MS = 30 * 60_000;

export const startWaitKey = (startId: string) => `start:${startId}`;
export const sessionWaitKey = (sessionId: string) => `session:${sessionId}`;

function read(storage: WaitStorage | null, key: string, now: number): number | null {
  if (!storage) return null;
  try {
    const at = Number(storage.getItem(WAIT_STORAGE_PREFIX + key));
    return Number.isFinite(at) && at > 0 && at <= now && now - at < WAIT_START_TTL_MS ? at : null;
  } catch {
    return null;
  }
}

function write(storage: WaitStorage | null, key: string, at: number): void {
  try {
    storage?.setItem(WAIT_STORAGE_PREFIX + key, String(at));
  } catch {
    // Storage blocked: the bar starts from this screen instead, nothing else changes.
  }
}

/** When this wait began: kept if it was already started (another screen of the same wait), else `fallback`, kept. */
export function waitStartedAt(storage: WaitStorage | null, key: string, now: number, fallback: number = now): number {
  const kept = read(storage, key, now);
  if (kept !== null) return kept;
  const at = Math.min(fallback, now);
  write(storage, key, at);
  return at;
}

/** The start became a session: its wait carries on under the session's key (the earlier start wins). */
export function carryWait(storage: WaitStorage | null, fromKey: string, toKey: string, now: number): void {
  const from = read(storage, fromKey, now);
  if (from === null) return;
  const to = read(storage, toKey, now);
  write(storage, toKey, to === null ? from : Math.min(from, to));
}

/** What is being waited for: a Quick 5, a full session, "Just study", a mistakes round. */
export interface WaitInfo {
  title?: string;
  /**
   * Started from their own material: "notes" (pasted text) is named "your
   * notes", never the text itself (`title` may hold the subject name the start
   * sent, never shown); "file" means `title` is already the file's
   * short label (fileWaitLabel). The server's title replaces either once it is
   * known and short (withServerTitle).
   */
  source?: "notes" | "file";
  quickStart?: boolean;
  studyOnly?: boolean;
  /** "Practice my mistakes": built from the mistakes already made, so quick. */
  mistakes?: boolean;
  /**
   * Probably written already (pregenerated on view, a follow-on that is
   * ready, an existing session): no "writing" copy, just a short skeleton of
   * the question card until it opens.
   */
  likelyReady?: boolean;
  /** The subject, when known: a start refused for want of material offers to add some there. */
  workspaceId?: string;
}

/** About how long the wait takes, for the bar's pace (the server's own progress moves it further when it says so). */
export function expectedWaitMs(info: WaitInfo): number {
  if (info.mistakes) return 8_000;
  if (info.quickStart) return 45_000;
  return 90_000;
}

/** The bar never fills on time alone: the last part is the questions actually arriving. */
export const WAIT_BAR_MAX = 0.94;

/**
 * The bar, 0..WAIT_BAR_MAX: an eased share of the expected time, or the
 * server's own progress when that is further. Only ever moves forward as
 * time passes, so a screen hand-over never sends it back.
 */
export function waitProgress(elapsedMs: number, expectedMs: number, server = 0): number {
  const e = Math.max(0, elapsedMs);
  const timed = 1 - Math.exp((-1.6 * e) / Math.max(1, expectedMs));
  return Math.min(WAIT_BAR_MAX, Math.max(timed * WAIT_BAR_MAX, Math.max(0, Math.min(1, server)) * WAIT_BAR_MAX));
}

type Translate = (key: string) => string;

/** "1.9 The binomial theorem" → "The binomial theorem" (the code is for lists, not a sentence); long titles cut at a word. */
export function waitTopic(title: string | null | undefined): string {
  const t = (title ?? "").trim().replace(/\s+/g, " ");
  const bare = t.replace(/^(?:[A-Z]{0,3}\d+(?:[.\-]\d+)+[a-z]?|[A-Z]{1,3}\d+[a-z]?)[.:)]?\s+(?=\S)/, "").trim() || t;
  if (bare.length <= 60) return bare;
  const cut = bare.slice(0, 57);
  const space = cut.lastIndexOf(" ");
  return `${(space > 30 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

/** The longest label a file name or a server title gives the wait. */
export const WAIT_LABEL_MAX = 40;

/** Cut to `max` characters at a word where one is near, with an ellipsis. */
export function shortLabel(text: string, max = WAIT_LABEL_MAX): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–_-]+$/, "")}…`;
}

/** "Unit_3-cell biology.final.pdf" → "Unit 3 cell biology.final", at most WAIT_LABEL_MAX characters. */
export function fileWaitLabel(name: string): string {
  const base = name.replace(/^.*[\\/]/, "").replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[_]+/g, " ").replace(/\s*-\s*/g, " ").trim();
  return shortLabel(base || name);
}

/** A wait started from their own notes or a file: the server's session title, once known, when it is short. */
export function withServerTitle(info: WaitInfo, serverTitle: string | null | undefined): WaitInfo {
  if (!info.source) return info.title ? info : { ...info, title: serverTitle ?? undefined };
  const title = (serverTitle ?? "").trim();
  if (!title || title.length > WAIT_LABEL_MAX) return info;
  // The title the start sent (a paste's first words) echoed back is not a name: only a title the server gave is.
  if (info.source === "notes" && title === (info.title ?? "").trim()) return info;
  return { ...info, title, source: undefined };
}

/** What the wait is on: "your notes", the file's label, or the topic. */
function waitSubject(t: Translate, info: WaitInfo): string {
  if (info.source === "notes") return t("sessionWait.yourNotes");
  return waitTopic(info.title);
}

/** The wait's one line: what is being written, on what. */
export function waitLine(t: Translate, info: WaitInfo): string {
  if (info.mistakes) return t("mistakes.building");
  const topic = waitSubject(t, info);
  const key = info.studyOnly ? "sessionWait.study" : info.quickStart ? "quick5Wait.writing" : "sessionWait.session";
  const bareKey = info.studyOnly ? "sessionWait.studyThis" : info.quickStart ? "quick5Wait.writingThis" : "sessionWait.sessionThis";
  // The topic is already the heading when there is one; the line names it again, as the Quick 5's has since #406.
  return topic ? t(key).replace("{topic}", topic) : t(bareKey);
}

/** The quiet line under the bar: how long, and that it opens by itself (or that it is taking longer). */
export function waitHint(t: Translate, info: WaitInfo, stalled = false): string {
  if (stalled) return t("session.takingLonger");
  if (info.mistakes) return t("sessionWait.hintQuick");
  return info.quickStart ? t("firstRun.busyHint") : t("sessionWait.hintSession");
}

/** The wait's heading: the topic, or what is being made. */
export function waitTitle(t: Translate, info: WaitInfo): string {
  if (info.source === "notes") return t("sessionWait.yourNotesTitle");
  const topic = (info.title ?? "").trim();
  if (topic) return topic;
  if (info.mistakes) return t("sessionWait.mistakesTitle");
  return info.quickStart ? t("firstRun.waitTitle") : t("sessionWait.sessionTitle");
}

// ---------- starts in flight ----------

export interface StartResult {
  workspaceId: string;
  sessionId: string;
  /** The session as the create returned it, when it did: the session page opens on it without loading it again. */
  session?: { id: string; generating?: boolean };
}

export type StartState =
  | { status: "running" }
  | { status: "done"; result: StartResult }
  /** Nothing was made (an empty mistakes round, a start that returned nothing). */
  | { status: "empty" }
  | { status: "failed"; error: unknown };

export interface PendingStart {
  id: string;
  info: WaitInfo;
  /** Where Back and an empty result go. */
  backHref: string;
  state: StartState;
  attempt: number;
  at: number;
}

/** A start that never answers is reported as failed (with one retry), not left spinning. */
export const START_TIMEOUT_MS = 90_000;

export class StartTimeoutError extends Error {
  constructor() {
    super("timeout");
    this.name = "StartTimeoutError";
  }
}

/**
 * The starts this tab has in flight, by id. A start's work (prepare, create)
 * runs here, not in the screen that was tapped, so that screen can navigate
 * away at once; the start route reads it back by id. Framework-free.
 */
export class StartRegistry {
  private starts = new Map<string, PendingStart & { run: (update: (info: WaitInfo) => void) => Promise<StartResult | null> }>();
  private listeners = new Set<() => void>();
  private seq = 0;

  private readonly now: () => number;
  private readonly timeoutMs: number;
  private readonly makeId: (n: number) => string;

  constructor(now: () => number = () => Date.now(), timeoutMs: number = START_TIMEOUT_MS, makeId: (n: number) => string = (n) => `${Date.now().toString(36)}${n}`) {
    this.now = now;
    this.timeoutMs = timeoutMs;
    this.makeId = makeId;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    for (const l of this.listeners) l();
  }

  get(id: string): PendingStart | null {
    return this.starts.get(id) ?? null;
  }

  begin(info: WaitInfo, run: (update: (info: WaitInfo) => void) => Promise<StartResult | null>, backHref = "/"): string {
    const id = this.makeId(++this.seq);
    this.starts.set(id, { id, info, backHref, state: { status: "running" }, attempt: 0, at: this.now(), run });
    this.go(id);
    return id;
  }

  /** "Try again" after a failure: the same work, once more. */
  retry(id: string): void {
    const s = this.starts.get(id);
    if (!s || s.state.status !== "failed") return;
    this.go(id);
  }

  private go(id: string) {
    const s = this.starts.get(id)!;
    const attempt = ++s.attempt;
    this.set(id, { state: { status: "running" } });
    const update = (info: WaitInfo) => {
      const cur = this.starts.get(id);
      if (cur && cur.attempt === attempt) this.set(id, { info: { ...cur.info, ...info } });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new StartTimeoutError()), this.timeoutMs);
    });
    Promise.race([Promise.resolve().then(() => s.run(update)), timeout])
      .then(
        (result) => (result ? { status: "done" as const, result } : { status: "empty" as const }),
        (error: unknown) => ({ status: "failed" as const, error }),
      )
      .then((state) => {
        clearTimeout(timer);
        // A retry started meanwhile owns the state now.
        if (this.starts.get(id)?.attempt === attempt) this.set(id, { state });
      });
  }

  private set(id: string, patch: Partial<PendingStart>) {
    const s = this.starts.get(id);
    if (!s) return;
    this.starts.set(id, { ...s, ...patch });
    this.emit();
  }
}

// ---------- a start's first moment ----------

/**
 * A Quick 5 on a topic can come back written already: the server serves it
 * from its checked question bank (`session.generating === false`), and the
 * start only knows once its call is back. Until then nothing says "Writing…":
 * the wait's frame stays empty. A start that is back shows what it brought
 * at once (the question's outline, or the wait as before); one still out
 * this long after the tap shows the wait as before.
 *
 * A second, not less: the tap's two calls in a row (`course.startCheck`,
 * `course.startTopic`) are back about half a second after the tap with 150 ms
 * of network on each, and a "Writing…" that shows for a moment before a
 * ready session is worse than none. A written Quick 5 loses nothing to the
 * longer limit: its wait is shown as soon as its own call is back.
 */
export const START_QUIET_MS = 1000;

/** The start a wait belongs to ("start:<id>"), or null for a session's wait, which already has its answer. */
export function waitStartId(waitKey: string): string | null {
  const prefix = startWaitKey("");
  return waitKey.startsWith(prefix) && waitKey.length > prefix.length ? waitKey.slice(prefix.length) : null;
}

/** A start that can come back ready: a Quick 5 on a topic. Never their own notes or file, "Just study", a mistakes round or a full session: those are always written. */
export function mayStartReady(info: WaitInfo): boolean {
  return !!info.quickStart && !info.studyOnly && !info.mistakes && !info.source;
}

/** Whether the session a start made opens on its questions: what the start's call said, else what was known at the tap. */
export function startReady(info: WaitInfo, result: StartResult): boolean {
  return result.session ? !result.session.generating : !!info.likelyReady;
}

/**
 * Until when a start is in its first moment (0: it has none, the wait is
 * shown at once). Counted from when the wait began, not from the screen
 * showing it, so the loading screen and the start route share one moment.
 * `askedAt`: when the start step's sheet was answered, if it was open; the
 * start's call only goes out then.
 */
export function startQuietUntil(info: WaitInfo, startedAt: number, askedAt = 0): number {
  if (info.likelyReady || !mayStartReady(info)) return 0;
  return Math.max(startedAt, askedAt) + START_QUIET_MS;
}

/**
 * What a start's wait shows now. Its call is back: what that said, at once
 * (ready: the question's outline, never "Writing…"). Still out: the wait,
 * after the first moment (`quietStart`).
 */
export function startWaitView(start: Pick<PendingStart, "info" | "state">): { info: WaitInfo; quietStart: boolean } {
  if (start.state.status !== "done") return { info: start.info, quietStart: true };
  return { info: { ...start.info, likelyReady: startReady(start.info, start.state.result) }, quietStart: false };
}
