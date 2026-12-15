import type { McqContent, WorksheetContent } from "@/types";
import { promptWithoutMarks } from "./worksheet-flow";

/**
 * The session copilot's chat logic, kept out of the component so it can be
 * tested: which suggestion chips to offer, the step-by-step hint ladder, the
 * answer-leak guard on what the app sends, how a reply is cut into short
 * bubbles, a lettered quick-check question inside a reply, quoted note
 * snippets cut without splitting a `$…$`, `$$…$$` or `**…**` pair, and which
 * question the panel names at its top.
 */

/**
 * Where the student is on the item on screen. "answered": answered, but the
 * page does not know whether it was right (e.g. a Why? on a revisited question).
 * "none": nothing gradable on screen (a reading, the plan overview).
 */
export type ItemStatus = "none" | "unanswered" | "wrong" | "right" | "answered";

export type CopilotIntent = "hint" | "why";

export interface Chip {
  id: string;
  /** What the chip and the student's bubble say. */
  label: string;
  /** What is sent to the copilot (the label when absent). */
  message?: string;
  intent?: CopilotIntent;
}

/** How many hints the ladder gives before it stops offering another. */
export const MAX_HINTS = 3;

const isAnswered = (s: ItemStatus) => s === "wrong" || s === "right" || s === "answered";

/**
 * ANSWER GUARD (client side). The server is the real guard: it leaves the
 * answer key out for an unanswered item and tells the model hints only (see
 * the server's copilot-answer-guard.ts). The app adds two things on top:
 * it never sends a "why" for an item it knows is unanswered (a "why" asks
 * the copilot to explain the answer), and it never offers a chip that asks
 * for the answer before the student has answered (`chipsFor`).
 */
export function safeIntent(intent: CopilotIntent | undefined, status: ItemStatus): CopilotIntent | undefined {
  if (intent === "why" && status === "unanswered") return "hint";
  return intent;
}

/** Chip wording that asks for, or explains, the answer itself. Never offered before the student answers. */
export const ANSWER_SEEKING = /\b(answer|why|wrong|right|solution|solve it|correct)\b/i;

/** The "why" chips: a "Why?" tapped on the question itself counts as one of them (components/ai/copilot.tsx). */
export const WHY_CHIPS: readonly string[] = ["why", "why-wrong", "why-right"];

/** Chips that still make sense after being tapped once (the hint chip changes id per rung). */
const REPEATABLE = new Set(["simpler", "another", "quiz", "similar", "harder", "try-similar"]);

/** The hint chip for the next rung of the ladder, or null once all hints are out. */
export function hintChip(hintsGiven: number): Chip | null {
  if (hintsGiven >= MAX_HINTS) return null;
  const n = hintsGiven + 1;
  return {
    id: `hint-${n}`,
    label: n === 1 ? "Give me a hint" : `Next hint (${n} of ${MAX_HINTS})`,
    intent: "hint",
    message: hintMessage(n),
  };
}

/** What a hint tap sends: the first uses the server's own wording; later ones ask for one step more. */
export function hintMessage(n: number): string | undefined {
  if (n <= 1) return undefined;
  return `Give me hint ${n} of ${MAX_HINTS} for this question: one step further than your last hint, still without giving the answer or the correct option.`;
}

const EXPLAIN: Chip = { id: "explain", label: "Explain the idea", message: "Explain the idea behind this question in simple words, without giving away the answer." };
const SIMILAR: Chip = { id: "similar", label: "Show a similar example", message: "Show me a similar worked example with different numbers, not this question." };
const QUIZ: Chip = { id: "quiz", label: "Quiz me on this", message: "Quiz me with one short multiple-choice question on this idea (options A, B, C), then wait for my answer." };
/** After "Why?": one fresh question on the same thing, for the student to do themselves (not a worked example). */
const TRY_SIMILAR: Chip = {
  id: "try-similar",
  label: "Try one like it",
  message: "Give me one new question like the one I just did: the same skill, with different numbers or a different example. One question only, with no hints and no working. Wait for my reply, then mark it and tell me what to fix.",
};
const SIMPLER: Chip = { id: "simpler", label: "Simpler please", message: "Say that again more simply, in two or three short sentences." };
const ANOTHER: Chip = { id: "another", label: "Another example", message: "Give me another example of this, with different numbers." };

/**
 * The chips under the chat, for where the student is. `replied`: Scribe has
 * answered at least once in this chat (adds follow-ups like "Simpler please").
 * Before an answer it only offers hints, the idea and a similar example.
 */
