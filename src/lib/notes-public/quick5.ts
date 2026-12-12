/**
 * The public notes page's Quick 5 with no account (/notes/<course>/<topic>/quick5):
 * five of Scribe's checked questions on the topic, scored on the server, then
 * claimed into the account at signup (server: anon.startNotes / anon.claim).
 * Pure helpers, so the rules are tested.
 */

/** Why the server refused a start (its message starts with one of these; server anon-limits.ts). */
export type Quick5Refusal =
  | "anon_disabled"
  | "anon_budget"
  | "anon_ip_limit"
  | "anon_browser_limit"
  | "anon_captcha_required"
  | "anon_locked";

const REFUSALS: readonly Quick5Refusal[] = [
  "anon_disabled",
  "anon_budget",
  "anon_ip_limit",
  "anon_browser_limit",
  "anon_captcha_required",
  "anon_locked",
];

export function quick5RefusalOf(message: string | null | undefined): Quick5Refusal | null {
  const head = (message ?? "").split(":", 1)[0].trim();
  return (REFUSALS as readonly string[]).includes(head) ? (head as Quick5Refusal) : null;
}

/** The server's message without its machine-readable prefix. */
export function quick5Message(message: string): string {
  return quick5RefusalOf(message) ? message.slice(message.indexOf(":") + 1).trim() : message;
}

/** The Quick 5 page of a topic page. */
export const quick5Path = (topicPagePath: string) => `${topicPagePath}/quick5`;

/**
 * Signup from the results: names the course and topic (home starts there if
 * nothing is claimed) and comes back to the Quick 5 page, which claims the
 * attempt and opens its results in the app. Google sign-in honours `redirect` too.
 */
export function quick5SignupHref(courseId: string, topicId: string, back: string, login = false): string {
  const params = new URLSearchParams(login ? { redirect: back } : { from: "notes", course: courseId, topic: topicId, redirect: back });
  return `/${login ? "login" : "signup"}?${params.toString()}`;
}

/* ---------------------- the attempt this browser holds ---------------------- */

/** The latest attempt, so a signup from anywhere (header, login) still claims it. */
export const PENDING_QUICK5_KEY = "scribe.notesQuick5.v1";
/** Same as the server's ANON_TTL_MS: an attempt is kept 7 days. */
export const PENDING_QUICK5_TTL_MS = 7 * 24 * 3600 * 1000;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const CATALOG_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;

export interface PendingQuick5 {
  attemptId: string;
  courseId: string;
  topicId: string;
  at: number;
}

export function encodePendingQuick5(p: PendingQuick5): string {
  return JSON.stringify(p);
}

export function decodePendingQuick5(raw: string | null | undefined, now: number): PendingQuick5 | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<PendingQuick5>;
    if (typeof p.attemptId !== "string" || !ID.test(p.attemptId)) return null;
    if (typeof p.courseId !== "string" || !CATALOG_ID.test(p.courseId)) return null;
    if (typeof p.topicId !== "string" || !CATALOG_ID.test(p.topicId)) return null;
    if (typeof p.at !== "number" || now - p.at > PENDING_QUICK5_TTL_MS || p.at > now + 60_000) return null;
    return { attemptId: p.attemptId, courseId: p.courseId, topicId: p.topicId, at: p.at };
  } catch {
    return null;
  }
}

/* --------------------------------- results --------------------------------- */

export interface Quick5Result {
  correct: number;
  total: number;
  /** Indexes of the questions answered wrong (skipped ones are wrong too). */
  wrong: number[];
}

export function quick5Result(questions: { correctIndex: number }[], answers: (number | null | undefined)[]): Quick5Result {
  const wrong = questions.flatMap((q, i) => (answers[i] === q.correctIndex ? [] : [i]));
  return { correct: questions.length - wrong.length, total: questions.length, wrong };
}

/** The headline over the score. */
export function quick5Headline(correct: number, total: number): string {
  if (total > 0 && correct === total) return "Full marks!";
  if (total > 0 && correct / total >= 0.6) return "Nice work";
  if (correct > 0) return "A good start";
  return "Now you know what to work on";
}

/** First index with no answer yet (where a resumed attempt picks up), or `total` when done. */
export function nextUnanswered(answers: (number | null | undefined)[], total: number): number {
  for (let i = 0; i < total; i++) if (answers[i] === null || answers[i] === undefined) return i;
  return total;
}
