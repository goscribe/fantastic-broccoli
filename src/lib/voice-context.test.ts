import { test } from "node:test";
import assert from "node:assert/strict";
import { guardContextual } from "./voice-context-guard";
import { contextualAnswer, conservativeAnswer, partAnswer, type SpokenLine } from "./voice-context";
import { flattenWorking, layoutWorking } from "./voice-maths";
import { parseNumeric } from "./worksheet-marking";
import { answerToDoc, docToAnswer } from "./rich-answer";

const EX_QUESTION = "The discrete random variable $X$ has the probability distribution shown.\n$x$ | 0 | 1 | 2 | 3\n$P(X = x)$ | 0.2 | 0.5 | 0.2 | 0.1\nCalculate $E(X)$. [2]";

/** The founder's E(X) answer, phrase by phrase (spoken notation already mapped by the app), with the old cleanup of each. */
const EX: SpokenLine[] = [
  { spoken: "okay so to calculate the value of E(X)", wrote: "To calculate the value of $E(X)$,", math: false },
  { spoken: "what you would need to do is multiply 0 1 2 3 with its probability", wrote: "you would need to multiply 0, 1, 2, 3 with its probability.", math: false },
  { spoken: "to Josh maybe it's a while", wrote: "To Josh, maybe it's a while.", math: false },
  {
    spoken: "and then you add them up so like you do on 0 * 0.2 + 1 * 0.5 + 2 * 0.2 + 3 * 0.1",
    wrote: "Then you add them up, so you do $0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$",
    math: false,
  },
];
const said = (lines: SpokenLine[]) => lines.map((l) => l.spoken).join(" ");

/** The founder's E(X) answer as written: one step per line, the "=" signs aligned, a long step's terms carried onto indented rows. */
const EX_ALIGNED =
  "$\\begin{aligned} E(X) &= \\sum x\\,P(X=x) \\\\ &= 0 \\times 0.2 + 1 \\times 0.5 \\\\ &\\quad {}+ 2 \\times 0.2 \\\\ &\\quad {}+ 3 \\times 0.1 \\\\ &= 0 + 0.5 \\\\ &\\quad {}+ 0.4 + 0.3 \\\\ &= 1.2 \\end{aligned}$";

test("founder's E(X): exam-style working, the method as notation, the sum finished by the app, a step per line", () => {
  // What the model writes, including its own arithmetic: the guard cuts the results, the app's evaluator redoes them.
  const model = "$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$";
  const r = contextualAnswer({ text: model }, EX, EX_QUESTION);
  assert.equal(r.source, "context");
  assert.equal(r.text, EX_ALIGNED);
  // No filler or off-topic fragment survives, and it is one line of the answer (the steps are maths lines), not a numbered list.
  assert.doesNotMatch(r.text, /Josh|okay|would need|\n/);
});

test("founder's E(X): a model that stops where they stopped gets the same finished line", () => {
  const model = "$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$";
  const r = contextualAnswer({ text: model }, EX, EX_QUESTION);
  assert.equal(r.source, "context");
  assert.equal(r.text, EX_ALIGNED);
});

test("guard: a wrong result the model worked out is cut, and the app's evaluator gives the true value", () => {
  const model = "$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 1.3$";
  const r = contextualAnswer({ text: model }, EX, EX_QUESTION);
  assert.doesNotMatch(r.text, /1\.3/);
  assert.match(r.text, /&= 1\.2 \\end\{aligned\}\$$/);
});

test("guard: a result the student said themselves is kept, even a wrong one, and not 'corrected'", () => {
  const lines: SpokenLine[] = [{ spoken: "0 * 0.2 + 1 * 0.5 + 2 * 0.2 + 3 * 0.1 equals 1.3", wrote: "", math: true }];
  const r = contextualAnswer({ text: "$0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 1.3$" }, lines, EX_QUESTION);
  assert.equal(r.source, "context");
  assert.equal(r.text, "$0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 1.3$");
});

test("filler and off-topic: dropped from the answer, kept in what they said", () => {
  const lines: SpokenLine[] = [
    { spoken: "um okay so like", wrote: "", math: false },
    { spoken: "hang on mum I'm doing homework", wrote: "Hang on, Mum, I'm doing homework.", math: false },
    { spoken: "the area is 6 times 4 which is 24 centimetres squared", wrote: "The area is $6 \\times 4 = 24\\text{ cm}^2$", math: false },
  ];
  const r = contextualAnswer({ text: "Area $= 6 \\times 4 = 24\\text{ cm}^2$" }, lines, "Find the area of a 6 cm by 4 cm rectangle.");
  assert.equal(r.source, "context");
  assert.equal(r.text, "Area $= 6 \\times 4 = 24\\text{ cm}^2$");
});

