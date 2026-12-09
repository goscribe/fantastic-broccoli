/**
 * Voice answers, after the scribe has written them down: spoken notation read
 * the way the question writes it ("e to the x" is E(X) on an expectation
 * question), and the arithmetic the learner dictated worked out, step by step.
 *
 * "0 × 0.2 + 1 × 0.5 + 2 × 0.2 + 3 × 0.1" becomes
 * "$0 \times 0.2 + 1 \times 0.5 + 2 \times 0.2 + 3 \times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$".
 *
 * The work stays theirs: only an expression they said is evaluated (every
 * number in it was spoken), only when they stopped before saying a result,
 * and nothing is added beyond the value of that expression. No values come
 * from the question: it is read only for which symbols it uses. Arithmetic is
 * exact (fractions of big integers), never floating point and never eval; an
 * expression that does not parse cleanly ("0.20.50.20.1") is left alone.
 */

import { spokenNumbers } from "./voice-literal";

/* ------------------------------ exact numbers ------------------------------ */

/** A fraction n/d in lowest terms, d > 0. */
export interface Rational {
  n: bigint;
  d: bigint;
}

// BigInt() rather than 1n literals: the app compiles to ES2017.
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const FIVE = BigInt(5);
const TEN = BigInt(10);
const TWENTY = BigInt(20);
const MAX_DIGITS = 40;

function gcd(a: bigint, b: bigint): bigint {
  a = a < ZERO ? -a : a;
  b = b < ZERO ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

function rat(n: bigint, d: bigint = ONE): Rational {
  if (d === ZERO) throw new RangeError("division by zero");
  if (d < ZERO) [n, d] = [-n, -d];
  const g = gcd(n, d) || ONE;
  const r = { n: n / g, d: d / g };
  if (r.n.toString().length > MAX_DIGITS || r.d.toString().length > MAX_DIGITS) throw new RangeError("too large");
  return r;
}

const add = (a: Rational, b: Rational) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Rational, b: Rational) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Rational, b: Rational) => rat(a.n * b.n, a.d * b.d);
const div = (a: Rational, b: Rational) => rat(a.n * b.d, a.d * b.n);

function pow(a: Rational, e: Rational): Rational {
  if (e.d !== ONE) throw new RangeError("non-integer power");
  const k = e.n < ZERO ? -e.n : e.n;
  if (k > TWENTY) throw new RangeError("power too large");
  let r = rat(ONE);
  for (let i = ZERO; i < k; i++) r = mul(r, a);
  return e.n < ZERO ? div(rat(ONE), r) : r;
}

function parseDecimal(s: string): Rational {
  const [whole, frac = ""] = s.split(".");
  return rat(BigInt(whole + frac || "0"), TEN ** BigInt(frac.length));
}

/** Exact decimal when the denominator allows it (0.4, 1.2), else a LaTeX fraction (\frac{1}{3}). */
export function formatRational(r: Rational): string {
  const neg = r.n < ZERO;
  const n = neg ? -r.n : r.n;
  let d = r.d;
  let twos = 0;
  let fives = 0;
  while (d % TWO === ZERO) {
    d /= TWO;
    twos++;
  }
  while (d % FIVE === ZERO) {
    d /= FIVE;
    fives++;
  }
  if (d !== ONE) return `${neg ? "-" : ""}\\frac{${n}}{${r.d}}`;
  const places = Math.max(twos, fives);
  const scaled = (n * TEN ** BigInt(places)) / r.d;
  let digits = scaled.toString().padStart(places + 1, "0");
  if (places) digits = `${digits.slice(0, -places)}.${digits.slice(-places)}`.replace(/\.?0+$/, "");
  return `${neg ? "-" : ""}${digits}`;
}

/* --------------------------------- parsing --------------------------------- */

type Node =
  | { kind: "num"; value: Rational; text: string }
  | { kind: "neg"; arg: Node }
  | { kind: "bin"; op: "+" | "-" | "*" | "/" | "÷" | "^"; left: Node; right: Node }
  | { kind: "group"; arg: Node };

