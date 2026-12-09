/**
 * A finished Quick 5 carries on into more studying (goscribe/server
 * session-pregen.ts, "follow-on sessions").
 *
 * Production data (Nov 17 – Dec 7 signups): students who finish four or more
 * activities on day one, or any non-MCQ one (a reading, a worksheet, a
 * long-answer question, explain-aloud), come back far more often; since the
 * course-first onboarding new students did their Quick 5 and stopped. So:
 *
 *  - while a Quick 5 is answered, the app asks the server to write its
 *    follow-on (a short full session on the same topic, by the usual
 *    planner) — hidden and uncharged until it is started;
 *  - the end screen's one main action is "Keep going", which starts it
 *    (`studySession.create` with `followOn`, claimed by the server); when it
 *    is written, a short countdown starts it unless the student stays;
 *  - the study-time ask waits for the follow-on's own end screen, so the
 *    sheet never covers "Keep going".
 *
 * Older servers ignore `followOn` and refuse nothing: the button then starts
 * the same 15-minute session as before. Pure functions, tested in
 * follow-on.test.ts.
 */
import type { CreateSessionInput } from "@/lib/api/study";

/** Length of the follow-on (server FOLLOW_ON_MINUTES). */
export const FOLLOW_ON_MINUTES = 15;

/** Seconds the end screen counts down before a ready follow-on starts by itself. */
export const FOLLOW_ON_COUNTDOWN_S = 8;

/** While its follow-on is still being written, the end screen asks again this often. */
export const FOLLOW_ON_POLL_MS = 4000;

/** The server's answer to `pregenerateFollowOn` (null: nothing written, or an older server). */
export interface FollowOnPregen {
  sessionId: string;
  reused: boolean;
  ready: boolean;
}

/**
 * Whether the session page asks for a follow-on while this session is
 * answered: a Quick 5 (never "Just study"), once its questions are on
 * screen, when the subject has no unfinished full session (the end screen
 * opens that one instead), and only once the subject's sessions are known.
 */
export function wantsFollowOnPregen(input: {
  quickStart: boolean;
  studyOnly: boolean;
  planReady: boolean;
  /** Undefined while the subject's sessions load. */
  hasOpenFullSession: boolean | undefined;
}): boolean {
  if (!input.quickStart || input.studyOnly || !input.planReady) return false;
  return input.hasOpenFullSession === false;
}

export type CarryOn =
  /** Today's unfinished full session: "Keep going" opens it. */
  | { kind: "open-full"; ready: boolean }
  /** The follow-on: "Keep going" starts (claims) it. `ready`: already written, so it opens at once. */
  | { kind: "follow-on"; ready: boolean }
  /** Nothing was pregenerated (at the full-session cap, an older server): the button starts a session as before. */
  | { kind: "start"; ready: false }
  /** Still finding out. */
  | { kind: "pending"; ready: false };

/** What a finished Quick 5's "Keep going" does. */
export function carryOn(input: {
  sessionsLoaded: boolean;
  fullSession: { generating: boolean } | undefined;
  /** Undefined while asked; null when nothing was pregenerated. */
  followOn: FollowOnPregen | null | undefined;
}): CarryOn {
  if (!input.sessionsLoaded) return { kind: "pending", ready: false };
  if (input.fullSession) return { kind: "open-full", ready: !input.fullSession.generating };
  if (input.followOn === undefined) return { kind: "pending", ready: false };
  if (input.followOn === null) return { kind: "start", ready: false };
  return { kind: "follow-on", ready: input.followOn.ready };
}

/**
 * Whether the end screen counts down into the next step by itself: only
 * when there is one to open at once (no wait), and the student has not
 * touched the screen or said "Stay here".
 */
export function autoAdvances(c: CarryOn, input: { cancelled: boolean; busy: boolean }): boolean {
  return (c.kind === "follow-on" || c.kind === "open-full") && c.ready && !input.cancelled && !input.busy;
}

/**
 * Whether the study-time ask is held back on this end screen: a Quick 5 that
 * carries on into more studying asks on the next end screen instead (the
 * sheet would cover "Keep going"). When nothing follows (the cap, an older
 * server), it asks here as before.
 */
export function holdsHabitAsk(c: CarryOn, input: { quickStart: boolean; studyOnly: boolean }): boolean {
  if (!input.quickStart || input.studyOnly) return false;
  return c.kind !== "start";
}

/**
 * The create that "Keep going" sends. The server reads the follow-on's
 * material from the Quick 5 (`followOn`); the title, depth and length are
 * what older servers, which ignore `followOn`, start instead (as before).
 */
export function followOnCreateInput(input: { workspaceId: string; quick5Id: string; fallbackTitle: string }): CreateSessionInput {
  return {
    workspaceId: input.workspaceId,
    title: input.fallbackTitle,
    depth: "moderate",
    durationMinutes: FOLLOW_ON_MINUTES,
    quickStart: false,
    followOn: { sessionId: input.quick5Id },
  };
}

/** Seconds left of the countdown, from when it started (never below 0). */
export function countdownLeft(startedAt: number, now: number, total: number = FOLLOW_ON_COUNTDOWN_S): number {
  return Math.max(0, total - Math.floor((now - startedAt) / 1000));
}