test("self-correction: the corrected version is written, the slip is not", () => {
  const lines: SpokenLine[] = [
    { spoken: "the probability is 3 over 9", wrote: "The probability is $\\frac{3}{9}$", math: false },
    { spoken: "no wait scratch that I mean 4 over 9", wrote: "I mean $\\frac{4}{9}$", math: false },
  ];
  const r = contextualAnswer({ text: "$P = \\frac{4}{9}$" }, lines, "A bag has 4 red and 5 blue balls. Find the probability of red.");
  assert.equal(r.source, "context");
  assert.equal(r.text, "$P = \\frac{4}{9}$");
});

test("explanation: biology 'why does the cell swell' becomes clear sentences in their words", () => {
  const lines: SpokenLine[] = [
    { spoken: "um so basically the water goes into the cell", wrote: "Basically, the water goes into the cell", math: false },
    { spoken: "cause like there's more water outside the cell than inside", wrote: "because there's more water outside the cell than inside.", math: false },
    { spoken: "it goes in by osmosis I think through the membrane", wrote: "It goes in by osmosis, I think, through the membrane.", math: false },
    { spoken: "wait no through the partially permeable membrane", wrote: "Wait, no, through the partially permeable membrane.", math: false },
    { spoken: "and then the cell gets bigger and swells", wrote: "And then the cell gets bigger and swells.", math: false },
  ];
  const model =
    "Water goes into the cell by osmosis through the partially permeable membrane, because there is more water outside the cell than inside. The cell gets bigger and swells.";
  const r = contextualAnswer({ text: model }, lines, "A red blood cell is placed in distilled water. Explain why the cell swells. [3]");
  assert.equal(r.source, "context");
  assert.equal(r.text, model);
});

test("explanation: a technical term they never said (added credit) fails, and their own lines are written instead", () => {
  const lines: SpokenLine[] = [
    { spoken: "the water goes into the cell because there's more water outside", wrote: "The water goes into the cell because there's more water outside.", math: false },
  ];
  const model = "Water moves into the cell by osmosis, down a water potential gradient, through the partially permeable membrane.";
  const check = guardContextual(model, said(lines));
  assert.equal(check.ok, false);
  assert.equal(check.reason, "word");
  const r = contextualAnswer({ text: model }, lines, "Explain why the cell swells.");
  assert.equal(r.source, "fallback");
  assert.equal(r.text, "The water goes into the cell because there's more water outside.");
});

test("guard: a negation they did not say fails (it flips the claim)", () => {
  const check = guardContextual("The cell does not burst.", "the cell bursts");
  assert.equal(check.ok, false);
  assert.equal(check.detail, "not");
  assert.equal(guardContextual("The cell does not burst.", "the cell doesn't burst").ok, true);
});

test("guard: an added number fails", () => {
  // In the words: the model states a value they never said.
  const a = guardContextual("So the answer is 1.2.", "multiply each value by its probability and add them up");
  assert.deepEqual([a.ok, a.reason, a.detail], [false, "number", "1.2"]);
  // In maths, as the first thing: not a worked result of theirs, so it fails rather than being trimmed.
  const b = guardContextual("$E(X) = 1.2$", "so E(X) is the expected value of the sum");
  assert.equal(b.ok, false);
  assert.equal(b.reason, "number");
  // A given from the question they did not say.
  const c = guardContextual("$0 \\times 0.2 + 1 \\times 0.5$", "zero times 0.2 plus one times the next one");
  assert.deepEqual([c.ok, c.detail], [false, "0.5"]);
});

test("naming the method: notation for the method they described is fine", () => {
  const spoken = "you multiply each value by its probability and add them all up 0 * 0.2 + 1 * 0.5 + 2 * 0.2 + 3 * 0.1";
  const r = guardContextual("$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$", `the expected value ${spoken}`, EX_QUESTION);
  assert.equal(r.ok, true, JSON.stringify(r));
});

test("naming the method: a formula for a method they never described fails", () => {
  const sum = "0 times 0.2 plus 1 times 0.5 plus 2 times 0.2 plus 3 times 0.1";
  // Only the numbers said: no expectation, no 'each by its probability'.
  const a = guardContextual("$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$", sum, EX_QUESTION);
  assert.equal(a.ok, false);
  assert.equal(a.reason, "notation");
  // Multiplied by the probabilities but never said to add them: no \sum.
  const b = guardContextual("$\\sum x\\,P(X=x)$", "the expected value you multiply each value by its probability", EX_QUESTION);
  assert.deepEqual([b.ok, b.detail], [false, "\\sum"]);
  // A variance formula when they described the mean.
  const c = guardContextual(
    "$\\mathrm{Var}(X) = E(X^2) - [E(X)]^2$",
    "the expected value you multiply each value by its probability and add them up",
    EX_QUESTION,
  );
  assert.equal(c.ok, false);
  // A function they never named.
  const d = guardContextual("$\\sin(30)$", "30 degrees", "");
  assert.deepEqual([d.ok, d.detail], [false, "\\sin"]);
});