type Token = { t: "num"; v: string } | { t: "op"; v: "+" | "-" | "*" | "/" | "÷" | "^" } | { t: "(" } | { t: ")" } | { t: "frac" };

/**
 * Tokens of a plain or LaTeX arithmetic expression; null for anything else
 * (a letter, a unit, a run of decimal points). Braces group like brackets.
 */
function tokenize(src: string): Token[] | null {
  const s = src
    .replace(/\\left|\\right|\\,|\\;|\\!|\\ /g, " ")
    .replace(/\\(?:times|cdot)/g, "*")
    .replace(/\\div/g, "÷")
    .replace(/\\frac/g, "\u0001")
    .replace(/[×·⋅∙]/g, "*")
    .replace(/[−–]/g, "-");
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(s.slice(i));
    if (num) {
      // "0.20.5": a second point straight after a number is not a number.
      if (s[i + num[0].length] === ".") return null;
      out.push({ t: "num", v: num[0] });
      i += num[0].length;
      continue;
    }
    if ("+-*/÷^".includes(c)) out.push({ t: "op", v: c as "+" | "-" | "*" | "/" | "÷" | "^" });
    else if (c === "(" || c === "{" || c === "[") out.push({ t: "(" });
    else if (c === ")" || c === "}" || c === "]") out.push({ t: ")" });
    else if (c === "\u0001") out.push({ t: "frac" });
    else return null;
    i++;
  }
  return out;
}

/** Recursive descent: sums of products of powers; unary minus; \frac{a}{b}. No implicit multiplication. */
function parse(tokens: Token[]): Node | null {
  let i = 0;
  const peek = () => tokens[i];
  const isOp = (v: string) => {
    const t = peek();
    return !!t && t.t === "op" && t.v === v;
  };
  const expr = (): Node => {
    let left = term();
    while (isOp("+") || isOp("-")) {
      const op = (tokens[i++] as { v: "+" | "-" }).v;
      left = { kind: "bin", op, left, right: term() };
    }
    return left;
  };
  const term = (): Node => {
    let left = unary();
    while (isOp("*") || isOp("/") || isOp("÷")) {
      const op = (tokens[i++] as { v: "*" | "/" | "÷" }).v;
      left = { kind: "bin", op, left, right: unary() };
    }
    return left;
  };
  const unary = (): Node => {
    if (isOp("-")) {
      i++;
      return { kind: "neg", arg: unary() };
    }
    return power();
  };
  const power = (): Node => {
    const base = atom();
    if (isOp("^")) {
      i++;
      return { kind: "bin", op: "^", left: base, right: unary() };
    }
    return base;
  };
  const atom = (): Node => {
    const t = tokens[i++];
    if (!t) throw new SyntaxError("end");
    if (t.t === "num") return { kind: "num", value: parseDecimal(t.v), text: t.v };
    if (t.t === "(") {
      const inner = expr();
      if (tokens[i++]?.t !== ")") throw new SyntaxError(")");
      return { kind: "group", arg: inner };
    }
    if (t.t === "frac") {
      const top = atom();
      const bottom = atom();
      if (top.kind !== "group" && top.kind !== "num") throw new SyntaxError("frac");
      return { kind: "bin", op: "/", left: top, right: bottom };
    }
    throw new SyntaxError("token");
  };
  try {
    const node = expr();
    return i === tokens.length ? node : null;
  } catch {
    return null;
  }
}

function evaluate(node: Node): Rational {
  switch (node.kind) {
    case "num":
      return node.value;
    case "group":
      return evaluate(node.arg);
    case "neg": {
      const v = evaluate(node.arg);
      return rat(-v.n, v.d);
    }
    case "bin": {
      const a = evaluate(node.left);
      const b = evaluate(node.right);
      if (node.op === "+") return add(a, b);
      if (node.op === "-") return sub(a, b);
      if (node.op === "*") return mul(a, b);
      if (node.op === "/" || node.op === "÷") return div(a, b);
      return pow(a, b);
    }
  }
}

