import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_HINTS,
  chipsAreSafe,
  chipsFor,
  chunkReply,
  cutSnippet,
  hintChip,
  hintMessage,
  parseQuickCheck,
  safeIntent,
  splitSentences,
  unclosedMarker,
  type ItemStatus,
} from "./copilot-chat";

const STATUSES: ItemStatus[] = ["none", "unanswered", "wrong", "right", "answered"];

test("answer guard: a why for an unanswered item is sent as a hint", () => {
  assert.equal(safeIntent("why", "unanswered"), "hint");
  assert.equal(safeIntent("hint", "unanswered"), "hint");
  assert.equal(safeIntent("why", "wrong"), "why");
  assert.equal(safeIntent("why", "right"), "why");
  assert.equal(safeIntent("why", "answered"), "why");
  assert.equal(safeIntent(undefined, "unanswered"), undefined);
});

test("answer guard: no chip asks for or explains the answer before the student answers", () => {
  for (let hints = 0; hints <= MAX_HINTS + 1; hints++)
    for (const replied of [false, true]) {
      const chips = chipsFor({ status: "unanswered", hintsGiven: hints, replied, inSession: true });
      assert.ok(chips.length > 0);
      assert.ok(chipsAreSafe(chips, "unanswered"), JSON.stringify(chips));
      assert.ok(chips.every((c) => c.intent !== "why"));
    }
});

test("answer guard: the safety check catches an answer-seeking chip", () => {
  assert.equal(chipsAreSafe([{ id: "x", label: "Show me the answer" }], "unanswered"), false);
  assert.equal(chipsAreSafe([{ id: "x", label: "Why?", intent: "why" }], "unanswered"), false);
  assert.equal(chipsAreSafe([{ id: "x", label: "Why?", intent: "why" }], "wrong"), true);
});

test("chips change with where the student is", () => {
  const labels = (status: ItemStatus, replied = false, hintsGiven = 0) =>
    chipsFor({ status, hintsGiven, replied, inSession: true }).map((c) => c.label);
  assert.deepEqual(labels("unanswered"), ["Give me a hint", "Explain the idea", "Show a similar example"]);
  assert.deepEqual(labels("wrong").slice(0, 2), ["Why was I wrong?", "Quiz me on this"]);
  assert.equal(labels("right")[0], "Why is that right?");
  assert.ok(labels("unanswered", true).includes("Simpler please"));
  assert.ok(labels("none", true).includes("Another example"));
  for (const s of STATUSES) assert.ok(labels(s, true).length <= 4);
  assert.deepEqual(chipsFor({ status: "unanswered", hintsGiven: 0, replied: false, inSession: false }), []);
});

test("a one-off chip is not offered again once tapped", () => {
  const first = chipsFor({ status: "wrong", hintsGiven: 0, replied: true, inSession: true });
  assert.equal(first[0].id, "why-wrong");
  const after = chipsFor({ status: "wrong", hintsGiven: 0, replied: true, inSession: true, used: ["why-wrong", "quiz"] });
  assert.ok(!after.some((c) => c.id === "why-wrong"));
  assert.ok(after.some((c) => c.id === "quiz"), "quizzing again is fine");
});

test("hint ladder: one rung at a time, then stops", () => {
  assert.equal(hintChip(0)?.label, "Give me a hint");
  assert.equal(hintChip(0)?.message, undefined, "the first hint uses the server's wording");
  assert.equal(hintChip(1)?.label, `Next hint (2 of ${MAX_HINTS})`);
  assert.match(hintChip(1)?.message ?? "", /without giving the answer/);
  assert.equal(hintChip(MAX_HINTS), null);
  assert.equal(hintMessage(1), undefined);
  const chips = chipsFor({ status: "unanswered", hintsGiven: MAX_HINTS, replied: true, inSession: true });
  assert.ok(!chips.some((c) => c.intent === "hint"));
});

test("chunkReply: paragraphs become bubbles; lead-ins, display maths and lists stay together", () => {
  const text = [
    "Order doesn't matter in a committee.",
    "So you divide out the repeats:",
    "$$\\binom{n}{r} = \\frac{n!}{r!(n-r)!}$$",
    "Steps:\n- count ordered lists\n- divide by $r!$",
    "Try a small case.",
  ].join("\n\n");
  assert.deepEqual(chunkReply(text), [
    "Order doesn't matter in a committee.",
    "So you divide out the repeats:\n\n$$\\binom{n}{r} = \\frac{n!}{r!(n-r)!}$$",
    "Steps:\n- count ordered lists\n- divide by $r!$",
    "Try a small case.",
  ]);
});

