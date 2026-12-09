// Kept in step with the server's voice-context-guard.ts (goscribe/server): the app runs the same check on every
// contextual answer, so an older or misbehaving server can never put work the student did not say into the answer box.

/**
 * The contextual answer is written by a model from everything the student
 * said, with the question as context. It may drop filler, merge phrases and
 * set maths as notation, but the work must stay theirs. This check is the
 * deterministic gate after the model:
 *
 * - numbers: every number must have been spoken. In a maths chain
 *   "A = B = C" a later pure-arithmetic step with unspoken numbers is a result
 *   the model worked out: it is cut, and the app's own exact evaluator works
 *   the sum out again from the spoken numbers. Anywhere else an unspoken
 *   number fails the answer.
 * - words: every word that carries meaning must be traceable to the speech
 *   (the same word, or another form of it: "swells" for "swell"). Only
 *   connecting words ("the", "because", "therefore") may be added. Negations
 *   ("not", "no") always need to have been said.
 * - notation: writing the method they described as notation is allowed
 *   ("multiply each by its probability and add" → \sum x P(X=x)); every
 *   symbol needs the spoken evidence for it (\sum needs adding, P( needs a
 *   probability, E( an expectation, \frac a division, ^2 a square…). A
 *   formula for a method they never described fails.
 *
 * Failing returns ok: false, and the caller falls back to the conservative
 * phrase-by-phrase cleanup. Deterministic and cheap; no model involved.
 */

import { spokenNumbers } from "./voice-literal";

export type ContextFailure = "number" | "word" | "notation" | "length";

export interface ContextCheck {
  ok: boolean;
  /** The answer that may be written: the model's, with worked-out results it added cut. Empty when not ok. */
  text: string;
  /** Something was cut (a result the app will work out again). */
  trimmed: boolean;
  /** Why it failed. */
  reason?: ContextFailure;
  /** The word, number or symbol that failed it (for tests; never logged). */
  detail?: string;
}

/* ----------------------------- the speech ----------------------------- */

const LETTER_NAMES: Record<string, string> = {
  ex: "x", why: "y", zed: "z", zee: "z", bee: "b", see: "c", sea: "c", dee: "d", ee: "e", eff: "f", gee: "g",
  aitch: "h", jay: "j", kay: "k", el: "l", em: "m", en: "n", oh: "o", pee: "p", queue: "q", cue: "q", ar: "r",
  es: "s", tee: "t", you: "u", vee: "v",
};

/** Unit symbols and the spoken words that allow them. */
const UNIT_WORDS: Record<string, RegExp> = {
  cm: /centimet/, mm: /millimet/, km: /kilomet/, m: /\bmet(re|er)s?\b|\bm\b/, kg: /kilo/, g: /\bgrams?\b/,
  s: /\bseconds?\b|\bs\b/, ms: /millisecond|metres? per second|meters? per second/, n: /newton/, j: /joule/,
  w: /watt/, v: /volt/, a: /amp/, mol: /\bmol/, k: /kelvin/, l: /lit(re|er)/, ml: /millilit/, h: /hours?/,
  min: /minutes?/, hz: /hertz/, pa: /pascal/,
};

/** Words that only connect or point: a contextual answer may add them. Never a negation, never a claim. */
const CONNECTIVES = new Set(
  (
    "a an the this that these those it its it's they them their there here which who whose what where when " +
    "is are was were be been being am has have had do does did will would can could should may might must " +
    "and or but so then than as because since therefore hence thus also too both each either " +
    "of to in into on onto at by for from with within through via per about over under " +
    "i i'm my we our you your he she his her one ones first second next finally " +
    "if whether how why while"
  ).split(" "),
);