const hasOperator = (node: Node): boolean =>
  node.kind === "bin" || (node.kind === "group" ? hasOperator(node.arg) : node.kind === "neg" ? hasOperator(node.arg) : false);

/** "3/4" or \\frac{3}{4} on its own (not "3 ÷ 4") is a number they wrote as a fraction, not a sum to do. */
function isPlainFraction(node: Node): boolean {
  const whole = (x: Node): boolean => (x.kind === "num" ? x.value.d === ONE : x.kind === "group" && whole(x.arg));
  return node.kind === "bin" && node.op === "/" && whole(node.left) && whole(node.right);
}

/** The top-level terms of a sum, with their signs: 0×0.2 + 1×0.5 − 2 → [+0×0.2, +1×0.5, −2]. */
function sumTerms(node: Node): Array<{ sign: 1 | -1; node: Node }> {
  if (node.kind === "bin" && (node.op === "+" || node.op === "-")) {
    return [...sumTerms(node.left), { sign: node.op === "+" ? 1 : -1, node: node.right }];
  }
  return [{ sign: 1, node }];
}

export interface Worked {
  /** The value, exact. */
  value: Rational;
  /** The lines after the learner's expression: ["0 + 0.5 + 0.4 + 0.3", "1.2"]. */
  steps: string[];
}

/**
 * Evaluate one arithmetic expression (plain "0 × 0.2 + 1 × 0.5" or LaTeX
 * "\frac{4}{10} \times \frac{3}{9}"), with the in-between line for a sum of
 * products. Null when it is not purely arithmetic, has no operation to do,
 * divides by zero or does not parse unambiguously.
 */
export function workOut(expression: string): Worked | null {
  const tokens = tokenize(expression);
  if (!tokens || !tokens.length) return null;
  const node = parse(tokens);
  if (!node || !hasOperator(node) || isPlainFraction(node)) return null;
  try {
    const value = evaluate(node);
    const final = formatRational(value);
    const steps: string[] = [];
    const terms = sumTerms(node);
    // A sum with work inside its terms: each term's value first, then the total.
    if (terms.length > 1 && terms.some((x) => hasOperator(x.node))) {
      const line = terms
        .map((x, k) => {
          const v = evaluate(x.node);
          const negative = (x.sign === -1) !== v.n < ZERO;
          const abs = formatRational(v.n < ZERO ? rat(-v.n, v.d) : v);
          return k === 0 ? `${negative ? "-" : ""}${abs}` : `${negative ? "-" : "+"} ${abs}`;
        })
        .join(" ");
      if (line !== final) steps.push(line);
    }
    steps.push(final);
    return { value, steps };
  } catch {
    return null;
  }
}

/* -------------------------------- notation -------------------------------- */

/** The symbols a question writes, read from its text (never its numbers). */
export interface Notation {
  /** E(X): the question is about expectation. */
  expectation: boolean;
  /** Var(X). */
  variance: boolean;
  /** P(X = …). */
  probability: boolean;
  /** Its random variables, capitals ("X", "Y"); X when it names none. */
  variables: string[];
}

