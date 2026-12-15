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
 *  - the end screen offers it as "Continue studying", which starts it
 *    (`studySession.create` with `followOn`, claimed by the server);
 *  - the study-time ask waits for the follow-on's own end screen, so the
 *    sheet never covers the choices.
 *
 * Nothing starts by itself (founder, Dec 2026). Until then a written
 * follow-on started after an 8-second countdown unless the student touched
 * the screen, and a full session offered three more activities near its end;
 * a session is now never made longer for the student. Its end screen shows
 * the score and the choices in `endChoices`, and the student picks.
 *
 * Older servers ignore `followOn` and refuse nothing: the button then starts
 * the same 15-minute session as before. Pure functions, tested in
 * follow-on.test.ts.
 */
import type { CreateSessionInput } from "@/lib/api/study";
import type { DebriefNextKind, FunnelProps } from "@/lib/funnel";
import { parseCourseTopics } from "./start-check";

/** Length of the follow-on (server FOLLOW_ON_MINUTES). */
export const FOLLOW_ON_MINUTES = 15;

/** While its follow-on is still being written, the end screen asks again this often. */
export const FOLLOW_ON_POLL_MS = 4000;

/** An unfinished full session is resumed after a Quick 5 only when it was made this recently (and is on the same topic). */
export const RESUME_MAX_AGE_MS = 48 * 3600_000;

/** What the carry-on rules read of a session (a subset of StudySession). */
export interface CarrySession {
  id: string;
  title: string;
  quickStart: boolean;
  status: string;
  generating: boolean;
  createdAt: string;
  updatedAt?: string;
  durationMinutes?: number;
  courseTopic?: string;
  topics?: string;
  mode?: string;
  autoCreated?: boolean;
  mistakesPractice?: boolean;
  activities: { status: string; estimatedMinutes?: number }[];
}

const norm = (text: string | null | undefined) => (text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const isOpen = (s: CarrySession) =>
  (s.status === "active" || s.status === "paused") && (s.generating || s.activities.some((a) => a.status === "pending" || a.status === "in_progress"));
/** Scribe-made reviews ("Practice my mistakes") are never a Quick 5's next step: the end screen has "Fix mistakes" for that. */
const isReview = (s: CarrySession) => !!s.autoCreated || !!s.mistakesPractice;

/**
 * Whether `candidate` is about the Quick 5's topic: on a course, the catalog
 * topics overlap (same course); without one, the same topics (or title).
 * Prod (Dec 2026): a Quick 5 on "1.10 Counting principles" resumed a 45-minute
 * session on 4.1–4.5 from two weeks earlier, because any unfinished session
 * in the subject was taken.
 */
export function sameTopic(quick5: Pick<CarrySession, "courseTopic" | "topics" | "title">, candidate: Pick<CarrySession, "courseTopic" | "topics" | "title">): boolean {
  const q = parseCourseTopics(quick5.courseTopic);
  if (q) {
    const c = parseCourseTopics(candidate.courseTopic);
    return !!c && c.courseId === q.courseId && c.topicIds.some((id) => q.topicIds.includes(id));
  }
  const want = norm(quick5.topics) || norm(quick5.title);
  const got = norm(candidate.topics) || norm(candidate.title);
  return !!want && want === got;
}

/**
 * What a finished Quick 5 can carry on with, besides its follow-on:
 * `resume`, an unfinished full session on the same topic made in the last
 * RESUME_MAX_AGE_MS (the main action opens it; ready ones before ones still
 * written, then the most recently touched), and `other`, the most recent
 * unrelated unfinished session the learner started (a secondary link only).
 */
export function carryOnSessions<S extends CarrySession>(sessions: S[], quick5Id: string, now: number): { resume?: S; other?: S } {
  const quick5 = sessions.find((s) => s.id === quick5Id);
  const open = sessions
    .filter((s) => s.id !== quick5Id && !s.quickStart && s.mode !== "study" && !isReview(s) && isOpen(s))
    .sort((a, b) => Date.parse(b.updatedAt ?? b.createdAt) - Date.parse(a.updatedAt ?? a.createdAt));
  const fresh = (s: S) => now - Date.parse(s.createdAt) <= RESUME_MAX_AGE_MS;
  const matches = quick5 ? open.filter((s) => fresh(s) && sameTopic(quick5, s)) : [];
  const resume = matches.find((s) => !s.generating) ?? matches[0];
  const other = open.find((s) => s !== resume);
  return { resume, other };
}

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
  /** Today's unfinished full session: "Continue studying" opens it. */
  | { kind: "open-full"; ready: boolean }
  /** The follow-on: "Continue studying" starts (claims) it. `ready`: already written, so it opens at once. */
  | { kind: "follow-on"; ready: boolean }
  /** Nothing was pregenerated (at the full-session cap, an older server): the button starts a session as before. */
  | { kind: "start"; ready: false }
  /** Still finding out. */
  | { kind: "pending"; ready: false };

/** What a finished Quick 5's "Continue studying" does. */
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

/** What a finished session's end screen offers. */
export type EndChoice = "fix" | "continue" | "finish";

/**
 * The end screen's choices, the main button first. Nothing starts by itself:
 *  - "fix": try again what they got wrong (a mistakes round, about a minute).
 *    The main button whenever there is something to fix;
 *  - "continue": more studying (after a Quick 5 its follow-on or unfinished
 *    full session; after a full session its weakest topic). The main button
 *    when there is nothing to fix; left out when there is nothing to go on to;
 *  - "finish": done for today. Always there, and the main button when it is
 *    the only one.
 */
export function endChoices(input: { mistakes: number; canContinue: boolean }): EndChoice[] {
  const out: EndChoice[] = [];
  if (input.mistakes > 0) out.push("fix");
  if (input.canContinue) out.push("continue");
  out.push("finish");
  return out;
}

/** The session whose end screen it is: a Quick 5, a full session, or a "Just study" session. */
export type EndScreenOf = "quick5" | "session" | "study";

/**
 * What `debrief.next_tapped` records for a tapped choice. `kind` keeps the
 * values it always had, so "started a full session after a Quick 5" stays
 * `kind: "session"` (until Dec 2026 that row was also written when the
 * countdown started the session, with no tap). `after` and `primary` are new:
 * whose end screen it was, and whether the choice was the main button.
 */
export function endChoiceProps(choice: EndChoice, input: { after: EndScreenOf; main: EndChoice }): Required<Pick<FunnelProps, "kind" | "after" | "primary">> {
  const kind: DebriefNextKind = choice === "fix" ? "mistakes" : choice === "finish" ? "home" : input.after === "session" ? "topic" : "session";
  return { kind, after: input.after, primary: choice === input.main };
}

/**
 * Whether the study-time ask is held back on this end screen: a Quick 5 that
 * can carry on into more studying asks on the next end screen instead (the
 * sheet would cover the choices). When nothing follows (the cap, an older
 * server), it asks here as before.
 */
export function holdsHabitAsk(c: CarryOn, input: { quickStart: boolean; studyOnly: boolean }): boolean {
  if (!input.quickStart || input.studyOnly) return false;
  return c.kind !== "start";
}

/**
 * The create that "Continue studying" sends after a Quick 5. The server reads the follow-on's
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