export function chipsFor(input: {
  status: ItemStatus;
  hintsGiven: number;
  replied: boolean;
  /** False on the workspace Copilot page (no session open). */
  inSession: boolean;
  /** Chips already tapped for this item: one-off ones ("Why was I wrong?") are not offered again. */
  used?: readonly string[];
}): Chip[] {
  const { status, hintsGiven, replied, inSession, used = [] } = input;
  const followUps = replied ? [SIMPLER, ANOTHER] : [];
  let chips: Chip[];
  if (!inSession) chips = followUps;
  else if (status === "unanswered") {
    const hint = hintChip(hintsGiven);
    chips = [...(hint ? [hint] : []), ...(replied ? [SIMPLER] : []), EXPLAIN, SIMILAR];
  } else if (status === "wrong") {
    chips = [{ id: "why-wrong", label: "Why was I wrong?", intent: "why" }, TRY_SIMILAR, QUIZ, SIMILAR, ...(replied ? [SIMPLER] : [])];
  } else if (status === "right") {
    chips = [{ id: "why-right", label: "Why is that right?", intent: "why" }, QUIZ, { id: "harder", label: "Show a harder one", message: "Show me a harder example of the same idea, worked through." }];
  } else if (status === "answered") {
    chips = [{ id: "why", label: "Why is that the answer?", intent: "why" }, TRY_SIMILAR, QUIZ, SIMILAR];
  } else {
    chips = [...followUps, { id: "explain-simply", label: "Explain this simply", message: "Explain what's on my screen simply, in a few short sentences." }, QUIZ, { id: "worked", label: "Show a worked example", message: "Show me a short worked example of this." }];
  }
  // One of each, none already asked, four at most.
  const seen = new Set<string>(used.filter((id) => !REPEATABLE.has(id)));
  return chips.filter((c) => !seen.has(c.id) && seen.add(c.id)).slice(0, 4).map((c) => ({ ...c, intent: safeIntent(c.intent, status) }));
}

/**
 * What a chip says in the student's language, by its id (lib/i18n/copilot-chat.ts).
 * Display only: chipsFor and what a chip sends stay English. A chip with no
 * translation (the workspace starters) keeps its own label.
 */
export function localChipLabel(c: Chip, t: (key: string) => string): string {
  const hint = c.id.match(/^hint-(\d+)$/);
  if (hint) {
    const n = Number(hint[1]);
    return n === 1 ? t("copilotChat.chip.hint") : t("copilotChat.chip.nextHint").replace("{n}", String(n)).replace("{max}", String(MAX_HINTS));
  }
  const key = `copilotChat.chip.${c.id}`;
  const label = t(key);
  return label === key ? c.label : label;
}

/** True when the chips could never reveal or ask for the answer: used by the tests. */
export function chipsAreSafe(chips: Chip[], status: ItemStatus): boolean {
  if (isAnswered(status) || status === "none") return true;
  return chips.every((c) => c.intent !== "why" && !ANSWER_SEEKING.test(c.label) && !ANSWER_SEEKING.test((c.message ?? "").replace(/without giving (away )?the answer( or the correct option)?/gi, "")));
}

// ---------------------------------------------------------------------------
// Replies as short chunks

/** Index ranges of math (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`) in a string, so cuts can avoid them. */
function mathRanges(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const re = /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?:\\\$|[^$\n])+?(?<!\\)\$/g;
  for (const m of text.matchAll(re)) out.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  return out;
}

const inRanges = (i: number, ranges: Array<[number, number]>) => ranges.some(([a, b]) => i > a && i < b);

