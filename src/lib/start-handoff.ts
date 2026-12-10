/**
 * The hand-off from a start to its session page: the start knows a session
 * was just made (its title, whether it is a Quick 5 or "Just study"), so the
 * session page shows the same wait at once instead of a skeleton while the
 * session and subject load. One wait, from the tap to the first question
 * (lib/session-wait.ts). Kept briefly in memory (this tab only).
 *
 * Also "the wait on screen now" (`activeWait`): a route's loading fallback
 * (app/loading.tsx, the session route's loading.tsx) has no params, so it
 * reads what the last start in this tab is waiting for and shows that same
 * wait, instead of a page skeleton, while the next route loads.
 */
import type { WaitInfo } from "./session-wait";

export interface StartHandoff extends WaitInfo {
  at: number;
}

/** A hand-off older than this is not used (a later visit loads normally). */
export const HANDOFF_TTL_MS = 2 * 60_000;

const handoffs = new Map<string, StartHandoff>();

export function handOff(sessionId: string, info: WaitInfo, now: number = Date.now()): void {
  handoffs.set(sessionId, { ...info, at: now });
}

/** The start's wait goes on on this session's page: its loading screens show it too (only for a session being opened now). */
export function openingSession(sessionId: string, info: WaitInfo, now: number = Date.now()): void {
  handOff(sessionId, info, now);
  setActiveWait(`session:${sessionId}`, info, now);
}

/** The hand-off for this session, if a start in this tab just made it. */
export function startHandoff(sessionId: string, now: number = Date.now()): StartHandoff | null {
  const h = handoffs.get(sessionId);
  if (!h) return null;
  if (now - h.at > HANDOFF_TTL_MS) {
    handoffs.delete(sessionId);
    return null;
  }
  return h;
}

/** The questions are on screen (or the start ended): the hand-off has done its job. */
export function settleHandoff(sessionId: string): void {
  handoffs.delete(sessionId);
  if (active?.key === `session:${sessionId}`) active = null;
}

export interface ActiveWait {
  /** The wait's storage key (lib/session-wait.ts): "start:<id>" or "session:<id>". */
  key: string;
  info: WaitInfo;
  at: number;
}

let active: ActiveWait | null = null;

export function setActiveWait(key: string, info: WaitInfo, now: number = Date.now()): void {
  active = { key, info, at: now };
}

/** The wait a start in this tab is in, if it is recent and not settled. */
export function activeWait(now: number = Date.now()): ActiveWait | null {
  if (!active) return null;
  if (now - active.at > HANDOFF_TTL_MS) {
    active = null;
    return null;
  }
  return active;
}

export function clearActiveWait(key?: string): void {
  if (!key || active?.key === key) active = null;
}