export function notationIn(question: string): Notation {
  const q = question.replace(/\\mathrm\{([^}]*)\}|\\operatorname\{([^}]*)\}|\\text\{([^}]*)\}/g, (_m, a, b, c) => a ?? b ?? c ?? "");
  const vars = new Set<string>();
  for (const m of q.matchAll(/\b(?:E|Var|P|SD)\s*\(\s*([A-Z])\b/g)) vars.add(m[1]);
  for (const m of q.matchAll(/random variables?\s+\$?([A-Z])\b/gi)) if (/[A-Z]/.test(m[1])) vars.add(m[1]);
  return {
    expectation: /\bE\s*\(\s*[A-Z]/.test(q) || /\bexpect(?:ed value|ation)\b/i.test(q),
    variance: /\bVar\s*\(\s*[A-Z]/.test(q) || /\bvariance\b/i.test(q),
    probability: /\bP\s*\(\s*[A-Z]\s*(?:=|<|>|\\le|\\ge|≤|≥)/.test(q),
    variables: vars.size ? [...vars] : ["X"],
  };
}

/** How recognition writes a spoken capital letter. */
const SPOKEN_LETTER: Record<string, string> = { x: "X", ex: "X", y: "Y", why: "Y", z: "Z", zed: "Z", zee: "Z", w: "W", t: "T", tee: "T" };
const SMALL: Record<string, string> = { zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };

const LETTER = "(x|ex|y|why|z|zed|zee|w|t|tee)";
const VALUE = "(\\d+(?:\\.\\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten)";

/**
 * Spoken notation, written the question's way: on an E(X) question "e to
 * the x", "e of x" and "the expected value of x" are E(X); on a Var(X) one
 * "variance of x" is Var(X); on a P(X = x) one "p of x equals 2" is P(X = 2).
 * Only symbols the question uses, and only for its own random variables.
 */
export function mapSpokenNotation(text: string, notation: Notation): string {
  const variable = (said: string) => {
    const v = SPOKEN_LETTER[said.toLowerCase()];
    return v && notation.variables.includes(v) ? v : null;
  };
  let out = text;
  if (notation.expectation) {
    out = out.replace(new RegExp(`\\b(?:the\\s+)?(?:expected\\s+value|expectation|e)\\s+(?:to\\s+the|of|off)\\s+${LETTER}\\b`, "gi"), (m, l: string) => {
      const v = variable(l);
      return v ? `E(${v})` : m;
    });
  }
  if (notation.variance) {
    out = out.replace(new RegExp(`\\b(?:the\\s+)?(?:variance|var)\\s+(?:of\\s+)?${LETTER}\\b`, "gi"), (m, l: string) => {
      const v = variable(l);
      return v ? `Var(${v})` : m;
    });
  }
  if (notation.probability) {
    out = out.replace(
      new RegExp(`\\b(?:the\\s+)?(?:probability|p|pee)\\s+(?:of\\s+|that\\s+)?${LETTER}\\s+(?:equals|is\\s+equal\\s+to|is|=)\\s+${VALUE}\\b`, "gi"),
      (m, l: string, n: string) => {
        const v = variable(l);
        return v ? `P(${v} = ${SMALL[n.toLowerCase()] ?? n})` : m;
      },
    );
  }
  return out;
}

/* ------------------------------ written lines ------------------------------ */

const NOTATION_TOKEN = String.raw`(?:E|Var|P|SD)\([A-Z](?:\s*=\s*\d+(?:\.\d+)?)?\)`;
const NUM = String.raw`(?:\d+(?:\.\d+)?)`;
const OPERAND = String.raw`\(?\s*${NUM}\s*\)?`;
const OP = String.raw`(?:[+×*÷/^·−]|\s-\s)`;
/** Plain-text arithmetic in a sentence, optionally after "E(X) =": two numbers or more with operators between. */
const PROSE_RUN = new RegExp(
  String.raw`(?<![\w.$\\])(${NOTATION_TOKEN}\s*=\s*)?(${OPERAND}(?:\s*${OP}\s*${OPERAND})+)(?![.\d]*\d)(\s*=)?`,
  "g",
);

const toLatex = (plain: string) =>
  plain
    .replace(/\s*[×*·]\s*/g, " \\times ")
    .replace(/\s*÷\s*/g, " \\div ")
    .replace(/−/g, "-")
    .replace(/\s*([+\-])\s*/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();

/** True when every number in the expression is one the learner said. */
function allSaid(expression: string, said: Set<string>): boolean {
  const nums = expression.replace(/\\[a-zA-Z]+/g, " ").match(/\d+(?:\.\d+)?/g) ?? [];
  return nums.every((n) => said.has(String(Number(n))));
}

/** Work out one maths segment's last expression when it ends without a result: "E(X) = 2 × 0.5" → "… = 1". */
function finishMath(latex: string, said: Set<string>): string {
  const sides = latex.split(/(?<![<>\\])=(?!=)/);
  const last = sides[sides.length - 1];
  if (!allSaid(last, said)) return latex;
  const worked = workOut(last);
  if (!worked) return latex;
  return `${latex.replace(/\s+$/, "")} = ${worked.steps.join(" = ")}`;
}

/**
 * The scribe's line, finished: spoken notation mapped the question's way and
 * set as maths, then each expression the learner dictated without a result
 * worked out to the end. `transcript` is what they said (numbers outside it
 * are never evaluated).
 */
export function finishWorking(text: string, transcript: string, notation: Notation): string {
  if (!text.trim()) return text;
  const said = spokenNumbers(transcript);
  const parts = text.split(/(\$[^$]+\$)/);
  const out = parts
    .map((part) => {
      if (/^\$[^$]+\$$/.test(part)) {
        let latex = part.slice(1, -1);
        // A model that read "e to the x" as e^{x} on an expectation question.
        if (notation.expectation && /\be\s+(?:to\s+the|of)\s+(?:x|ex)\b/i.test(transcript)) {
          latex = latex.replace(/(?<![\\a-zA-Z])e\^\{?x\}?/g, "E(X)");
        }
        return `$${finishMath(latex, said)}$`;
      }
      let prose = mapSpokenNotation(part, notation);
      prose = prose.replace(PROSE_RUN, (m, lead: string | undefined, run: string, eq: string | undefined) => {
        const label = lead ? `${lead.replace(/\s*=\s*$/, "")} = ` : "";
        // "2 + 3 = 5" said with its result, or followed by one: theirs, set as maths but not worked.
        if (eq || !allSaid(run, said)) return eq ? m : `$${label}${toLatex(run)}$`;
        const worked = workOut(run);
        if (!worked) return m;
        return `$${label}${toLatex(run)} = ${worked.steps.join(" = ")}$`;
      });
      // Notation left in the words: E(X), Var(X), P(X = 2) as maths.
      return prose.replace(new RegExp(String.raw`(?<![\w$\\])${NOTATION_TOKEN}`, "g"), (m) => `$${m}$`);
    })
    .join("");
  // A worked line ending the answer drops the full stop after it: long maths wraps as a block, and the stop was left alone on a line.
  return out !== text ? out.replace(/(=[^$]*\$)\.\s*$/, "$1") : out;
}

/* ------------------------------ working layout ------------------------------ */

/** A chain shorter than this (in characters a reader sees) stays on one line. */
const MIN_CHAIN_CHARS = 24;

/** Split maths on its top-level "=" (not inside braces or brackets, not part of <=, >=, !=, ==). */
export function splitTopEquals(latex: string): string[] {
  const sides: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i];
    if (c === "\\" && i + 1 < latex.length) {
      // \{ \} \( are characters, not groups.
      cur += c + latex[++i];
      continue;
    }
    if ("{([".includes(c)) depth++;
    else if ("})]".includes(c)) depth = Math.max(0, depth - 1);
    if (c === "=" && depth === 0 && !"<>!:=".includes(latex[i - 1] ?? "") && latex[i + 1] !== "=") {
      sides.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  sides.push(cur);
  return sides.map((s) => s.trim());
}

/** Roughly how many characters the maths shows: \times is one, \frac's braces none. */
const visibleLength = (latex: string) =>
  latex
    .replace(/\\(?:times|cdot|div|pm|sum|le|ge|neq|approx)(?![a-zA-Z])/g, "#")
    .replace(/\\[,;! ]/g, "")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}\s]/g, "").length;

/**
 * How wide maths renders, in em at KaTeX's size (roughly): digits half an em,
 * a "+" or "×" with its spacing about 1.2em. Used to keep a step within a phone's answer box.
 */
export function mathWidth(latex: string): number {
  let w = 0;
  const s = latex
    .replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_m, a: string, b: string) => (a.length >= b.length ? a : b))
    .replace(/\\(?:times|cdot|div|pm)(?![a-zA-Z])/g, "×")
    .replace(/\\(?:le|ge|leq|geq|neq|ne|approx)(?![a-zA-Z])/g, "=")
    .replace(/\\sum(?![a-zA-Z])/g, "Σ")
    .replace(/\\[,;:]/g, "\u0002")
    .replace(/\\(?:quad)(?![a-zA-Z])/g, "\u0003")
    .replace(/\\[a-zA-Z]+/g, "a")
    .replace(/[{}\s]/g, "");
  for (const c of s) {
    if (/\d/.test(c)) w += 0.5;
    else if (c === "." || c === ",") w += 0.28;
    else if ("+-−×÷".includes(c)) w += 1.22;
    else if ("=<>".includes(c)) w += 1.33;
    else if ("()[]|".includes(c)) w += 0.39;
    else if (c === "Σ") w += 1.65;
    else if (c === "\u0002") w += 0.17;
    else if (c === "\u0003") w += 1;
    else if (c === "^" || c === "_") w += 0;
    else w += 0.6;
  }
  return w;
}

