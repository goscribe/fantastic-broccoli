/**
 * Pure helpers for a Quick 5's confidence question and its end screen.
 *
 * The confidence question is off by default (ASK_QUICK5_CONFIDENCE): a Quick
 * 5 starts straight on its questions, and the server picks them from the
 * student's history on the topic (goscribe/server topic-history.ts): 2 medium
 * + 3 hard, or one easier question first when the topic is going badly for
 * them. Kept here: what a rating would pick (an older server can still send
 * one), the skip memory it shares with the start step, and how the learner
 * did on the harder questions.
 */
import { CONFIDENCE_MAX, clampConfidence } from "./start-check";

/**
 * Whether "How confident are you?" is asked before a Quick 5 (on the start
 * step or its wait screen). Off: straight to the questions. The code path is
 * kept for a quick switch back.
 */
export const ASK_QUICK5_CONFIDENCE = false;

export type Quick5Path = "gentle" | "standard";
export type Quick5Difficulty = "easy" | "medium" | "hard";

/** The server's mixes for a rating: 0-4 one easier question first (and the notes), 5-10 the standard 2 medium + 3 hard. */
export function quick5Path(confidence: number): Quick5Path {
  return clampConfidence(confidence) <= 4 ? "gentle" : "standard";
}

/** "Skip" quiets the question for the subject (it is asked once per subject, in its first session). */
export function confidenceSkipKey(session: { workspaceId: string }): string {
  return `subject:${session.workspaceId}`;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export interface DifficultyResult {
  /** Medium and hard answers: the questions harder than an easy first one (shown as "harder questions", never "exam-level"). */
  examLevel: { right: number; total: number };
  hard: { right: number; total: number };
  /** The quiz showed an easy question (a student struggling on the topic); the standard mix has none. */
  easyShown: boolean;
}

/**
 * Right / total by difficulty over the session's answered MCQ questions
 * (their drafts' picks, as the answer trail reads them). Null when no
 * question carries a difficulty (anything but a new Quick 5).
 */
export function difficultyResults(
  activities: { id: string; type: string; content: unknown; draft?: Record<string, unknown> }[],
  draftOf: (id: string, serverDraft?: Record<string, unknown>) => Record<string, unknown> | undefined = (_id, d) => d,
): DifficultyResult | null {
  const out: DifficultyResult = { examLevel: { right: 0, total: 0 }, hard: { right: 0, total: 0 }, easyShown: false };
  let tagged = false;
  for (const a of activities) {
    if (a.type !== "mcq" || !isRecord(a.content)) continue;
    const questions = Array.isArray(a.content.questions) ? a.content.questions : [];
    const draft = draftOf(a.id, a.draft);
    const picks = isRecord(draft) && Array.isArray(draft.answersByQ) ? draft.answersByQ : [];
    questions.forEach((q, i) => {
      if (!isRecord(q)) return;
      const d = q.difficulty;
      if (d !== "easy" && d !== "medium" && d !== "hard") return;
      tagged = true;
      if (d === "easy") out.easyShown = true;
      const pick = picks[i] ?? q.userAnswer;
      if (typeof pick !== "number" || d === "easy") return;
      const right = pick === q.correctIndex ? 1 : 0;
      out.examLevel.total++;
      out.examLevel.right += right;
      if (d === "hard") {
        out.hard.total++;
        out.hard.right += right;
      }
    });
  }
  return tagged ? out : null;
}

/**
 * The end screen's line about how the harder questions went. With an easy
 * question first (struggling mix): the medium and hard ones, "harder
 * questions". Without one (the standard mix, all medium and hard): the hard
 * ones only, since "harder" than nothing would just repeat the score. Null
 * when nothing tagged was answered.
 */
export function quick5LevelLine(levels: DifficultyResult | null): { kind: "harder" | "hard"; right: number; total: number } | null {
  if (!levels) return null;
  const pick = levels.easyShown ? { kind: "harder" as const, ...levels.examLevel } : { kind: "hard" as const, ...levels.hard };
  return pick.total > 0 ? pick : null;
}

/**
 * "You said 7/10 → You got 3/5": the result is shown as the real count (right / answered), the same
 * numbers as the headline's "3 of 5 right", never rescaled to a second "/10" that reads like a count.
 * The verdict still compares the two on one scale.
 */
export function quick5SaidGot(confidence: number | null | undefined, correct: number, answered: number) {
  // Nothing was asked (the default now): no "You said" row at all, never a made-up rating.
  if (typeof confidence !== "number" || !(answered > 0)) return null;
  const said = clampConfidence(confidence);
  const diff = clampConfidence((correct / answered) * CONFIDENCE_MAX) - said;
  return { said, got: correct, of: answered, verdict: diff >= 2 ? ("better" as const) : diff <= -2 ? ("tougher" as const) : ("asExpected" as const) };
}