function speechWords(transcript: string): string[] {
  return transcript
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/(\d)(\p{L})/gu, "$1 $2")
    .split(/[^\p{L}\p{N}']+/u)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

/** A rough stem: "swells", "swelling", "swelled" → "swell"; "probabilities" → "probabiliti". */
function stem(word: string): string {
  let w = word.toLowerCase().replace(/'s$/, "");
  for (const suffix of ["ing", "ies", "ied", "ed", "es", "s", "ly"]) {
    if (w.length - suffix.length >= 3 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w.replace(/e$/, "");
}

interface Speech {
  words: Set<string>;
  stems: Set<string>;
  letters: Set<string>;
  numbers: Set<string>;
  text: string;
}

function readSpeech(transcript: string): Speech {
  const words = new Set(speechWords(transcript));
  // "there's" also says "there"; "isn't" says "not".
  for (const w of [...words]) {
    const m = /^(\p{L}+)'(s|re|ve|ll|d|t|m)$/u.exec(w);
    if (m) words.add(m[1]);
    if (/n't$/.test(w)) words.add("not");
  }
  const letters = new Set<string>();
  for (const w of words) {
    if (w.length === 1 && /\p{L}/u.test(w)) letters.add(w);
    if (LETTER_NAMES[w]) letters.add(LETTER_NAMES[w]);
  }
  return { words, stems: new Set([...words].map(stem)), letters, numbers: spokenNumbers(transcript), text: transcript.toLowerCase() };
}

function wordSaid(word: string, speech: Speech): boolean {
  const w = word.toLowerCase().replace(/[’]/g, "'");
  if (speech.words.has(w)) return true;
  if (UNIT_WORDS[w]?.test(speech.text)) return true;
  const s = stem(w);
  if (speech.stems.has(s)) return true;
  // Longer forms of a said word and back: "permeable" / "permeability".
  return [...speech.stems].some((x) => x.length >= 5 && s.length >= 5 && (x.startsWith(s) || s.startsWith(x)) && Math.abs(x.length - s.length) <= 3);
}

/* ------------------------------- evidence ------------------------------- */

/** What the student described, from their words: the evidence each symbol needs. */
const EVIDENCE = {
  add: /\b(add\w*|sum\w*|plus|total\w*|altogether|together)\b|\+/,
  multiply: /\b(multipl\w*|times|product\w*|lots of)\b|\*|×/,
  divide: /\b(divid\w*|over|out of|per|split|shared?|half|halves|thirds?|quarters?|fraction\w*)\b|\/|÷/,
  probability: /\b(probabilit\w*|chances?|likelihood|likely)\b|\bp\s*\(/,
  expectation: /\b(expect\w*|mean|average)\b|\be\s*\(/,
  variance: /\bvar(iance)?\b/,
  deviation: /\bstandard deviation\b|\bsd\b/,
  square: /\b(squared?|squares|power)\b|\^/,
  root: /\broots?\b/,
  approx: /\b(about|roughly|approx\w*|around|round\w*|nearly|estimat\w*)\b|≈/,
  compare: /\b(less|more|greater|bigger|smaller|at least|at most|fewer|than|equal\w*|maximum|minimum)\b/,
  plusMinus: /\bplus or minus\b|±/,
};
type Evidence = keyof typeof EVIDENCE;

/** LaTeX commands and the evidence each needs ("" when it is only layout). */
const COMMANDS: Record<string, Evidence | ""> = {
  times: "multiply", cdot: "multiply", div: "divide", frac: "divide", dfrac: "divide", tfrac: "divide",
  sum: "add", sqrt: "root", approx: "approx", pm: "plusMinus",
  le: "compare", leq: "compare", ge: "compare", geq: "compare", lt: "compare", gt: "compare", ne: "compare", neq: "compare",
  left: "", right: "", quad: "", qquad: "", ldots: "", dots: "", cdots: "", text: "", mathrm: "", mathit: "", mathbf: "",
  operatorname: "", displaystyle: "", big: "", Big: "",
};

/** Notation tokens and the evidence each needs. */
const TOKENS: Array<[RegExp, Evidence]> = [
  [/\bVar\s*\(/g, "variance"],
  [/\bSD\s*\(/g, "deviation"],
  [/(?<![A-Za-z\\])E\s*\(/g, "expectation"],
  [/(?<![A-Za-z\\])P\s*\(/g, "probability"],
];

/** The question's random variables ("X"), read from its notation: the letters an answer may use for them. */
export function questionVariables(question: string): Set<string> {
  const out = new Set<string>();
  for (const m of question.matchAll(/\b(?:E|Var|P|SD)\s*\(\s*([A-Z])\b/g)) out.add(m[1]);
  for (const m of question.matchAll(/random variables?\s+\$?([A-Z])\b/g)) out.add(m[1]);
  return out;
}

/* -------------------------------- checking -------------------------------- */

const NUMBER = /\d+(?:\.\d+)?|\.\d+/g;
const norm = (n: string) => String(Number(Number(n).toFixed(10)));

function numbersIn(text: string): string[] {
  return (text.replace(/\\[a-zA-Z]+/g, " ").match(NUMBER) ?? []).map(norm);
}

/** Split maths on its top-level "=", outside braces and brackets. */
function splitEquals(math: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of math) {
    if ("{([".includes(c)) depth++;
    if ("})]".includes(c)) depth--;
    if (depth === 0 && c === "=") {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/** Arithmetic only: numbers, operators, brackets and \frac/\times-style commands; no letters. */
function pureArithmetic(seg: string): boolean {
  const rest = seg.replace(/\\(?:times|cdot|div|frac|dfrac|tfrac|left|right)\b/g, " ").replace(/\\[,;! ]/g, " ");
  return /\d/.test(rest) && !/[A-Za-z\\]/.test(rest);
}

type Verdict = { ok: true } | { ok: false; reason: ContextFailure; detail: string };
const fail = (reason: ContextFailure, detail: string): Verdict => ({ ok: false, reason, detail });
const OK: Verdict = { ok: true };

/** Symbols in a piece of maths: each command, notation token and letter needs its evidence. */
function checkSymbols(math: string, speech: Speech, variables: Set<string>): Verdict {
  const has = (e: Evidence) => EVIDENCE[e].test(speech.text);
  // \text{…} holds words: they are checked as words.
  for (const m of math.matchAll(/\\(?:text|mathrm|operatorname|mathit|mathbf)\s*\{([^}]*)\}/g)) {
    const v = checkWords(m[1], speech, variables, true);
    if (!v.ok) return v;
  }
  let body = math.replace(/\\(?:text|mathrm|operatorname|mathit|mathbf)\s*\{[^}]*\}/g, " ");
  for (const m of body.matchAll(/\\([a-zA-Z]+)/g)) {
    const name = m[1];
    if (name in COMMANDS) {
      const need = COMMANDS[name];
      if (need && !has(need)) return fail("notation", `\\${name}`);
    } else if (!speech.words.has(name.toLowerCase())) {
      // \pi, \sin, \theta, \log, \int…: only when they said it.
      return fail("notation", `\\${name}`);
    }
  }
  body = body.replace(/\\[a-zA-Z]+/g, " ");
  // A sum of products written as notation ("\sum x P(X=x)") needs them to have described multiplying.
  if (/\\sum/.test(math) && /\\sum[^=]*?[A-Za-z0-9})]\s*(?:\\[,;]|\\cdot|\\times)?\s*P\s*\(/.test(math) && !has("multiply")) {
    return fail("notation", "\\sum x P(X=x)");
  }
  // Powers: "^2" needs a square or a power said; ^{…} with a letter is a formula of its own.
  if (/\^/.test(body) && !has("square")) return fail("notation", "^");
  for (const [re, need] of TOKENS) {
    re.lastIndex = 0;
    if (re.test(body) && !has(need)) return fail("notation", re.source);
    body = body.replace(re, "(");
  }
  for (const m of body.matchAll(/[A-Za-z]+/g)) {
    const w = m[0];
    if (w.length > 1) {
      if (!wordSaid(w, speech)) return fail("word", w);
      continue;
    }
    const lower = w.toLowerCase();
    if (speech.letters.has(lower) || UNIT_WORDS[lower]?.test(speech.text)) continue;
    // P for a probability they talked about, E for an expectation.
    if ((w === "P" && has("probability")) || (w === "E" && has("expectation"))) continue;
    // The question's own random variable, used in notation they described.
    if ([...variables].some((v) => v.toLowerCase() === lower) && (has("probability") || has("expectation") || has("variance"))) continue;
    return fail("notation", w);
  }
  return OK;
}

/** Words outside maths: each must be traceable to the speech, or only connect. */
function checkWords(prose: string, speech: Speech, variables: Set<string>, inMath = false): Verdict {
  // Notation written in the words ("E(X)"): checked as maths.
  const notation = /(?<![A-Za-z])(?:E|Var|P|SD)\s*\([^)]*\)/g;
  for (const m of prose.matchAll(notation)) {
    const v = checkSymbols(m[0], speech, variables);
    if (!v.ok) return v;
  }
  const words = prose.replace(notation, " ").replace(/[’]/g, "'").match(/\p{L}+(?:'\p{L}+)?/gu) ?? [];
  for (const raw of words) {
    const w = raw.toLowerCase();
    if (CONNECTIVES.has(w) || wordSaid(w, speech)) continue;
    if (w.length === 1 && (speech.letters.has(w) || inMath)) continue;
    return fail("word", raw);
  }
  return OK;
}

type Failed = { ok: false; reason: ContextFailure; detail: string };

/** One piece of maths: its symbols checked and its unspoken results cut, or why it fails. */
function guardMath(math: string, speech: Speech, variables: Set<string>): { kept: string; trimmed: boolean } | Failed {
  const symbols = checkSymbols(math, speech, variables);
  if (!symbols.ok) return symbols as Failed;
  const segs = splitEquals(math);
  const kept: string[] = [];
  let trimmed = false;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const unspoken = numbersIn(seg).find((n) => !speech.numbers.has(n));
    if (unspoken === undefined) {
      kept.push(seg.trim());
      continue;
    }
    // A result after "=" that is only arithmetic: the app works it out again from what they said.
    if (i > 0 && pureArithmetic(seg)) {
      trimmed = true;
      continue;
    }
    return fail("number", unspoken) as Failed;
  }
  // Only a label left ("E(X)" with the model's value cut): nothing they said is in it.
  if (trimmed && !kept.some((k) => /\d/.test(k))) return fail("number", "result") as Failed;
  // Untouched maths is written exactly as the model set it.
  return { kept: trimmed ? kept.join(" = ").trim() : math.trim(), trimmed };
}

/**
 * Check a contextual answer against everything the student said
 * (`transcript`: the standing phrases, joined). `question` is read only for
 * its random variables' letters, never for words or numbers.
 */
export function guardContextual(text: string, transcript: string, question = ""): ContextCheck {
  const source = text.trim();
  if (!source) return { ok: true, text: "", trimmed: false };
  const speech = readSpeech(transcript);
  const variables = questionVariables(question);
  // Far longer than what they said: the model added to it.
  if (source.length > transcript.length * 2 + 160) return { ok: false, text: "", trimmed: false, reason: "length", detail: String(source.length) };

  let trimmed = false;
  const pieces = source.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/);
  const out: string[] = [];
  for (const piece of pieces) {
    if (!piece) continue;
    const display = /^\$\$[\s\S]+\$\$$/.test(piece);
    if (display || /^\$[^$]+\$$/.test(piece)) {
      const body = display ? piece.slice(2, -2) : piece.slice(1, -1);
      // Several lines of display maths: each "\\" line is a chain of its own.
      const lines = body.split(/\\\\/);
      const keptLines: string[] = [];
      for (const line of lines) {
        const r = guardMath(line, speech, variables);
        if ("reason" in r) return { ok: false, text: "", trimmed: false, reason: r.reason, detail: r.detail };
        trimmed ||= r.trimmed;
        if (r.kept.trim()) keptLines.push(r.kept);
      }
      const kept = keptLines.join(" \\\\ ");
      out.push(display ? `$$${kept}$$` : `$${kept}$`);
      continue;
    }
    // List markers ("1. ", "2) ") at a line start are layout, not numbers.
    const withoutMarkers = piece.replace(/(^|\n)\s*\d+[.)]\s/g, "$1");
    const unspoken = numbersIn(withoutMarkers).find((n) => !speech.numbers.has(n));
    if (unspoken !== undefined) return { ok: false, text: "", trimmed: false, reason: "number", detail: unspoken };
    const words = checkWords(piece, speech, variables);
    if (!words.ok) return { ok: false, text: "", trimmed: false, reason: words.reason, detail: words.detail };
    out.push(piece);
  }
  return { ok: true, text: out.join("").trim(), trimmed };
}
