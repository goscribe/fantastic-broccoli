import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ROW_EM,
  finishWorking,
  flattenWorking,
  formatRational,
  layoutWorking,
  mapSpokenNotation,
  mathWidth,
  notationIn,
  splitTopEquals,
  splitTopTerms,
  workOut,
} from "./voice-maths";

const steps = (s: string) => workOut(s)?.steps ?? null;

test("workOut: the founder's E(X) sum, term by term, exactly", () => {
  assert.deepEqual(steps("0 × 0.2 + 1 × 0.5 + 2 × 0.2 + 3 × 0.1"), ["0 + 0.5 + 0.4 + 0.3", "1.2"]);
  assert.deepEqual(steps("0 * 0.2 + 1 * 0.5 + 2 * 0.2 + 3 * 0.1"), ["0 + 0.5 + 0.4 + 0.3", "1.2"]);
  assert.deepEqual(steps("0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1"), ["0 + 0.5 + 0.4 + 0.3", "1.2"]);
});

test("workOut: decimal-safe (no floating point drift)", () => {
  assert.deepEqual(steps("0.1 + 0.2"), ["0.3"]);
  assert.deepEqual(steps("1.1 × 1.1"), ["1.21"]);
  assert.deepEqual(steps("0.7 − 0.1"), ["0.6"]);
  assert.deepEqual(steps("3 × 0.1 + 0.6 × 0.5"), ["0.3 + 0.3", "0.6"]);
});

test("workOut: operators, precedence, brackets, powers and fractions", () => {
  assert.deepEqual(steps("2 + 3 × 4"), ["2 + 12", "14"]);
  assert.deepEqual(steps("(2 + 3) × 4"), ["20"]);
  assert.deepEqual(steps("2^3 - 1"), ["8 - 1", "7"]);
  assert.deepEqual(steps("2^{-1}"), ["0.5"]);
  assert.deepEqual(steps("10 ÷ 4"), ["2.5"]);
  assert.deepEqual(steps("1 ÷ 3 + 1"), ["\\frac{1}{3} + 1", "\\frac{4}{3}"]);
  assert.deepEqual(steps("\\frac{4}{10} \\times \\frac{3}{9}"), ["\\frac{2}{15}"]);
  assert.deepEqual(steps("-2 + 5"), ["3"]);
  assert.deepEqual(steps("5 - 2 × 4"), ["5 - 8", "-3"]);
  assert.deepEqual(steps("1 × 2 - 3 × -1"), ["2 + 3", "5"]);
});

test("workOut: nothing to do, or nothing safe to do", () => {
  assert.equal(workOut("1.2"), null); // a number, not a calculation
  assert.equal(workOut("3/4"), null); // a fraction they wrote, not a division to do
  assert.equal(workOut("\\frac{4}{10}"), null);
  assert.equal(workOut("0.20.50.20.1"), null); // a spoken run of decimals: ambiguous
  assert.equal(workOut("0.20.5 + 1"), null);
  assert.equal(workOut("2(3 + 4)"), null); // implicit multiplication is not guessed
  assert.equal(workOut("x + 2"), null);
  assert.equal(workOut("12\\text{ cm} + 3"), null);
  assert.equal(workOut("1 ÷ 0"), null);
  assert.equal(workOut("2^0.5"), null);
  assert.equal(workOut("2^{100}"), null);
  assert.equal(workOut("(2 + 3"), null);
  assert.equal(workOut("2 +"), null);
  assert.equal(workOut(""), null);
});

test("formatRational: exact decimals, else a fraction", () => {
  assert.equal(formatRational({ n: BigInt(6), d: BigInt(5) }), "1.2");
  assert.equal(formatRational({ n: BigInt(-1), d: BigInt(8) }), "-0.125");
  assert.equal(formatRational({ n: BigInt(7), d: BigInt(1) }), "7");
  assert.equal(formatRational({ n: BigInt(2), d: BigInt(3) }), "\\frac{2}{3}");
});

