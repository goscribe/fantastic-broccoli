/**
 * The hand-off from a start to its session page: the start knows a session
 * was just made (its title, whether it is a Quick 5 or "Just study"), so the
 * session page shows its wait screen at once instead of a skeleton while the
 * session and subject load. One wait, from the last tap to the first
 * question: the start's wait, then the same build wait on the session page,
 * with nothing in between. Kept briefly in memory (this tab only).
 */

export interface StartHandoff {
  /** The session's title, when the start knows it (a course start does not). */
  title?: string;
  quickStart?: boolean;
  studyOnly?: boolean;
  at: number;
}

/** A hand-off older than this is not used (a later visit loads normally). */
export const HANDOFF_TTL_MS = 2 * 60_000;

const handoffs = new Map<string, StartHandoff>();

export function handOff(sessionId: string, info: Omit<StartHandoff, "at">, now: number = Date.now()): void {
  handoffs.set(sessionId, { ...info, at: now });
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
