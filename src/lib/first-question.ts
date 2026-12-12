/**
 * Question one while the rest is written (goscribe/server first-question.ts).
 *
 * Activation data (Dec 2026): 9 of 14 recent uploaders never answered a
 * question, some leaving during the 4-7 minute wait for the whole Quick 5.
 * The server now saves question one seconds after an upload, as the Quick 5's
 * MCQ activity with `pendingQuestions` set, while the session is still
 * `generating`; the rest are appended to the same activity as they land. An
 * uploaded question bank (past paper, MCQ sheet) is the session itself, its
 * questions as printed (`source: "question_bank"`).
 *
 * Pure parts (tested in first-question.test.ts): when the session page plays
 * instead of waiting, how many questions the quiz will have, when the card
 * waits for the next one, and the answers list as questions are appended.
 */
import type { McqContent } from "@/types";

interface ActivityLike {
  id: string;
  type: string;
  content: unknown;
}

interface SessionLike {
  generating?: boolean;
  quickStart?: boolean;
  activities: ActivityLike[];
}

/** The activity to play while the session is still being written: a Quick 5's streamed question one, else null (the wait screen). */
export function playableWhileWriting<A extends ActivityLike>(session: (SessionLike & { activities: A[] }) | null | undefined): A | null {
  if (!session?.generating || !session.quickStart) return null;
  const first = session.activities[0];
  if (!first || first.type !== "mcq") return null;
  const content = first.content as Partial<McqContent> | null;
  return Array.isArray(content?.questions) && content.questions.length > 0 ? first : null;
}

export function pendingOf(content: Pick<McqContent, "pendingQuestions"> | null | undefined): number {
  const n = content?.pendingQuestions;
  return typeof n === "number" && n > 0 ? Math.floor(n) : 0;
}

/** "Question 1 of 5" while four are still being written. */
export function totalQuestions(content: Pick<McqContent, "questions" | "pendingQuestions">): number {
  return content.questions.length + pendingOf(content);
}

/** On the last question there is, it is answered, and more are coming: the card waits for the next one. */
export function waitingForNext(input: { index: number; available: number; pending: number; revealed: boolean }): boolean {
  return input.pending > 0 && input.revealed && input.index >= input.available - 1;
}

/** The answers list grown with the questions (answers given so far kept); never shrunk. */
export function growAnswers(prev: (number | null)[], count: number): (number | null)[] {
  if (prev.length >= count) return prev;
  return [...prev, ...Array<number | null>(count - prev.length).fill(null)];
}

/** "From your file" on a question the student brought: its number in the file when known. */
export function fileQuestionLabel(t: (key: string) => string, content: Pick<McqContent, "source">, sourceNumber: number | undefined): string | null {
  if (content.source !== "question_bank") return null;
  return typeof sourceNumber === "number"
    ? t("firstQuestion.fromYourFileNumber").replace("{n}", String(sourceNumber))
    : t("firstQuestion.fromYourFile");
}