test("chunkReply: never splits a $$ block or a code fence with blank lines inside", () => {
  const text = "Look:\n\n$$\na = 1\n\nb = 2\n$$\n\nDone.";
  const chunks = chunkReply(text);
  assert.equal(chunks.length, 2);
  assert.ok(chunks[0].includes("a = 1") && chunks[0].includes("b = 2"));
  const code = "```\nx\n\ny\n```\n\nAfter.";
  assert.deepEqual(chunkReply(code), ["```\nx\n\ny\n```", "After."]);
});

test("chunkReply: a long paragraph splits at sentence ends, never inside maths", () => {
  const long =
    "If order did matter you would have $8 \\times 7 \\times 6 = 336$ ordered lists of people to look at here. " +
    "But each committee of $3$ shows up $3! = 6$ times in that list, once for every ordering of the same three people. " +
    "So you divide by six to count each committee once, which gives the number of committees we want in the end.";
  const pieces = chunkReply(long, 300);
  assert.ok(pieces.length >= 2);
  assert.equal(pieces.join(" "), long);
  for (const p of pieces) assert.equal(((p.match(/\$/g) ?? []).length) % 2, 0, p);
  // A full stop inside maths is not a sentence end.
  assert.deepEqual(splitSentences("Take $a. B$ and more words here. Then go on.", 5), ["Take $a. B$ and more words here.", "Then go on."]);
});

test("parseQuickCheck: lettered options at the end of a reply become buttons", () => {
  const q = parseQuickCheck("Quick check: how many pairs from $5$ players?\n\nA) $10$\nB) $20$\nC) $25$");
  assert.ok(q);
  assert.equal(q.stem, "Quick check: how many pairs from $5$ players?");
  assert.deepEqual(q.options, [
    { letter: "A", text: "$10$" },
    { letter: "B", text: "$20$" },
    { letter: "C", text: "$25$" },
  ]);
  assert.equal(q.after, "");
  const bold = parseQuickCheck("Which is right?\n- **A.** one\n- **B.** two\n\nReply with a letter.");
  assert.deepEqual(bold?.options.map((o) => o.text), ["one", "two"]);
  assert.equal(bold?.after, "Reply with a letter.");
});

test("parseQuickCheck: ignores replies without a proper A, B… run", () => {
  assert.equal(parseQuickCheck("Just prose. A) only one option"), null);
  assert.equal(parseQuickCheck("Pick:\nB) two\nC) three"), null);
  assert.equal(parseQuickCheck("A) no stem\nB) here"), null);
});

test("unclosedMarker finds the pair a cut split", () => {
  assert.equal(unclosedMarker("so $\\binom{n}{r}$ and **bold**"), -1);
  assert.equal(unclosedMarker("divide the $n-r"), 11);
  assert.equal(unclosedMarker("see **Worked example"), 4);
  assert.equal(unclosedMarker("$$x = 1"), 0);
  assert.equal(unclosedMarker("it costs $5 each"), -1, "money is not maths");
  assert.equal(unclosedMarker("a \\$ sign"), -1);
});

test("cutSnippet: never splits $…$, $$…$$ or **…** (the founder's note snippet)", () => {
  const raw =
    "Choosing who is in a group is the same as choosing who is left out, so $\\binom{n}{r}=\\binom{n}{n-r}$. **Worked example: Count unordered groups** From 8 people choose 3: the order of the 3 does not matter, so divide the $n-r";
  const out = cutSnippet(raw);
  assert.equal(unclosedMarker(out.replace(/…$/, "")), -1);
  assert.ok(out.includes("$\\binom{n}{r}=\\binom{n}{n-r}$"));
  assert.ok(out.endsWith("…"));
  assert.ok(!out.includes("$n-r"));
});

test("cutSnippet: a cut inside a pair reaches its close when near, or steps back before it", () => {
  const near = `${"word ".repeat(40)}so $a + b = c$ and more text after it all.`;
  const cutNear = cutSnippet(near, 210);
  assert.ok(cutNear.includes("$a + b = c$"), cutNear);
  const far = `${"word ".repeat(40)}see **${"x".repeat(200)}** end`;
  const cutFar = cutSnippet(far, 220);
  assert.ok(!cutFar.includes("**"), cutFar);
  assert.ok(cutFar.endsWith("…"));
  const display = `${"word ".repeat(40)}$$\\sum_{k=0}^{n} ${"k + ".repeat(60)}1$$ after`;
  assert.ok(!cutSnippet(display).includes("$$"));
});

test("cutSnippet: short balanced passages are left alone", () => {
  assert.equal(cutSnippet("A permutation is an arrangement;  order matters."), "A permutation is an arrangement; order matters.");
  assert.equal(cutSnippet("Already cut at $x$ nicely…"), "Already cut at $x$ nicely…");
});
