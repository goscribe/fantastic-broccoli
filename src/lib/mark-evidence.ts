import type { MarkedPoint } from "@/types";

/**
 * Where each mark came from, for the animated marking (marking-reveal.tsx).
 *
 * The marker can quote, per mark point, the words of the student's answer
 * that earned it (`evidence`; long answers have always had `quote`). The
 * quote is found here in the answer: an exact match first, then one that
 * ignores case and runs of white space. A quote that is not in the answer is
 * simply not highlighted: the point still shows in the list. The wrong words
 * are never highlighted.
 *
 * Pure helpers; the reveal's steps and timing live here too so they can be
 * tested without a browser.
 */

export interface TextSpan {
  start: number;
  end: number;
}

/** A character a quote may not be cut out of the middle of (letters, digits, and the marks that make up one). */
const WORD = /[\p{L}\p{N}\p{M}]/u;

/** A match must not start or end part-way through a word ("J" is not found in "Just"). */
function wholeWords(text: string, start: number, end: number): boolean {
  const before = start > 0 && WORD.test(text[start]) && WORD.test(text[start - 1]);
  const after = end < text.length && WORD.test(text[end - 1]) && WORD.test(text[end]);
  return !before && !after;
}

/** Lower-cased text with each run of white space as one space, and where each kept character came from. */
function loose(text: string): { norm: string; index: number[] } {
  let norm = "";
  const index: number[] = [];
  let space = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (!space) {
        norm += " ";
        index.push(i);
        space = true;
      }
      continue;
    }
    const low = ch.toLowerCase();
    // A character whose lower case is longer keeps one slot, so offsets stay aligned.
    norm += low.length === 1 ? low : ch;
    index.push(i);
    space = false;
  }
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    index.pop();
  }
  return { norm, index };
}

/**
 * Where `quote` sits in `answer` ([start, end) in the answer's own
 * characters), or null. Exact first, then ignoring case and white space.
 * `taken` spans (other points' quotes) are stepped over, so two points never
 * light up the same words.
 */
export function locateQuote(answer: string, quote: string | null | undefined, taken: readonly TextSpan[] = []): TextSpan | null {
  const q = (quote ?? "").trim().replace(/^["“”]+|["“”]+$/g, "").trim();
  if (!q || !answer) return null;
  const free = (s: TextSpan) => wholeWords(answer, s.start, s.end) && !taken.some((t) => s.start < t.end && s.end > t.start);

  for (let at = answer.indexOf(q); at >= 0; at = answer.indexOf(q, at + 1)) {
    const span = { start: at, end: at + q.length };
    if (free(span)) return span;
  }

  const needle = loose(q).norm;
  if (!needle) return null;
  const { norm, index } = loose(answer);
  for (let at = norm.indexOf(needle); at >= 0; at = norm.indexOf(needle, at + 1)) {
    const span = { start: index[at], end: index[at + needle.length - 1] + 1 };
    if (free(span)) return span;
  }
  return null;
}

export interface EvidenceSpan extends TextSpan {
  /** Index of the marking point these words earned. */
  point: number;
}

/** The words that earned a point: `evidence` from a marker that sends it, else the long-answer `quote`. */
export function evidenceOf(point: MarkedPoint): string {
  return (typeof point.evidence === "string" ? point.evidence : point.quote) ?? "";
}

/**
 * The spans to highlight: one per point that earned marks and whose quote is
 * really in the answer, none overlapping, in the order they are written.
 */
export function evidenceSpans(answer: string, points: readonly MarkedPoint[]): EvidenceSpan[] {
  const spans: EvidenceSpan[] = [];
  points.forEach((p, i) => {
    if (!(p.achievedPoints > 0)) return;
    const found = locateQuote(answer, evidenceOf(p), spans);
    if (found) spans.push({ ...found, point: i });
  });
  return spans.sort((a, b) => a.start - b.start);
}

export interface AnswerSegment {
  text: string;
  /** The marking point whose evidence this is; null for plain text. */
  point: number | null;
}

/** The answer cut into plain text and highlighted spans, in order. */
export function answerPieces(answer: string, spans: readonly EvidenceSpan[]): AnswerSegment[] {
  const out: AnswerSegment[] = [];
  let at = 0;
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    if (s.start < at) continue;
    if (s.start > at) out.push({ text: answer.slice(at, s.start), point: null });
    out.push({ text: answer.slice(s.start, s.end), point: s.point });
    at = s.end;
  }
  if (at < answer.length) out.push({ text: answer.slice(at), point: null });
  return out;
}

export interface RevealStep {
  /** "earned": a point lights up and its marks go to the score. "missing": what a point still needed is shown. */
  kind: "earned" | "missing";
  point: number;
  /** Marks this step adds to the score (0 for "missing"). */
  marks: number;
}

/**
 * The order the marking is revealed in: each point that earned marks (where
 * its words are in the answer first, in reading order; then the rest in
 * scheme order), then each point short of full marks.
 *
 * After a recovery `before` is what each point had already: only the marks
 * won back this time are steps, the rest are on screen from the start.
 */
export function revealSteps(points: readonly MarkedPoint[], spans: readonly EvidenceSpan[], before?: readonly number[]): RevealStep[] {
  const had = (i: number) => Math.max(0, before?.[i] ?? 0);
  const gained = (i: number) => Math.max(0, (points[i]?.achievedPoints ?? 0) - had(i));
  const lit = [...spans].sort((a, b) => a.start - b.start).map((s) => s.point);
  const order = [...lit, ...points.map((_, i) => i).filter((i) => !lit.includes(i))];
  const earned = order.filter((i) => gained(i) > 0).map((i): RevealStep => ({ kind: "earned", point: i, marks: gained(i) }));
  const missing = points
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.achievedPoints < p.point)
    .map(({ i }): RevealStep => ({ kind: "missing", point: i, marks: 0 }));
  return [...earned, ...missing];
}

/** About half a second a step, and never much more than three seconds in all. */
export const REVEAL_STEP_MS = 500;
export const REVEAL_MAX_MS = 3000;
export function revealStepMs(steps: number): number {
  if (steps <= 0) return 0;
  return Math.min(REVEAL_STEP_MS, Math.floor(REVEAL_MAX_MS / steps));
}

/** The score on show after `shown` steps, starting from what was already earned. */
export function scoreAfter(steps: readonly RevealStep[], shown: number, start = 0): number {
  const sum = steps.slice(0, Math.max(0, shown)).reduce((n, s) => n + s.marks, start);
  return Math.round(sum * 100) / 100;
}

/** "+1", "+0.5", "+2": what a point's chip says. */
export function plusLabel(marks: number): string {
  return `+${Math.round(marks * 100) / 100}`;
}
