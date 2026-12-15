import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_HINTS,
  WHY_CHIPS,
  chipsAreSafe,
  chipsFor,
  chunkReply,
  cutSnippet,
  hintChip,
  hintMessage,
  localChipLabel,
  parseQuickCheck,
  pinnedQuestion,
  safeIntent,
  screenItem,
  splitSentences,
  unclosedMarker,
  type Chip,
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
  assert.deepEqual(labels("wrong").slice(0, 3), ["Why was I wrong?", "Try one like it", "Quiz me on this"]);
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

test("after a Why, \"Try one like it\" is the first thing offered, and can be asked for again", () => {
  for (const status of ["wrong", "answered"] as const) {
    const after = chipsFor({ status, hintsGiven: 0, replied: true, inSession: true, used: [...WHY_CHIPS] });
    assert.equal(after[0].id, "try-similar", status);
    assert.equal(after[0].label, "Try one like it");
    assert.equal(after[0].intent, undefined, "a plain request: it never asks for this question's answer");
    const again = chipsFor({ status, hintsGiven: 0, replied: true, inSession: true, used: [...WHY_CHIPS, "try-similar"] });
    assert.equal(again[0].id, "try-similar", "another one is fine");
  }
  // Never before the student has answered, and not on the Copilot page (no question to be like).
  assert.ok(!chipsFor({ status: "unanswered", hintsGiven: 0, replied: true, inSession: true }).some((c) => c.id === "try-similar"));
  assert.ok(!chipsFor({ status: "wrong", hintsGiven: 0, replied: true, inSession: false }).some((c) => c.id === "try-similar"));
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

// ---------------------------------------------------------------------------
// Translated chip labels (display only; what a chip sends stays English)

/** Keys per block of src/lib/i18n/copilot-chat.ts ("english", then each locale), read as text (it imports the React i18n module). */
function copilotStrings(): Record<string, Set<string>> {
  const src = readFileSync(new URL("./i18n/copilot-chat.ts", import.meta.url), "utf8");
  const blocks: Record<string, Set<string>> = {};
  let current: string | null = null;
  for (const line of src.split("\n")) {
    const open = line.match(/^(?:const (english) = \{|\s{2}([a-z]{2}): \{)$/);
    if (open) current = open[1] ?? open[2];
    else if (/^\s*\},?$/.test(line) || /^\};$/.test(line)) current = null;
    else if (current) {
      const key = line.match(/^\s*"(copilotChat\.[^"]+)":/);
      if (key) (blocks[current] ??= new Set()).add(key[1]);
    }
  }
  return blocks;
}

function allChips(): Chip[] {
  const out: Chip[] = [];
  for (const status of STATUSES)
    for (let hints = 0; hints <= MAX_HINTS; hints++)
      for (const replied of [false, true])
        for (const inSession of [false, true]) out.push(...chipsFor({ status, hintsGiven: hints, replied, inSession }));
  return out;
}

test("chip labels: every chip has a translation key, and English keys match chipsFor's labels", () => {
  const src = readFileSync(new URL("./i18n/copilot-chat.ts", import.meta.url), "utf8");
  const english = new Map([...src.matchAll(/^\s{2}"(copilotChat\.chip\.[^"]+)": "([^"]*)",$/gm)].map((m) => [m[1], m[2]]));
  const t = (key: string) => english.get(key) ?? key;
  for (const c of allChips()) {
    const label = localChipLabel(c, t);
    if (c.id.startsWith("hint-")) assert.equal(label, c.label, c.id);
    else {
      assert.ok(english.has(`copilotChat.chip.${c.id}`), `no key for chip ${c.id}`);
      assert.equal(label, c.label, `English label for ${c.id} must match lib/copilot-chat.ts`);
    }
  }
});

test("chip labels: es, fr, de, zh, hi and tl translate every copilot chat string", () => {
  const blocks = copilotStrings();
  const english = blocks.english;
  assert.ok(english && english.size > 40, "english block parsed");
  for (const locale of ["es", "fr", "de", "zh", "hi", "tl"]) {
    const keys = blocks[locale] ?? new Set();
    const missing = [...english].filter((k) => !keys.has(k));
    const extra = [...keys].filter((k) => !english.has(k));
    assert.deepEqual(missing, [], `${locale} is missing keys`);
    assert.deepEqual(extra, [], `${locale} has keys English lacks`);
  }
});

test("chip labels: a translated label is display only; untranslated chips keep their own label", () => {
  const spanish: Record<string, string> = {
    "copilotChat.chip.hint": "Dame una pista",
    "copilotChat.chip.nextHint": "Otra pista ({n} de {max})",
    "copilotChat.chip.why-wrong": "¿Por qué fallé?",
  };
  const t = (key: string) => spanish[key] ?? key;
  const [first] = chipsFor({ status: "unanswered", hintsGiven: 0, replied: false, inSession: true });
  assert.equal(localChipLabel(first, t), "Dame una pista");
  assert.equal(localChipLabel(hintChip(1)!, t), `Otra pista (2 de ${MAX_HINTS})`);
  const why = chipsFor({ status: "wrong", hintsGiven: 0, replied: false, inSession: true })[0];
  assert.equal(localChipLabel(why, t), "¿Por qué fallé?");
  assert.equal(why.label, "Why was I wrong?", "chipsFor itself stays English (the guard tests read it)");
  const starter = { id: "Make flashcards from my notes", label: "Make flashcards from my notes" };
  assert.equal(localChipLabel(starter, t), starter.label);
});

// --- The question named at the top of the panel ---

const LABELS = { questionN: "Question {n}", thisQuestion: "This question" };
const MCQ = {
  id: "m1",
  type: "mcq",
  content: { type: "mcq", questions: [{ question: "What powers\n a star?" }, { question: "Which forces balance?" }] },
};
const SHEET = {
  id: "w1",
  type: "worksheet",
  content: {
    type: "worksheet",
    steps: [
      { title: "Question 1", parts: [{ label: "a", prompt: "State what luminosity means. [1]", type: "text", marks: 1 }] },
      { title: "Question 2", parts: [{ label: "a", prompt: "Outline why fusion needs heat. [2]", type: "text", marks: 2 }] },
      {
        title: "Question 3",
        intro: "A star has a surface temperature of 5800 K.",
        parts: [
          { label: "a", prompt: "Find the peak wavelength. [2]", type: "numeric", marks: 2 },
          { label: "b", prompt: "Explain how it changes for a hotter star. [2]", type: "text", marks: 2 },
        ],
      },
    ],
  },
};

test("the panel names the question on screen: a multiple-choice question's own text", () => {
  const item = screenItem(MCQ, 1);
  assert.deepEqual(item, { key: "m1:1", number: 2, text: "Which forces balance?" });
  assert.equal(screenItem(MCQ, 0).text, "What powers a star?");
  assert.equal(pinnedQuestion({ item, ...LABELS }), "Question 2 · Which forces balance?");
});

test("on a worksheet it follows the question and the part on screen", () => {
  // One part at a time: the part's own prompt, without the marks, and its label.
  const b = screenItem(SHEET, 2, 1);
  assert.deepEqual(b, { key: "w1:2:1", number: 3, part: "b", text: "Explain how it changes for a hotter star." });
  assert.equal(pinnedQuestion({ item: b, ...LABELS }), "Question 3 (b) · Explain how it changes for a hotter star.");
  // Moving to another part is another item (the hint ladder starts again).
  assert.notEqual(screenItem(SHEET, 2, 0).key, b.key);
  // Every part on screen: the stem; a question with one part: that part.
  assert.equal(screenItem(SHEET, 2).text, "A star has a surface temperature of 5800 K.");
  assert.deepEqual(screenItem(SHEET, 0, 0), { key: "w1:0", number: 1, text: "State what luminosity means." });
  // A position the worksheet does not have never throws.
  assert.deepEqual(screenItem(SHEET, 9), { key: "w1:9", number: 10 });
  assert.equal(screenItem(SHEET, 2, 7).text, "A star has a surface temperature of 5800 K.");
});

test("a Hint's question line never outlives its question", () => {
  // Prod: a Hint on question 1, then on to question 3 with the panel still open.
  const ask = { pinned: "Question 1 · State what luminosity means.", itemKey: "m1:0" };
  const q3 = screenItem(SHEET, 2, 0);
  assert.equal(pinnedQuestion({ item: q3, ask, ...LABELS }), "Question 3 (a) · Find the peak wavelength.");
  // On to an item with no text of its own (a flashcard): no stale line either.
  const card = screenItem({ id: "f1", type: "flashcard_review", content: {} }, 2);
  assert.equal(pinnedQuestion({ item: card, ask, ...LABELS }), undefined);
  assert.equal(pinnedQuestion({ item: undefined, ask, ...LABELS }), undefined);
  // Still on the question the Hint was for: its line is used when the item has no text.
  assert.equal(pinnedQuestion({ item: { key: "m1:0", number: 1 }, ask, ...LABELS }), ask.pinned);
  // A request that names no question is only shown when nothing else is on screen.
  assert.equal(pinnedQuestion({ ask: { pinned: "Question 3 · Stem" }, ...LABELS }), "Question 3 · Stem");
  assert.equal(pinnedQuestion({ item: card, ask: { pinned: "Question 3 · Stem" }, ...LABELS }), undefined);
  assert.equal(pinnedQuestion({ item: { key: "k", text: "Stem" }, ...LABELS }), "This question · Stem");
});