const EX = "The discrete random variable $X$ has the probability distribution shown.\n$x$ | 0 | 1 | 2 | 3\n$P(X = x)$ | 0.2 | 0.5 | 0.2 | 0.1\nCalculate $E(X)$.";

test("notationIn: reads the symbols a question uses, not its numbers", () => {
  assert.deepEqual(notationIn(EX), { expectation: true, variance: false, probability: true, variables: ["X"] });
  const v = notationIn("Find $\\mathrm{Var}(Y)$ for the random variable Y.");
  assert.equal(v.variance, true);
  assert.deepEqual(v.variables, ["Y"]);
  assert.equal(notationIn("Find the expected value of the winnings.").expectation, true);
  const plain = notationIn("Differentiate $e^{x}$ with respect to x.");
  assert.equal(plain.expectation, false);
  assert.equal(plain.probability, false);
});

test("mapSpokenNotation: spoken symbols the question's way", () => {
  const n = notationIn(EX);
  assert.equal(mapSpokenNotation("okay so to calculate the value of e to the X multiply", n), "okay so to calculate the value of E(X) multiply");
  assert.equal(mapSpokenNotation("e of x is the sum", n), "E(X) is the sum");
  assert.equal(mapSpokenNotation("the expected value of x", n), "E(X)");
  assert.equal(mapSpokenNotation("p of x equals two is 0.2", n), "P(X = 2) is 0.2");
  assert.equal(mapSpokenNotation("probability that x is 3", n), "P(X = 3)");
  // Var is not this question's notation: left as said.
  assert.equal(mapSpokenNotation("variance of x", n), "variance of x");
  const v = notationIn("Find Var(X) and E(X).");
  assert.equal(mapSpokenNotation("the variance of x is", v), "Var(X) is");
  // Only the question's own random variable.
  assert.equal(mapSpokenNotation("e to the y", n), "e to the y");
});

test("mapSpokenNotation: e to the x stays e^x on a question without expectation", () => {
  const n = notationIn("Differentiate $e^{x}$ with respect to x.");
  assert.equal(mapSpokenNotation("e to the x times two", n), "e to the x times two");
});

const SAID = "okay so to calculate the value of E(X) multiply 0 1 2 3 with its probability 0.20.50.20.1 so like you do on 0 * 0.2 + 1 * 0.5 + 2 * 0.2 + 3 * 0.1";

test("finishWorking: the founder's example, notation as maths and the sum finished", () => {
  const n = notationIn(EX);
  const wrote = "To calculate the value of e to the x, you would need to multiply 0, 1, 2, 3 with its probability. So you do 0 × 0.2 + 1 × 0.5 + 2 × 0.2 + 3 × 0.1.";
  assert.equal(
    finishWorking(wrote, SAID, n),
    "To calculate the value of $E(X)$, you would need to multiply 0, 1, 2, 3 with its probability. So you do $0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$",
  );
});

test("finishWorking: LaTeX lines are finished inside their maths", () => {
  const n = notationIn(EX);
  assert.equal(
    finishWorking("$E(X) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$", SAID, n),
    "$E(X) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$",
  );
  // A model that wrote e^{x} for "e to the x" on an expectation question.
  assert.equal(finishWorking("$e^{x}$", "e to the x", n), "$E(X)$");
});

test("finishWorking: a result they said is theirs; nothing is added after it", () => {
  const n = notationIn(EX);
  const said = "two times 0.5 plus 0.4 equals 1.4";
  assert.equal(finishWorking("$2 \\times 0.5 + 0.4 = 1.4$", said, n), "$2 \\times 0.5 + 0.4 = 1.4$");
  assert.equal(finishWorking("So 2 × 0.5 + 0.4 = 1.4", said, n), "So 2 × 0.5 + 0.4 = 1.4");
});