/**
 * How much maths (em) one row of working may hold: the narrowest place it is
 * shown, a 390px phone's answer box, holds about 11.4em (its "Your answer"
 * card a little more). A step that would make a row wider goes on more rows.
 */
export const ROW_EM = 11.2;
/** A label before the first "=" wider than this goes on a row of its own instead of taking a column. */
const MAX_LABEL_EM = 4.5;
/** A step's terms at its top-level "+" and "−" (not a sign, not inside braces or brackets): "a + b - c" → ["a", "+ b", "- c"]. */
export function splitTopTerms(step: string): string[] {
  const terms: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < step.length; i++) {
    const c = step[i];
    if (c === "\\" && i + 1 < step.length) {
      // A command, or \{ \}: not a group and never a split.
      const cmd = /^\\(?:[a-zA-Z]+|.)/.exec(step.slice(i))![0];
      cur += cmd;
      i += cmd.length - 1;
      continue;
    }
    if ("{([".includes(c)) depth++;
    else if ("})]".includes(c)) depth = Math.max(0, depth - 1);
    // Binary only: after a number, a letter or a closing bracket, not after an operator or a command (\times -3).
    const binary = depth === 0 && (c === "+" || c === "-") && /[\w.)\]}!']\s*$/.test(cur) && !/\\[a-zA-Z]+\s*$/.test(cur);
    if (binary) {
      terms.push(cur.trim());
      cur = c;
      continue;
    }
    cur += c;
  }
  terms.push(cur.trim());
  return terms.filter(Boolean);
}

