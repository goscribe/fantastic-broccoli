/**
 * The contextual answer: what the student said, written the way a good
 * student would write it in the answer box. The server's model merges the
 * phrases into one answer (filler, repeats and false starts gone, the
 * corrected version kept); here the app checks it and finishes it:
 *
 * 1. `guardContextual`: only what they said (numbers, claim words, notation
 *    for a method they described). A result the model worked out is cut.
 * 2. `finishWorking`: the arithmetic they dictated worked out by the app's
 *    exact evaluator, and spoken notation set the question's way.
 * 3. When the check fails (or the server could not compose), the answer is
 *    the conservative phrase-by-phrase cleanup, as before.
 * 4. `layoutWorking`: last, and only for layout, a long chain of working is
 *    set one step per line with its "=" aligned (not in a one-line box).
 *    The check and the evaluator always see the chain on one line.
 */

import { guardContextual, type ContextFailure } from "./voice-context-guard";
import { finishWorking, flattenWorking, layoutWorking, notationIn } from "./voice-maths";
import { appendWritten } from "./voice-scribe";

/** One standing (not crossed-out) phrase: what was said, and its conservative line. */
export interface SpokenLine {
  /** The phrase as sent to the server (spoken notation already mapped: "E(X)"). */
  spoken: string;
  /** The phrase-by-phrase cleanup of it. */
  wrote: string;
  math: boolean;
}

export interface Contextual {
  text: string;
  /** "context": the merged answer passed the check; "fallback": the phrase-by-phrase lines. */
  source: "context" | "fallback";
  reason?: ContextFailure | "server";
}

/** The phrase-by-phrase cleanup, joined the way it used to go into the box. */
export function conservativeAnswer(lines: SpokenLine[], singleLine = false): string {
  return lines.reduce((value, l) => appendWritten(value, l.wrote, l.math ? "math" : "prose", singleLine), "");
}

/** Everything they said, as one transcript for the checks. */
export const spokenTranscript = (lines: SpokenLine[]) => lines.map((l) => l.spoken).join(" ");

/**
 * The answer to show and write: the server's merged answer when it passes
 * the check, finished by the app's evaluator; otherwise the conservative
 * lines. `question` is the stem and part (for notation only here).
 */
export function contextualAnswer(
  reply: { text: string; fallback?: boolean } | null,
  lines: SpokenLine[],
  question: string,
  singleLine = false,
): Contextual {
  const layout = (text: string) => (singleLine ? text : layoutWorking(text));
  const fallback = (reason: Contextual["reason"]): Contextual => ({ text: layout(conservativeAnswer(lines, singleLine)), source: "fallback", reason });
  if (!lines.length) return { text: "", source: "context" };
  if (!reply || reply.fallback) return fallback("server");
  const transcript = spokenTranscript(lines);
  // Working the model already laid out is checked as the one chain it is.
  const checked = guardContextual(flattenWorking(reply.text), transcript, question);
  if (!checked.ok) return fallback(checked.reason);
  // Nothing to write from a merged answer while the phrases say something: keep their lines.
  if (!checked.text) return lines.some((l) => l.wrote.trim()) ? fallback("server") : { text: "", source: "context" };
  let text = finishWorking(checked.text, transcript, notationIn(question)).trim();
  if (singleLine) text = text.replace(/\s*\n\s*/g, " ");
  return { text: layout(text), source: "context" };
}

/**
 * The answer that goes into the box for a part: a hand-edited answer stays
 * as edited, and what was said after the edit is added under it.
 */
export function partAnswer(edited: string | null, after: string, singleLine = false): string {
  if (edited === null) return after;
  if (!after.trim()) return edited;
  if (!edited.trim()) return after;
  return singleLine ? `${edited.trim()} ${after.trim()}` : `${edited.replace(/\s+$/, "")}\n${after.trim()}`;
}
