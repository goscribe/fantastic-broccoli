/**
 * Loading the planner only where it is shown, and only once the page's main
 * content has painted.
 *
 * `planner.getWeek` and `planner.today` used to start with every screen that
 * shows a piece of the plan (home's banner, the folder page's week strip and
 * rail, the subject page), competing with that screen's own first request.
 * These helpers let those widgets wait for the first paint and an idle
 * moment, and bound how long a screen waits on the planner at all.
 */

/** The browser APIs this needs, so tests can pass their own. */
export interface PaintScheduler {
  requestAnimationFrame?: (cb: () => void) => number;
  cancelAnimationFrame?: (id: number) => void;
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
  setTimeout: (cb: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
}

/** The longest an idle callback may wait once the page has painted. */
export const IDLE_TIMEOUT_MS = 1500;
/** Without requestIdleCallback (Safari): this long after the paint. */
export const IDLE_FALLBACK_MS = 150;

/**
 * Runs `run` after the next paint and then the first idle moment (at most
 * IDLE_TIMEOUT_MS later). Returns a cancel function.
 */
export function afterFirstPaint(run: () => void, env: PaintScheduler): () => void {
  let cancelled = false;
  let frame: number | null = null;
  let idle: number | null = null;
  let timer: unknown = null;
  const go = () => {
    if (!cancelled) run();
  };
  const whenIdle = () => {
    if (cancelled) return;
    if (env.requestIdleCallback) idle = env.requestIdleCallback(go, { timeout: IDLE_TIMEOUT_MS });
    else timer = env.setTimeout(go, IDLE_FALLBACK_MS);
  };
  // A frame callback runs before the paint; a timeout from inside it runs after.
  if (env.requestAnimationFrame) frame = env.requestAnimationFrame(() => (timer = env.setTimeout(whenIdle, 0)));
  else timer = env.setTimeout(whenIdle, 0);
  return () => {
    cancelled = true;
    if (frame !== null) env.cancelAnimationFrame?.(frame);
    if (idle !== null) env.cancelIdleCallback?.(idle);
    if (timer !== null) env.clearTimeout(timer);
  };
}

/**
 * How often to read the planner again while the server says it is rebuilding
 * the plan in the background (`refreshing`): every `everyMs`, at most `max`
 * times, then not at all (the next visit shows it).
 */
export function refreshPollInterval(refreshing: boolean | undefined, readsSoFar: number, max = 3, everyMs = 4000): number | false {
  return refreshing && readsSoFar <= max ? everyMs : false;
}

/** The exam countdown home shows, from `home.summary.nextExam` (none when the server does not send one). */
export function examCountdown(
  nextExam: { title: string; daysLeft: number } | null | undefined,
  t: (key: string) => string,
): string | null {
  if (!nextExam || nextExam.daysLeft <= 0) return null;
  return nextExam.daysLeft === 1
    ? t("ep.home.countdownTomorrow").replace("{exam}", nextExam.title)
    : t("ep.home.countdown").replace("{exam}", nextExam.title).replace("{n}", String(nextExam.daysLeft));
}

/** "Connect Google Calendar" is offered only when the server says so (off until Google verifies the app). */
export function canConnectCalendar(calendar: { connected: boolean; canConnect?: boolean } | null | undefined): boolean {
  return !!calendar && !calendar.connected && calendar.canConnect === true;
}