/**
 * One step as rows that fit: the first after "=" (`room` em), the rest
 * indented 1em under it (`more` em), a whole term at a time.
 */
function breakStep(step: string, room: number, more: number): string[] {
  if (mathWidth(step) <= room) return [step];
  const terms = splitTopTerms(step);
  const fits = (line: string, k: number) => mathWidth(line) <= (k === 0 ? room : more);
  // As few rows as fit (greedily, a whole term at a time)…
  const greedy: string[] = [];
  for (const term of terms) {
    const k = greedy.length - 1;
    if (k >= 0 && fits(`${greedy[k]} ${term}`, k)) greedy[k] = `${greedy[k]} ${term}`;
    else greedy.push(term);
  }
  // …then the terms shared out evenly over those rows (least sum of squared widths; on a tie the fuller last row).
  const score = (rows: string[]) => rows.reduce((t, r) => t + mathWidth(r) ** 2, 0) - mathWidth(rows[rows.length - 1]) / 1000;
  let best = greedy;
  let bestScore = score(greedy);
  const share = (from: number, rows: string[]) => {
    const k = rows.length;
    if (k === greedy.length - 1) {
      const row = [...rows, terms.slice(from).join(" ")];
      const sc = score(row);
      if (row.every(fits) && sc < bestScore) [best, bestScore] = [row, sc];
      return;
    }
    for (let to = from + 1; to <= terms.length - (greedy.length - k - 1); to++) share(to, [...rows, terms.slice(from, to).join(" ")]);
  };
  if (terms.length <= 12) share(0, []);
  return best;
}