test("fallback: the server could not compose, or the check failed: the old phrase-by-phrase lines", () => {
  assert.deepEqual(contextualAnswer(null, EX, EX_QUESTION), { text: layoutWorking(conservativeAnswer(EX)), source: "fallback", reason: "server" });
  assert.equal(contextualAnswer({ text: "", fallback: true }, EX, EX_QUESTION).source, "fallback");
  const bad = contextualAnswer({ text: "$E(X) = 1.2$" }, EX, EX_QUESTION);
  assert.equal(bad.source, "fallback");
  assert.equal(bad.reason, "number");
  assert.equal(
    bad.text,
    "To calculate the value of $E(X)$, you would need to multiply 0, 1, 2, 3 with its probability. To Josh, maybe it's a while. Then you add them up, so you do\n" +
      "$\\begin{aligned} &0 \\times 0.2 + 1 \\times 0.5 \\\\ &\\quad {}+ 2 \\times 0.2 + 3 \\times 0.1 \\\\ &= 0 + 0.5 + 0.4 + 0.3 \\\\ &= 1.2 \\end{aligned}$",
  );
  // Nothing said: nothing written.
  assert.deepEqual(contextualAnswer({ text: "anything" }, [], EX_QUESTION), { text: "", source: "context" });
});

test("guard: an answer far longer than what was said fails", () => {
  const r = guardContextual("water ".repeat(80), "water goes in");
  assert.equal(r.reason, "length");
});

test("lists stay lists; list numbers are layout, not claimed numbers", () => {
  const spoken = "first the enzyme binds to the substrate then the substrate is broken down then the products are released";
  const r = guardContextual("1. The enzyme binds to the substrate.\n2. The substrate is broken down.\n3. The products are released.", spoken);
  assert.equal(r.ok, true, JSON.stringify(r));
});

test("single-line boxes: the answer is one line", () => {
  const lines: SpokenLine[] = [{ spoken: "it's 4 over 9", wrote: "$\\frac{4}{9}$", math: true }];
  assert.equal(contextualAnswer({ text: "$\\frac{4}{9}$" }, lines, "", true).text, "$\\frac{4}{9}$");
});

test("Edit: a hand-edited answer stays as edited, what is said after it goes under it", () => {
  assert.equal(partAnswer(null, "$x = 2$"), "$x = 2$");
  assert.equal(partAnswer("My edit", ""), "My edit");
  assert.equal(partAnswer("My edit", "and then more"), "My edit\nand then more");
  assert.equal(partAnswer("My edit", "more", true), "My edit more");
});

test("layout: guarding sees one chain; a model that sent aligned working passes the same check", () => {
  // The guard never sees the layout tokens (\\begin, &, \\\\): it would read "aligned" as an unsaid word.
  assert.equal(guardContextual(EX_ALIGNED, said(EX), EX_QUESTION).ok, false);
  // Flattening restores the one-line chain, continuation rows included.
  assert.equal(flattenWorking(EX_ALIGNED), "$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1 = 0 + 0.5 + 0.4 + 0.3 = 1.2$");
  assert.equal(guardContextual(flattenWorking(EX_ALIGNED), said(EX), EX_QUESTION).ok, true);
  const r = contextualAnswer({ text: EX_ALIGNED }, EX, EX_QUESTION);
  assert.equal(r.source, "context");
  assert.equal(r.text, EX_ALIGNED);
});

test("layout: a one-line box gets the chain on one line", () => {
  const model = "$E(X) = \\sum x\\,P(X=x) = 0 \\times 0.2 + 1 \\times 0.5 + 2 \\times 0.2 + 3 \\times 0.1$";
  const r = contextualAnswer({ text: model }, EX, EX_QUESTION, true);
  assert.doesNotMatch(r.text, /aligned|&|\n/);
  assert.match(r.text, /= 0 \+ 0\.5 \+ 0\.4 \+ 0\.3 = 1\.2\$$/);
});

test("layout: explanations are unchanged", () => {
  const lines: SpokenLine[] = [{ spoken: "the water goes into the cell by osmosis", wrote: "", math: false }];
  const r = contextualAnswer({ text: "The water goes into the cell by osmosis." }, lines, "Explain why the cell swells.");
  assert.equal(r.text, "The water goes into the cell by osmosis.");
});

test("layout: the aligned answer survives the answer box and marking", () => {
  // The answer box keeps it as one maths chip on one line, and saves it back unchanged.
  const doc = answerToDoc(EX_ALIGNED);
  assert.equal(doc.content.length, 1);
  assert.deepEqual(doc.content[0], { type: "paragraph", content: [{ type: "inlineMath", attrs: { latex: EX_ALIGNED.slice(1, -1) } }] });
  assert.equal(docToAnswer(doc), EX_ALIGNED);
  // Local marking reads the result after the last "=".
  assert.equal(parseNumeric(EX_ALIGNED), 1.2);
});
