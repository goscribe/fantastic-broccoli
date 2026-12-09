/**
 * The "quiz from my notes" path, for students who came looking for a quiz
 * generator (the /quiz-generator landing page, or an ad keyword like "ai quiz
 * generator"). After signup they skip "Pick your course" and land straight on
 * "Upload your notes"; their first quiz is the usual Quick 5 on those notes,
 * and its end screen offers the full session on the same notes.
 *
 * How the intent is known, strongest first:
 * - the landing page's links carry `?intent=quiz` to /signup, and both pages
 *   keep it in localStorage before anything else happens, so it survives the
 *   Google sign-in round trip (which leaves this site and comes back to "/");
 * - the first-touch attribution this browser already keeps (lib/attribution):
 *   its landing page was /quiz-generator, or its ad keyword asks for a quiz
 *   generator.
 *
 * A second intent, `?intent=course&course=<id>`, comes from the grade
 * calculator (/grade-calculator): the visitor named a catalogue course there,
 * so the first run starts that course's Quick 5 without asking (the
 * known-course path, lib/known-course, which keeps `course` from the signup
 * link). It also retires an older quiz intent: the newest choice wins.
 *
 * Everything is read from this browser; nothing new is sent anywhere. Pure
 * functions plus a few guarded readers, so the rules are tested
 * (quiz-intent.test.ts).
 */
import type { Attribution } from "./attribution";
import { KNOWN_COURSE_TTL_MS, SIGNUP_COURSE_KEY, signupCourseFromQuery, parseSignupCourse, type SignupCourse } from "./known-course";

/** The landing page for "ai quiz generator" searches. */
export const QUIZ_LANDING_PATH = "/quiz-generator";
/** `?intent=quiz` on /signup (and on the landing page's own links). */
export const QUIZ_INTENT_PARAM = "intent";
export const QUIZ_INTENT_VALUE = "quiz";
/** Signup link from the landing page. */
export const QUIZ_SIGNUP_HREF = `/signup?${QUIZ_INTENT_PARAM}=${QUIZ_INTENT_VALUE}`;

/** `?intent=course&course=<id>`: start this catalogue course's Quick 5 after signup. */
export const COURSE_INTENT_VALUE = "course";
/** The grade calculator page. */
export const GRADE_LANDING_PATH = "/grade-calculator";

/** What a signup link asks for: a quiz from their notes, or a named course. */
export type SignupIntent = { kind: "quiz"; at: number } | { kind: "course"; courseId: string; at: number };

/** Reads `?intent=` (and, for a course, a valid `course=` id) from a query string. */
export function signupIntentFromQuery(search: string, now: number): SignupIntent | null {
  const quiz = quizIntentFromQuery(search, now);
  if (quiz) return { kind: "quiz", at: quiz.at };
  const value = new URLSearchParams(search).get(QUIZ_INTENT_PARAM)?.trim().toLowerCase();
  if (value !== COURSE_INTENT_VALUE) return null;
  const course = signupCourseFromQuery(search, now);
  return course ? { kind: "course", courseId: course.courseId, at: now } : null;
}

/** Signup link for a named course (`/signup?intent=course&course=<id>`); plain `/signup` without one. */
export function courseSignupHref(courseId: string | null | undefined): string {
  if (!courseId || !signupCourseFromQuery(`course=${encodeURIComponent(courseId)}`, 0)) return "/signup";
  return `/signup?${QUIZ_INTENT_PARAM}=${COURSE_INTENT_VALUE}&course=${encodeURIComponent(courseId)}`;
}

/** localStorage: `{ at }` when the visitor asked for a quiz from their notes. */
export const QUIZ_INTENT_KEY = "scribe.quizIntent.v1";
/** localStorage: the first quiz's subject and session, once it was started. */
export const QUIZ_SESSION_KEY = "scribe.quizPath.session.v1";
/** Older than this, the intent says little about what they want now. */
export const QUIZ_INTENT_TTL_MS = 30 * 24 * 3600 * 1000;

