/**
 * The timer on a timed piece of writing (pure, so it is tested without a clock).
 *
 * The student starts it; it shows the time left; it can be paused and
 * resumed. At zero it only says so ("Time's up — finish your sentence and
 * submit"): nothing is wiped or locked, and the clock keeps counting so the
 * piece records how long it took and whether it was finished on time.
 */

export interface WritingTimer {
  limitSeconds: number;
  /** Time on the clock before the current run (ms). */
  bankedMs: number;
  /** When the current run started (ms since epoch); null while paused or not started. */
  runningSince: number | null;
  started: boolean;
}

export function newTimer(minutes: number): WritingTimer {
  return { limitSeconds: Math.max(1, Math.round(minutes * 60)), bankedMs: 0, runningSince: null, started: false };
}

export function startTimer(t: WritingTimer, now: number): WritingTimer {
  return t.runningSince !== null ? t : { ...t, started: true, runningSince: now };
}

export function pauseTimer(t: WritingTimer, now: number): WritingTimer {
  if (t.runningSince === null) return t;
  return { ...t, bankedMs: t.bankedMs + Math.max(0, now - t.runningSince), runningSince: null };
}

export function elapsedMs(t: WritingTimer, now: number): number {
  return t.bankedMs + (t.runningSince !== null ? Math.max(0, now - t.runningSince) : 0);
}

/** Seconds left, never below zero. */
export function remainingSeconds(t: WritingTimer, now: number): number {
  return Math.max(0, Math.ceil(t.limitSeconds - elapsedMs(t, now) / 1000));
}

export function isTimeUp(t: WritingTimer, now: number): boolean {
  return t.started && elapsedMs(t, now) >= t.limitSeconds * 1000;
}

export type TimerPhase = "ready" | "running" | "paused" | "up";

export function timerPhase(t: WritingTimer, now: number): TimerPhase {
  if (!t.started) return "ready";
  if (isTimeUp(t, now)) return "up";
  return t.runningSince !== null ? "running" : "paused";
}

/** "9:05" (minutes:seconds). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** What is kept with the submitted piece (studySession.markWorksheetAnswer `timing`). */
export function timingOnSubmit(t: WritingTimer, now: number): { limitSeconds: number; elapsedSeconds: number; finishedOnTime: boolean } | undefined {
  if (!t.started) return undefined;
  const elapsedSeconds = Math.round(elapsedMs(t, now) / 1000);
  return { limitSeconds: t.limitSeconds, elapsedSeconds, finishedOnTime: elapsedSeconds <= t.limitSeconds };
}

/** Restores a timer from a saved draft (a run in progress counts as paused on reload). */
export function restoreTimer(saved: unknown, minutes: number): WritingTimer {
  const s = saved && typeof saved === "object" ? (saved as Partial<WritingTimer>) : null;
  const fresh = newTimer(minutes);
  if (!s || typeof s.bankedMs !== "number") return fresh;
  return { ...fresh, bankedMs: Math.max(0, s.bankedMs), started: !!s.started, runningSince: null };
}

/** Words in the suggested range: "under", "in" or "over". */
export function lengthBand(words: number, min?: number, max?: number): "under" | "in" | "over" | null {
  if (!min || !max) return null;
  if (words < min) return "under";
  return words > max ? "over" : "in";
}
