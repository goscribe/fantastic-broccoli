/**
 * "Why didn't you use Scribe?": the answers the email's one-tap links carry
 * (goscribe/server src/lib/why-inactive.ts) and the rules of the page that
 * records them (/feedback/why). Pure, so they are tested.
 */

export const WHY_INACTIVE_ANSWERS = ["not_my_course", "too_slow", "not_sure", "later_exams", "other"] as const;
export type WhyInactiveAnswer = (typeof WHY_INACTIVE_ANSWERS)[number];

export const WHY_INACTIVE_LABELS: Record<WhyInactiveAnswer, string> = {
  not_my_course: "It wasn't for my course",
  too_slow: "Too slow / too many steps",
  not_sure: "I wasn't sure what to do",
  later_exams: "I'll use it closer to exams",
  other: "Something else",
};

/** What each answer's comment box asks, so the optional box is one easy question. */
export const WHY_INACTIVE_PROMPTS: Record<WhyInactiveAnswer, string> = {
  not_my_course: "Which course or exam are you studying?",
  too_slow: "Which step was too slow or too much?",
  not_sure: "What were you expecting to see first?",
  later_exams: "When are your exams?",
  other: "What happened?",
};

export const isWhyInactiveAnswer = (v: unknown): v is WhyInactiveAnswer =>
  typeof v === "string" && (WHY_INACTIVE_ANSWERS as readonly string[]).includes(v);

export const COMMENT_MAX = 2000;

/** The link's token and answer (`?t=…&a=…`), or why the page cannot record anything. */
export function parseWhyLink(search: string): { ok: true; token: string; answer: WhyInactiveAnswer } | { ok: false; reason: "missing" } {
  const q = new URLSearchParams(search);
  const token = (q.get("t") ?? "").trim();
  const answer = q.get("a");
  if (token.length < 10 || token.length > 500 || !isWhyInactiveAnswer(answer)) return { ok: false, reason: "missing" };
  return { ok: true, token, answer };
}

/**
 * Where "Pick your course" goes: home is the first screen ("Pick your
 * course") for a student who has not studied yet; signed out, the login
 * comes first and then home.
 */
export function pickCourseHref(signedIn: boolean): string {
  return signedIn ? "/" : `/login?redirect=${encodeURIComponent("/")}`;
}

/** The comment as sent: trimmed and capped; nothing to send when empty. */
export function cleanComment(text: string): string | null {
  const t = text.trim().slice(0, COMMENT_MAX).trim();
  return t ? t : null;
}