test("finishWorking: numbers they did not say are never evaluated", () => {
  const n = notationIn(EX);
  // The 0.3 was not spoken: set as maths, but not worked out.
  assert.equal(finishWorking("So 1 × 0.5 + 0.3", "one times 0.5 plus", n), "So $1 \\times 0.5 + 0.3$");
  assert.equal(finishWorking("$1 \\times 0.5 + 0.3$", "one times 0.5 plus", n), "$1 \\times 0.5 + 0.3$");
});

test("finishWorking: ambiguous runs, lone numbers and words are left alone", () => {
  const n = notationIn(EX);
  assert.equal(finishWorking("with its probability 0.20.50.20.1", "with its probability 0.20.50.20.1", n), "with its probability 0.20.50.20.1");
  assert.equal(finishWorking("multiply 0, 1, 2, 3 with its probability", "multiply 0 1 2 3 with its probability", n), "multiply 0, 1, 2, 3 with its probability");
  assert.equal(finishWorking("$\\frac{4}{10}$", "four over ten", n), "$\\frac{4}{10}$");
  assert.equal(finishWorking("", "", n), "");
});

test("finishWorking: spoken number words count as said", () => {
  const n = notationIn("Work out the total.");
  assert.equal(finishWorking("$\\frac{4}{10} \\times \\frac{3}{9}$", "four over ten times three over nine", n), "$\\frac{4}{10} \\times \\frac{3}{9} = \\frac{2}{15}$");
});

test("layout: a long chain is a step per line, '=' aligned, long steps carried onto indented rows; first line E(X) = \\sum x P(X=x)", () => {
  const chain = "$E(X) = \\sum x P(X=x) = 0\\times0.2 + 1\\times0.5 + 2\\times0.2 + 3\\times0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$";
  const out = layoutWorking(chain);
  assert.equal(
    out,
    "$\\begin{aligned} E(X) &= \\sum x P(X=x) \\\\ &= 0\\times0.2 + 1\\times0.5 \\\\ &\\quad {}+ 2\\times0.2 \\\\ &\\quad {}+ 3\\times0.1 \\\\ &= 0 + 0.5 \\\\ &\\quad {}+ 0.4 + 0.3 \\\\ &= 1.2 \\end{aligned}$",
  );
  // The "=" inside P(X=x) is not a step: four steps, each starting "&=".
  assert.equal(out.match(/&= /g)?.length, 4);
  // Undone exactly (up to spacing), and idempotent.
  assert.equal(flattenWorking(out), "$E(X) = \\sum x P(X=x) = 0\\times0.2 + 1\\times0.5 + 2\\times0.2 + 3\\times0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$");
  assert.equal(layoutWorking(out), out);
});

test("layout: a single equation, a short chain, maths without '=' and prose stay on one line", () => {
  for (const s of [
    "$E(X) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$",
    "$x = 2 + 3 = 5$",
    "$0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$",
    "Area $= 6 \\times 4 = 24\\text{ cm}^2$",
    "$P(X \\le 2) = 0.7$ and $a \\ne b$",
    "The water goes into the cell by osmosis, so it swells.",
    "",
  ]) {
    assert.equal(layoutWorking(s), s, s);
  }
});

test("layout: braces, brackets, <= and == are not steps", () => {
  assert.deepEqual(splitTopEquals("f(x=1) = \\frac{a=b}{2} = [y=3]"), ["f(x=1)", "\\frac{a=b}{2}", "[y=3]"]);
  assert.deepEqual(splitTopEquals("a <= b == c >= d"), ["a <= b == c >= d"]);
});

test("layout: working in a sentence moves to its own line; the words after it start the next", () => {
  const s = "So you do $0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$, which is the mean.";
  assert.equal(
    layoutWorking(s),
    "So you do\n$\\begin{aligned} &0 \\times 0.2 + 1 \\times 0.5 \\\\ &\\quad {}+ 2 \\times 0.2 + 3 \\times 0.1 \\\\ &= 0 + 0.5 + 0.4 + 0.3 \\\\ &= 1.2 \\end{aligned}$\nwhich is the mean.",
  );
  // A full stop after the working goes (it would sit alone on a line).
  assert.match(layoutWorking(s.replace(", which is the mean.", ".")), /\\end\{aligned\}\$$/);
});