/** The continuation of a long step: indented under the expression, its "+" spaced as an operator. */
const CONTINUE = "&\\quad {}";

/** One chain of working as aligned lines, or null when it stays on one line (a single or short equation). */
function alignChain(latex: string): string | null {
  if (/\\begin\{|\\\\|(?<!\\)&/.test(latex)) return null;
  const sides = splitTopEquals(latex);
  if (sides.length < 3 || sides.slice(1).some((s) => !s) || visibleLength(latex) < MIN_CHAIN_CHARS) return null;
  const [first, ...rest] = sides;
  const label = first ? mathWidth(first) : 0;
  const continued = (side: string, room: number, more: number, lead: string) =>
    breakStep(side, room, more).map((line, k) => (k === 0 ? `${lead}${line}` : `${CONTINUE}${line}`));
  // A short label ("E(X)") keeps its column, and that column comes out of every row.
  if (label <= MAX_LABEL_EM) {
    const rows = rest.flatMap((side) => continued(side, ROW_EM - label - 1.33, ROW_EM - label - 1, "&= "));
    return `\\begin{aligned} ${first ? `${first} ` : ""}${rows.join(" \\\\ ")} \\end{aligned}`;
  }
  // A long first expression ("0×0.2 + 1×0.5 + …") is a row of its own, and every "=" starts a row at the left.
  const rows = [...continued(first, ROW_EM, ROW_EM - 1, "&"), ...rest.flatMap((side) => continued(side, ROW_EM - 1.33, ROW_EM - 1, "&= "))];
  return `\\begin{aligned} ${rows.join(" \\\\ ")} \\end{aligned}`;
}

/**
 * Written working, laid out: a long chain "A = B = C = D" becomes one step
 * per line with the "=" signs aligned (LaTeX aligned, still one `$…$` on one
 * line of the answer, so the answer box, MarkdownText and marking read it as
 * any other maths). A chain inside a sentence moves to its own line. A single
 * equation, a short chain or maths without "=" is left as it is.
 *
 * Layout only, after checking and working out: `flattenWorking` undoes it.
 */
export function layoutWorking(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const parts = line.split(/((?<![\\$])\$[^$]+\$(?!\$))/);
      if (parts.length < 3) return line;
      const out: string[] = [];
      for (const part of parts) {
        const aligned = /^\$[^$]+\$$/.test(part) ? alignChain(part.slice(1, -1)) : null;
        if (!aligned) {
          out.push(part);
          continue;
        }
        // The working on a line of its own: words before it end their line, words after it start the next.
        const before = out.join("").replace(/\s+$/, "");
        out.length = 0;
        if (before) out.push(`${before}\n`);
        out.push(`$${aligned}$`, "\u0000");
      }
      return out
        .join("")
        .replace(/\u0000[ \t]*\.?[ \t]*$/, "")
        .replace(/\u0000[ \t]*[,;:]?[ \t]*/g, "\n");
    })
    .join("\n");
}

/** Working laid out by `layoutWorking`, back on one line: "A &= B \\ &\\quad {}+ C \\ &= D" in aligned is "A = B + C = D". */
export function flattenWorking(text: string): string {
  return text.replace(/\\begin\{aligned\}([\s\S]*?)\\end\{aligned\}/g, (_m, body: string) =>
    body
      .replace(/\\\\/g, " ")
      // A long step's continuation rows: back on the step's line.
      .replace(/(?<!\\)&\\quad \{\}/g, "")
      .replace(/(?<!\\)&/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  );
}
