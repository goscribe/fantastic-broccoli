/**
 * The end screen's score, so it agrees with the "Fix your mistakes" line
 * under it.
 *
 * The server's numbers count multiple-choice picks and flashcards. Written
 * work (worksheet parts, long answers) is marked too, and goes to Mistakes
 * when it loses marks, so a score without it could read "100%" right above
 * "Fix your 2 mistakes". Here the written marks join the score. Where
 * mistakes are waiting that the score still cannot see, the line says what
 * it covers and the result never reads as flawless.
 *
 * Pure: read from what the activities already keep to resume (their drafts).
 */
import { resultBand, type ResultBand } from "./session-result";

interface ScoredActivity {
  id: string;
  type: string;
  draft?: Record<string, unknown>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface WrittenMarks {
  /** Marks earned on the first try (a mark won back on a second try is still a mistake to fix). */
  got: number;
  outOf: number;
  /** One entry per marked written answer, in the order asked: true = full marks. */
  trail: boolean[];
}

/** First-try marks of one marking; null when it is not a marking of an answer. */
function marksOf(marking: unknown): { got: number; outOf: number } | null {
  if (!isRecord(marking)) return null;
  const outOf = num(marking.totalPoints);
  const achieved = num(marking.achievedPoints);
  if (outOf === null || achieved === null || outOf <= 0) return null;
  const first = isRecord(marking.recovery) ? num(marking.recovery.first) : null;
  const got = Math.min(outOf, Math.max(0, first === null ? achieved : Math.min(first, achieved)));
  return { got, outOf };
}

/**
 * The marks of every written answer that was marked: worksheet parts and
 * long answers. A part left blank (skipped, its model answer shown) was not
 * answered, so it is not in the score, like a quiz question never answered.
 */
export function writtenMarks(
  activities: ScoredActivity[],
  draftOf: (id: string, serverDraft?: Record<string, unknown>) => Record<string, unknown> | undefined = (_id, d) => d,
): WrittenMarks {
  const out: WrittenMarks = { got: 0, outOf: 0, trail: [] };
  const add = (marking: unknown) => {
    const m = marksOf(marking);
    if (!m) return;
    out.got += m.got;
    out.outOf += m.outOf;
    out.trail.push(m.got >= m.outOf);
  };
  for (const a of activities) {
    if (a.type !== "worksheet") continue;
    const draft = draftOf(a.id, a.draft);
    if (!isRecord(draft)) continue;
    // A long answer keeps one marking; a worksheet one per part ("step-part").
    add(draft.marking);
    if (isRecord(draft.markings)) {
      const skipped = isRecord(draft.skipped) ? draft.skipped : {};
      const keys = Object.keys(draft.markings).sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
      for (const key of keys) if (skipped[key] !== true) add((draft.markings as Record<string, unknown>)[key]);
    }
  }
  out.got = Math.round(out.got * 100) / 100;
  return out;
}

export interface EndScore {
  got: number;
  outOf: number;
  /** 0 to 1; null when nothing was marked. */
  accuracy: number | null;
  /** `answers`: one each ("4 of 5 right"). `marks`: written marks are in it ("9 of 12 marks"). */
  unit: "answers" | "marks";
  /** Marked answers, and how many were fully right: for the dots and "2 to fix". */
  items: number;
  itemsRight: number;
  /** Mistakes are waiting that these numbers do not show: the line says what it covers. */
  covers: "all" | "quizzes";
}

export function endScore(server: { answered: number; correct: number; mistakes?: number | null }, written: WrittenMarks): EndScore {
  const answered = Math.max(0, server.answered || 0);
  const correct = Math.max(0, Math.min(answered, server.correct || 0));
  const got = Math.round((correct + written.got) * 100) / 100;
  const outOf = answered + written.outOf;
  const items = answered + written.trail.length;
  const itemsRight = correct + written.trail.filter(Boolean).length;
  const unseen = (server.mistakes ?? 0) > 0 && outOf > 0 && got >= outOf;
  return {
    got,
    outOf,
    accuracy: outOf > 0 ? got / outOf : null,
    unit: written.outOf > 0 ? "marks" : "answers",
    items,
    itemsRight,
    covers: unseen ? "quizzes" : "all",
  };
}

/** The result's mood. Never "perfect" while there are mistakes to fix. */
export function endBand(score: EndScore): ResultBand {
  const band = resultBand(score.accuracy);
  return band === "perfect" && score.covers !== "all" ? "strong" : band;
}

/** The score as a whole per cent, rounded so that only a full score reads 100 and only an empty one reads 0. */
export function endPercent(score: EndScore): number | null {
  if (score.accuracy === null) return null;
  const pct = Math.round(score.accuracy * 100);
  if (pct >= 100 && score.got < score.outOf) return 99;
  if (pct <= 0 && score.got > 0) return 1;
  return pct;
}