test("layout: the exact evaluator still appends '= result' to the one-line chain it lays out", () => {
  const finished = finishWorking("$E(X) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$", "0 times 0.2 plus 1 times 0.5 plus 2 times 0.2 plus 3 times 0.1", notationIn("Calculate $E(X)$."));
  assert.match(finished, /= 0 \+ 0\.5 \+ 0\.4 \+ 0\.3 = 1\.2\$$/);
  assert.match(layoutWorking(finished), /&= 0 \+ 0\.5 \\\\ &\\quad \{\}\+ 0\.4 \+ 0\.3 \\\\ &= 1\.2 \\end\{aligned\}\$$/);
});

/** Each row of laid-out working and how wide it renders (em): the label's column, then the row. */
function rowWidths(laid: string): number[] {
  const body = /\\begin\{aligned\}([\s\S]*)\\end\{aligned\}/.exec(laid)![1];
  const rows = body.split("\\\\");
  const label = mathWidth(rows[0].split("&")[0]);
  return rows.map((r) => label + mathWidth(r.split("&")[1].replace(/^\\quad \{\}/, "\\quad ")));
}

test("layout: every row fits a 390px phone's answer box (ROW_EM), for long steps and long labels", () => {
  for (const chain of [
    "$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$",
    "$Var(X) = E(X^2) - (E(X))^2 = 0 \\times 0.2 + 1 \\times 0.5 + 4 \\times 0.2 + 9 \\times 0.1 - 1.2^2 = 2.2 - 1.44 = 0.76$",
    "$0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$",
    "$P = \\frac{4}{10} \\times \\frac{3}{9} + \\frac{6}{10} \\times \\frac{5}{9} = \\frac{12}{90} + \\frac{30}{90} = \\frac{42}{90} = \\frac{7}{15}$",
  ]) {
    const laid = layoutWorking(chain);
    assert.match(laid, /aligned/, chain);
    for (const w of rowWidths(laid)) assert.ok(w <= ROW_EM, `${w.toFixed(2)}em > ${ROW_EM}em in ${laid}`);
    // Guarding and marking see the chain they always saw.
    assert.equal(flattenWorking(laid), chain);
  }
});

test("layout: the widths are KaTeX's (measured in Chromium at any font size)", () => {
  // Measured: 6.33, 7.22, 8.00 and 5.22em.
  assert.ok(Math.abs(mathWidth("\\sum x\\,P(X=x)") - 6.33) < 0.1);
  assert.ok(Math.abs(mathWidth("0 \\times 0.2 + 1 \\times 0.5") - 7.22) < 0.1);
  assert.ok(Math.abs(mathWidth("0+0.5+0.4+0.3") - 8) < 0.1);
  assert.ok(Math.abs(mathWidth("\\quad {}+ 2 \\times 0.2") - 5.22) < 0.1);
  // \times written straight against a number is still a times sign.
  assert.equal(mathWidth("2\\times0.2"), mathWidth("2 \\times 0.2"));
});

test("layout: a step breaks only at a top-level + or − between terms", () => {
  assert.deepEqual(splitTopTerms("0 \\times 0.2 + 1 \\times 0.5 - 2"), ["0 \\times 0.2", "+ 1 \\times 0.5", "- 2"]);
  // Not inside braces or brackets, not a sign.
  assert.deepEqual(splitTopTerms("\\frac{1+2}{3} + (4 - 5) \\times -3 + e^{-x}"), ["\\frac{1+2}{3}", "+ (4 - 5) \\times -3", "+ e^{-x}"]);
  assert.deepEqual(splitTopTerms("-1 + 2"), ["-1", "+ 2"]);
  // A step that fits, or that has no + or − to break at, stays whole.
  assert.equal(layoutWorking("$E(X) = 1.2 = \\frac{6}{5} = 1.20000000000000000$").includes("\\quad"), false);
});
