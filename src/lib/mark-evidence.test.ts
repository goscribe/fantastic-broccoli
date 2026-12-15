import { test } from "node:test";
import assert from "node:assert/strict";

import type { MarkedPoint } from "@/types";
import { answerPieces, evidenceSpans, locateQuote, plusLabel, revealStepMs, revealSteps, scoreAfter, REVEAL_MAX_MS } from "./mark-evidence";

const ANSWER = "The mass defect is 0.002 kg.\nSo  E = mc²\n= 0.002 × (3.0 × 10^8)² = 1.8 × 10^14 J. Just under 2 × 10^14 J.";
const cut = (answer: string, span: { start: number; end: number } | null) => (span ? answer.slice(span.start, span.end) : null);

const point = (achievedPoints: number, extra: Partial<MarkedPoint> = {}, worth = 1): MarkedPoint => ({ point: worth, requirements: "r", achievedPoints, feedback: "", ...extra });

test("a quote is found exactly, as the answer wrote it", () => {
  assert.equal(cut(ANSWER, locateQuote(ANSWER, "The mass defect is 0.002 kg")), "The mass defect is 0.002 kg");
  assert.equal(cut(ANSWER, locateQuote(ANSWER, "“E = mc²”")), "E = mc²");
});

test("then ignoring case and white space, still as the answer's own characters", () => {
  assert.equal(cut(ANSWER, locateQuote(ANSWER, "so e = mc² = 0.002")), "So  E = mc²\n= 0.002");
  assert.equal(cut("Energy   IS conserved", locateQuote("Energy   IS conserved", "energy is conserved")), "Energy   IS conserved");
});

test("a quote that is not in the answer is not highlighted", () => {
  assert.equal(locateQuote(ANSWER, "E = mc^2"), null, "different characters");
  assert.equal(locateQuote(ANSWER, "the energy released is large"), null);
  assert.equal(locateQuote(ANSWER, ""), null);
  assert.equal(locateQuote(ANSWER, null), null);
  assert.equal(locateQuote(ANSWER, undefined), null);
  assert.equal(locateQuote("", "anything"), null);
});

test("never the middle of a word: a unit is not found inside another word", () => {
  // "J" is in "Just" too; the unit after the number is the one that counts.
  const short = "Just 5 J of work";
  assert.deepEqual(locateQuote(short, "J"), { start: 7, end: 8 });
  assert.equal(locateQuote("Justice", "J"), null);
  assert.equal(locateQuote("the catalyst speeds it up", "cat"), null);
  assert.equal(cut("rate ∝ 1/t.", locateQuote("rate ∝ 1/t.", "1/t")), "1/t");
});

test("two points never light up the same words", () => {
  const twice = "It speeds up. Then it speeds up again.";
  const first = locateQuote(twice, "speeds up");
  assert.deepEqual(first, { start: 3, end: 12 });
  assert.deepEqual(locateQuote(twice, "speeds up", [first!]), { start: 22, end: 31 });
  assert.equal(locateQuote(twice, "It speeds up. Then", [first!]), null, "overlaps a span already taken, and occurs once");
});

test("spans: only points that earned marks, evidence before quote, in reading order", () => {
  const points = [
    point(1, { evidence: "1.8 × 10^14 J" }),
    point(0, { evidence: "The mass defect is 0.002 kg", missing: "Say what the mass turns into." }),
    point(1, { quote: "E = mc²" }),
    point(1, { evidence: null, quote: "0.002 kg" }),
    point(1, { evidence: "not in the answer" }),
    point(0.5, { evidence: "(3.0 × 10^8)²" }),
  ];
  const spans = evidenceSpans(ANSWER, points);
  assert.deepEqual(spans.map((s) => [s.point, ANSWER.slice(s.start, s.end)]), [
    [3, "0.002 kg"],
    [2, "E = mc²"],
    [5, "(3.0 × 10^8)²"],
    [0, "1.8 × 10^14 J"],
  ]);
  const pieces = answerPieces(ANSWER, spans);
  assert.equal(pieces.map((p) => p.text).join(""), ANSWER, "nothing of the answer is lost or repeated");
  assert.deepEqual(pieces.filter((p) => p.point !== null).map((p) => p.point), [3, 2, 5, 0]);
});

test("optional fields: a marking with no evidence and no quotes has no spans, and the answer is one plain piece", () => {
  const old = [point(1), point(0)];
  assert.deepEqual(evidenceSpans(ANSWER, old), []);
  assert.deepEqual(answerPieces(ANSWER, []), [{ text: ANSWER, point: null }]);
  assert.deepEqual(answerPieces("", []), []);
  // The steps still run: one per earned point, one per missed point.
  assert.deepEqual(revealSteps(old, []), [
    { kind: "earned", point: 0, marks: 1 },
    { kind: "missing", point: 1, marks: 0 },
  ]);
});

test("reveal order: lit points in reading order, then other earned points, then what is missing", () => {
  const points = [point(1, { evidence: "1.8 × 10^14 J" }), point(0), point(1, { evidence: "E = mc²" }), point(1), point(0.5, { evidence: "0.002 kg" }, 1)];
  const steps = revealSteps(points, evidenceSpans(ANSWER, points));
  assert.deepEqual(steps.map((s) => `${s.kind}:${s.point}:${s.marks}`), ["earned:4:0.5", "earned:2:1", "earned:0:1", "earned:3:1", "missing:1:0", "missing:4:0"]);
  assert.equal(scoreAfter(steps, 0), 0);
  assert.equal(scoreAfter(steps, 2), 1.5);
  assert.equal(scoreAfter(steps, steps.length), 3.5);
});

test("after a recovery only the marks won back are steps, counted on from the earlier score", () => {
  const points = [point(1, { evidence: "E = mc²" }), point(1, { evidence: "1.8 × 10^14 J", recovered: 1 }), point(0)];
  const steps = revealSteps(points, evidenceSpans(ANSWER, points), [1, 0, 0]);
  assert.deepEqual(steps, [
    { kind: "earned", point: 1, marks: 1 },
    { kind: "missing", point: 2, marks: 0 },
  ]);
  assert.equal(scoreAfter(steps, 0, 1), 1);
  assert.equal(scoreAfter(steps, 1, 1), 2);
  assert.deepEqual(revealSteps(points, [], [1, 1, 0]).filter((s) => s.kind === "earned"), [], "nothing new earned");
});

test("timing: about half a second a mark, about three seconds at most", () => {
  assert.equal(revealStepMs(0), 0);
  assert.equal(revealStepMs(1), 500);
  assert.equal(revealStepMs(6), 500);
  assert.equal(revealStepMs(12), 250);
  for (const n of [1, 3, 6, 7, 10, 25]) assert.ok(n * revealStepMs(n) <= REVEAL_MAX_MS, `${n} steps`);
});

test("the chip says how many marks", () => {
  assert.equal(plusLabel(1), "+1");
  assert.equal(plusLabel(0.5), "+0.5");
  assert.equal(plusLabel(2), "+2");
});