/** Splits a long paragraph at sentence ends outside math, into pieces of at least `min` characters. */
export function splitSentences(text: string, min = 140): string[] {
  const ranges = mathRanges(text);
  const pieces: string[] = [];
  let start = 0;
  for (const m of text.matchAll(/[.!?](?=\s+[A-Z(])/g)) {
    const end = (m.index ?? 0) + 1;
    if (inRanges(end - 1, ranges) || end - start < min) continue;
    // Leave a decent tail rather than a stub.
    if (text.length - end < min * 0.6) break;
    pieces.push(text.slice(start, end).trim());
    start = end;
  }
  pieces.push(text.slice(start).trim());
  return pieces.filter(Boolean);
}

const isList = (b: string) => /^\s*(?:[-*+]|\d+[.)])\s+/.test(b);
const isDisplayMath = (b: string) => /^\s*(?:\$\$[\s\S]*\$\$|\\\[[\s\S]*\\\])\s*$/.test(b);
const isHeading = (b: string) => /^\s*#{1,6}\s/.test(b);
const isTableOrCode = (b: string) => /^\s*(?:\||```)/.test(b);

/**
 * Cuts a reply into short chunks, one bubble each: at blank lines, keeping a
 * lead-in ("So you divide out the repeats:") with what it introduces, display
 * maths with its sentence, a heading with its paragraph and a list in one
 * piece; a paragraph over `long` characters splits at sentence ends outside
 * the maths. Code fences and `$$` blocks are never split.
 */
export function chunkReply(text: string, long = 360): string[] {
  // Blocks at blank lines, but never inside a code fence or a $$ block.
  const blocks: string[] = [];
  let buf: string[] = [];
  let fence = false;
  let dollars = false;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s*```/.test(line)) fence = !fence;
    else if (!fence && ((line.match(/\$\$/g) ?? []).length % 2 === 1)) dollars = !dollars;
    if (!line.trim() && !fence && !dollars) {
      if (buf.length) blocks.push(buf.join("\n"));
      buf = [];
    } else buf.push(line);
  }
  if (buf.length) blocks.push(buf.join("\n"));

  const merged: string[] = [];
  for (const b of blocks) {
    const prev = merged[merged.length - 1];
    const joinPrev =
      prev !== undefined &&
      (/:\s*$/.test(prev) || isHeading(prev) || isDisplayMath(b) || (isList(b) && isList(prev.split("\n").pop() ?? "")));
    if (joinPrev) merged[merged.length - 1] = `${prev}\n\n${b}`;
    else merged.push(b);
  }

  return merged.flatMap((b) =>
    b.length > long && !b.includes("\n") && !isList(b) && !isTableOrCode(b) ? splitSentences(b) : [b],
  );
}

// ---------------------------------------------------------------------------
// A quick check inside a reply

export interface QuickCheck {
  stem: string;
  options: Array<{ letter: string; text: string }>;
  after: string;
}

const OPTION_LINE = /^\s*(?:[-*]\s+)?(?:\*\*)?\(?([A-Ea-e])[).:](?:\*\*)?\s+(.+?)\s*$/;

/**
 * A lettered multiple-choice question at the end of a reply ("A) 10 / B) 20 /
 * C) 25" on their own lines), so the chat can show the options as buttons.
 * Needs two to five consecutive options starting at A; returns null otherwise.
 */
export function parseQuickCheck(text: string): QuickCheck | null {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (let start = 0; start < lines.length; start++) {
    const first = lines[start].match(OPTION_LINE);
    if (!first || first[1].toUpperCase() !== "A") continue;
    const options: QuickCheck["options"] = [];
    let end = start;
    for (let j = start; j < lines.length; j++) {
      if (!lines[j].trim()) continue; // blank lines between options are fine
      const m = lines[j].match(OPTION_LINE);
      if (!m || m[1].toUpperCase() !== String.fromCharCode(65 + options.length)) break;
      options.push({ letter: m[1].toUpperCase(), text: m[2] });
      end = j + 1;
    }
    if (options.length < 2 || options.length > 5) continue;
    const stem = lines.slice(0, start).join("\n").trim();
    if (!stem) return null;
    return { stem, options, after: lines.slice(end).join("\n").trim() };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Quoted note snippets

/**
 * Where the unclosed `$`, `$$` or `**` starts in `text`, or -1 when every pair
 * is closed. `$` followed by a number and a space ("costs $5 each") is money,
 * not maths.
 */
export function unclosedMarker(text: string): number {
  let open: { at: number; kind: "$" | "$$" | "**" } | null = null;
  let boldAt = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (open && (open.kind === "$" || open.kind === "$$")) {
      if (open.kind === "$$" && text.startsWith("$$", i)) {
        open = null;
        i++;
      } else if (open.kind === "$" && c === "$") open = null;
      continue;
    }
    if (text.startsWith("$$", i)) {
      open = { at: i, kind: "$$" };
      i++;
    } else if (c === "$") {
      if (/^\$\d[\d,.]*(?:\s|$|[;:!?)])/.test(text.slice(i)) && !text.slice(i + 1).includes("$")) continue;
      open = { at: i, kind: "$" };
    } else if (text.startsWith("**", i)) {
      boldAt = boldAt < 0 ? i : -1;
      i++;
    }
  }
  const at = [open?.at ?? -1, boldAt].filter((n) => n >= 0);
  return at.length ? Math.min(...at) : -1;
}

/**
 * A quoted note passage that never splits a `$…$`, `$$…$$` or `**…**` pair.
 * Whitespace is collapsed and the text is cut near `max` at a sentence end
 * where it can be. If the cut lands inside a pair, it moves to the pair's
 * closing marker when that is within `reach` characters, otherwise to just
 * before the pair opens. A passage cut short ends with "…". Snippets that
 * arrive already cut (older servers, saved history) are repaired the same way.
 */
