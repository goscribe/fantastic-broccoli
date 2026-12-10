"use client";

/**
 * Browser side of the one wait (lib/session-wait.ts): a start navigates on
 * the tap to /start/<id>, which shows the session's wait at once, while the
 * start's own work (the start step, `studySession.create`, `course.startTopic`)
 * runs here. When the session exists, /start hands over to the session page,
 * which shows the same wait, the bar carrying on.
 */
import { useSyncExternalStore } from "react";
import { carryWait, sessionWaitKey, startWaitKey, StartRegistry, waitStartedAt, type PendingStart, type StartResult, type WaitInfo, type WaitStorage } from "@/lib/session-wait";
import { activeWait, openingSession, setActiveWait } from "@/lib/start-handoff";

export const startRegistry = new StartRegistry();

/** This tab's sessionStorage, or null where it is blocked. */
export function waitStorage(): WaitStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

interface Router {
  push: (href: string) => void;
}

/**
 * Starts a session from a tap: the wait is on screen at once (no spinning
 * button), and `run` makes the session meanwhile. `run` returns where the
 * session is, or null when nothing was made (back to `backHref`).
 */
export function launchStart(
  router: Router,
  info: WaitInfo,
  run: (update: (info: WaitInfo) => void) => Promise<StartResult | null>,
  backHref?: string,
): string {
  const back = backHref ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : "/");
  const id = startRegistry.begin(info, run, back);
  waitStartedAt(waitStorage(), startWaitKey(id), Date.now());
  setActiveWait(startWaitKey(id), info);
  router.push(`/start/${id}`);
  return id;
}

/** The start became a session: its wait carries on there (same bar, same words). */
export function handOverStart(startId: string, info: WaitInfo, result: StartResult): void {
  carryWait(waitStorage(), startWaitKey(startId), sessionWaitKey(result.sessionId), Date.now());
  const ready = result.session ? !result.session.generating : info.likelyReady;
  openingSession(result.sessionId, { ...info, likelyReady: ready });
}

/**
 * A start that does not navigate (the first run's own screen shows the wait
 * in place): the wait's clock under a start key, handed to the session after.
 */
export function beginInPlaceWait(info: WaitInfo): string {
  const key = startWaitKey(`inplace-${Date.now().toString(36)}`);
  waitStartedAt(waitStorage(), key, Date.now());
  setActiveWait(key, info);
  return key;
}

export function finishInPlaceWait(key: string, info: WaitInfo, sessionId: string, session?: { generating?: boolean }): void {
  carryWait(waitStorage(), key, sessionWaitKey(sessionId), Date.now());
  openingSession(sessionId, { ...info, likelyReady: session ? !session.generating : info.likelyReady });
}

export function usePendingStart(id: string): PendingStart | null {
  return useSyncExternalStore(
    (l) => startRegistry.subscribe(l),
    () => startRegistry.get(id),
    () => null,
  );
}

/** A created session as a start's result (`createStudySession` returns the session, or nothing). */
export function sessionResult(workspaceId: string, session: { id: string; generating?: boolean } | undefined | null): StartResult | null {
  return session ? { workspaceId, sessionId: session.id, session } : null;
}

/**
 * "Practice my mistakes" opens /mistakes/practice, which builds the round: the
 * tap starts its wait (so the route's loading screen already shows it) and the
 * page carries the same clock on.
 */
export function beginMistakesWait(): string {
  const key = startWaitKey(`mistakes-${Date.now().toString(36)}`);
  waitStartedAt(waitStorage(), key, Date.now());
  setActiveWait(key, { mistakes: true });
  return key;
}

/** The mistakes wait a tap began just now, else a new one. */
export function mistakesWaitKey(): string {
  const active = activeWait();
  return active && active.key.startsWith("start:mistakes-") ? active.key : beginMistakesWait();
}