export interface QuizIntent {
  at: number;
}

export interface QuizSession {
  workspaceId: string;
  sessionId: string;
  at: number;
}

/** `?intent=quiz` in a query string → a fresh intent; anything else → null. */
export function quizIntentFromQuery(search: string, now: number): QuizIntent | null {
  const value = new URLSearchParams(search).get(QUIZ_INTENT_PARAM)?.trim().toLowerCase();
  return value === QUIZ_INTENT_VALUE ? { at: now } : null;
}

export function parseQuizIntent(raw: string | null | undefined): QuizIntent | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<QuizIntent> | null;
    const at = Number(p?.at);
    return Number.isFinite(at) && at > 0 ? { at } : null;
  } catch {
    return null;
  }
}

const ID = /^[A-Za-z0-9_-]{1,80}$/;

export function parseQuizSession(raw: string | null | undefined): QuizSession | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<QuizSession> | null;
    if (typeof p?.workspaceId !== "string" || typeof p?.sessionId !== "string") return null;
    if (!ID.test(p.workspaceId) || !ID.test(p.sessionId)) return null;
    return { workspaceId: p.workspaceId, sessionId: p.sessionId, at: Number(p.at) || 0 };
  } catch {
    return null;
  }
}

/** The attribution's first page was the quiz landing page (any query, trailing slash or not). */
export function isQuizLandingPage(landingPage: string | null | undefined): boolean {
  const path = (landingPage ?? "").split(/[?#]/)[0].replace(/\/+$/, "").toLowerCase();
  return path === QUIZ_LANDING_PATH;
}

/**
 * An ad keyword (or campaign / ad content name) that asks for a quiz made
 * from the student's own material: "ai quiz generator", "quiz maker from
 * notes", "pdf to quiz", "make a quiz from my notes", "quiz_generator". A
 * subject quiz ("ib biology quiz", "gcse chemistry quiz questions") is not:
 * that names a course, which the course path already starts on.
 */
export function isQuizKeyword(text: string | null | undefined): boolean {
  const t = (text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!/\bquiz(?:zes)?\b/.test(t)) return false;
  return (
    /\bquiz(?:zes)? ?(?:generator|generators|maker|makers|creator|creators|builder)\b/.test(t) ||
    /\b(?:ai|gpt|chatgpt)\b/.test(t) ||
    /\b(?:generate|generating|make|making|create|creating|turn|convert|build)\b.*\bquiz/.test(t) ||
    /\b(?:notes?|pdfs?|slides?|lectures?|documents?|docs?|text|textbook)\b.*\b(?:to|into)\b.*\bquiz/.test(t) ||
    /\bquiz(?:zes)? (?:from|out of|of) (?:my |your )?(?:notes?|pdfs?|slides?|lectures?|documents?|docs?|text|textbook)\b/.test(t)
  );
}

/** What this browser says about the visitor, for `wantsQuizPath`. */
export interface QuizSignals {
  stored?: QuizIntent | null;
  attribution?: Pick<Attribution, "landingPage" | "utmTerm" | "utmContent" | "utmCampaign"> | null;
  /** The first quiz was already started from this browser: the path is done. */
  started?: QuizSession | null;
  /** A course a signup link named (lib/known-course): asked for after the quiz, it wins. */
  course?: SignupCourse | null;
}

/**
 * Whether a first run opens on "Upload your notes" (the quiz path) instead of
 * "Pick your course". Once the first quiz was started the path is spent: a
 * later first run (a subject removed, a second account in this browser)
 * shows the usual screen.
 */
export function wantsQuizPath(signals: QuizSignals, now: number): boolean {
  if (signals.started) return false;
  const s = signals.stored;
  // A named course (the grade calculator, a note page) chosen since the quiz intent: its Quick 5 starts instead.
  const c = signals.course;
  if (c && now - c.at >= 0 && now - c.at <= KNOWN_COURSE_TTL_MS && (!s || c.at >= s.at)) return false;
  if (s && now - s.at >= 0 && now - s.at <= QUIZ_INTENT_TTL_MS) return true;
  const a = signals.attribution;
  if (!a) return false;
  if (isQuizLandingPage(a.landingPage)) return true;
  return [a.utmTerm, a.utmContent, a.utmCampaign].some((text) => isQuizKeyword(text));
}

/** The first screen's opening view: the quiz path opens on the upload, everyone else on "start" (as before). */
export function firstRunMode(input: { firstRun: boolean; quiz: boolean; requested: "start" | "course" | "upload" | "paste" }): "start" | "course" | "upload" | "paste" {
  if (input.firstRun && input.quiz && input.requested === "start") return "upload";
  return input.requested;
}

/** The end screen of this session is the quiz path's first quiz (its full-session offer names the notes). */
export function isQuizPathSession(started: QuizSession | null | undefined, sessionId: string): boolean {
  return !!started && started.sessionId === sessionId;
}

// ---------- this browser ----------

const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Called by the landing page and by /signup?intent=quiz: keeps the intent through signup and the Google round trip. */
export function rememberQuizIntent(search?: string): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const found = search === undefined ? { at: now } : quizIntentFromQuery(search, now);
  if (!found) return;
  try {
    window.localStorage.setItem(QUIZ_INTENT_KEY, JSON.stringify(found));
  } catch {
    // Storage blocked: the attribution (landing page / keyword) may still say it.
  }
}

/**
 * Called by /signup with its query: `?intent=quiz` keeps the quiz intent;
 * `?intent=course` retires it (the course itself is kept by
 * `rememberSignupCourse`, which reads the same `course=`).
 */
export function rememberSignupIntent(search: string): void {
  const intent = signupIntentFromQuery(search, Date.now());
  if (intent?.kind === "quiz") rememberQuizIntent(search);
  else if (intent?.kind === "course") forgetQuizIntent();
}

/**
 * Called by the grade calculator before it leaves for Google (or /signup):
 * keeps the course, the same way a signup link's `course=` is kept, so the
 * first run starts its Quick 5 after the round trip.
 */
export function rememberCourseIntent(courseId: string): void {
  if (typeof window === "undefined") return;
  const found = signupCourseFromQuery(`course=${encodeURIComponent(courseId)}`, Date.now());
  if (!found) return;
  try {
    window.localStorage.setItem(SIGNUP_COURSE_KEY, JSON.stringify(found));
  } catch {
    // Storage blocked: the email link still carries ?course=.
  }
  forgetQuizIntent();
}

function forgetQuizIntent(): void {
  try {
    window.localStorage.removeItem(QUIZ_INTENT_KEY);
  } catch {
    // nothing to forget
  }
}

/** Everything this browser knows, for `wantsQuizPath`. */
export function readQuizSignals(attribution: Attribution | null): QuizSignals {
  if (typeof window === "undefined") return {};
  return {
    stored: parseQuizIntent(read(QUIZ_INTENT_KEY)),
    attribution,
    started: parseQuizSession(read(QUIZ_SESSION_KEY)),
    course: parseSignupCourse(read(SIGNUP_COURSE_KEY)),
  };
}

/** The quiz path's first quiz was made: its end screen offers the full session, and the path is not offered again. */
export function rememberQuizSession(workspaceId: string, sessionId: string): void {
  try {
    window.localStorage.setItem(QUIZ_SESSION_KEY, JSON.stringify({ workspaceId, sessionId, at: Date.now() }));
    window.localStorage.removeItem(QUIZ_INTENT_KEY);
  } catch {
    // Storage blocked: the end screen shows the usual hand-off.
  }
}

export function readQuizSession(): QuizSession | null {
  if (typeof window === "undefined") return null;
  return parseQuizSession(read(QUIZ_SESSION_KEY));
}