export function cutSnippet(content: string, max = 220, reach = 80): string {
  let text = content.replace(/\s+/g, " ").trim();
  let cutShort = false;
  if (/(…|\.\.\.)$/.test(text)) {
    text = text.replace(/\s*(…|\.\.\.)$/, "");
    cutShort = true;
  }
  if (text.length > max) {
    let cut = text.slice(0, max);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
    if (end > max * 0.5) cut = cut.slice(0, end + 1);
    else {
      const space = cut.lastIndexOf(" ");
      if (space > 0) cut = cut.slice(0, space);
    }
    // Inside a pair: reach for its close, or step back before it.
    const open = unclosedMarker(cut);
    if (open >= 0) {
      const extended = extendToClose(text, cut.length, reach);
      cut = extended !== null && unclosedMarker(extended) < 0 ? extended : cut.slice(0, open);
    }
    cutShort = cut.length < text.length;
    text = cut;
  }
  // Still unbalanced (it arrived cut): trim to before the open pair.
  for (let open = unclosedMarker(text); open >= 0; open = unclosedMarker(text)) {
    text = text.slice(0, open);
    cutShort = true;
  }
  text = text.replace(/[\s,;:(–—-]+$/, "");
  return cutShort && text ? `${text}…` : text;
}

/** The text up to the end of the marker that closes the pair open at `from`, if it is within `reach`. */
function extendToClose(text: string, from: number, reach: number): string | null {
  for (let i = from; i <= Math.min(text.length, from + reach); i++) {
    const candidate = text.slice(0, i);
    if (unclosedMarker(candidate) < 0 && /[$*]$/.test(candidate)) return candidate;
  }
  return null;
}

/** The question (and part) on screen in a session, as the copilot's header names it. */
export interface ScreenItem {
  /** Changes whenever the question, or the part of it, on screen changes. */
  key: string;
  number: number;
  /** The part's label ("b") when one part of a question with several is on screen. */
  part?: string;
  /** The question as the student reads it, on one line. */
  text?: string;
}

const oneLine = (s: string | undefined) => s?.replace(/\s+/g, " ").trim() || undefined;

/**
 * What an activity shows right now: question `index` and, on a worksheet
 * that shows one part at a time, part `partIndex`. A multiple-choice question
 * gives its text; a worksheet question gives the part on screen, or with
 * every part on screen its stem (its only part when it has just one).
 */
export function screenItem(
  activity: { id: string; type: string; content: unknown },
  index: number,
  partIndex?: number,
): ScreenItem {
  const whole = { key: `${activity.id}:${index}`, number: index + 1 };
  if (activity.type === "mcq") {
    return { ...whole, text: oneLine((activity.content as McqContent).questions?.[index]?.question) };
  }
  if (activity.type === "worksheet") {
    const step = (activity.content as WorksheetContent).steps?.[index];
    if (!step) return whole;
    const prompt = (i: number) => oneLine(promptWithoutMarks(step.parts[i].prompt, step.parts[i].marks ?? 1));
    if (partIndex !== undefined && step.parts.length > 1 && step.parts[partIndex]) {
      return { key: `${whole.key}:${partIndex}`, number: whole.number, part: step.parts[partIndex].label, text: prompt(partIndex) };
    }
    return { ...whole, text: step.parts.length === 1 ? prompt(0) : oneLine(step.intro) ?? oneLine(step.title) };
  }
  return whole;
}

/**
 * The question pinned at the top of the copilot ("Question 3 (b) · Explain…"):
 * always the one on screen. A Hint / Why? request brings its own line
 * (`ask.pinned`) and stays set until the panel closes, so it is only shown
 * while its question (`ask.itemKey`) is still the one on screen.
 *
 * Prod (Dec 2026): on question 3 of a worksheet the panel said it was helping
 * with question three under question one's prompt, left from an earlier Hint.
 */
export function pinnedQuestion(input: {
  item?: { key: string; number?: number; part?: string; text?: string };
  ask?: { pinned?: string; itemKey?: string };
  /** "Question {n}" and "This question", in the student's language. */
  questionN: string;
  thisQuestion: string;
}): string | undefined {
  const { item, ask } = input;
  if (item?.text) {
    const name = item.number ? input.questionN.replace("{n}", String(item.number)) : input.thisQuestion;
    return `${name}${item.part ? ` (${item.part})` : ""} · ${item.text}`;
  }
  const sameQuestion = ask?.itemKey === undefined ? !item : ask.itemKey === item?.key;
  return ask?.pinned && sameQuestion ? ask.pinned : undefined;
}
