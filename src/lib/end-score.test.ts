import assert from "node:assert/strict";
import { test } from "node:test";
import { endBand, endPercent, endScore, writtenMarks } from "./end-score";

const marking = (achievedPoints: number, totalPoints: number, extra: Record<string, unknown> = {}) => ({
  points: [],
  achievedPoints,
  totalPoints,
  correct: achievedPoints >= totalPoints,
  ...extra,
});

const NONE = { got: 0, outOf: 0, trail: [] };

test("quizzes and cards only: the server's numbers, counted in answers", () => {
  const score = endScore({ answered: 5, correct: 4, mistakes: 1 }, NONE);
  assert.deepEqual(score, { got: 4, outOf: 5, accuracy: 0.8, unit: "answers", items: 5, itemsRight: 4, covers: "all" });
  assert.equal(endPercent(score), 80);
  assert.equal(endBand(score), "strong");
});

test("the bug: all quiz answers right, two worksheet parts lost marks: no longer 100% beside 'Fix your 2 mistakes'", () => {
  const written = writtenMarks([
    { id: "ws", type: "worksheet", draft: { markings: { "0-0": marking(2, 4), "0-1": marking(1, 3), "1-0": marking(2, 2) } } },
  ]);
  assert.deepEqual(written, { got: 5, outOf: 9, trail: [false, false, true] });
  const score = endScore({ answered: 5, correct: 5, mistakes: 2 }, written);
  assert.equal(score.unit, "marks");
  assert.equal(score.got, 10);
  assert.equal(score.outOf, 14);
  assert.equal(endPercent(score), 71);
  assert.equal(endBand(score), "okay");
  // Two answers to fix, the same two the mistakes line counts.
  assert.equal(score.items - score.itemsRight, 2);
  assert.equal(score.covers, "all");
});

test("everything right, written work included: flawless, in marks", () => {
  const written = writtenMarks([{ id: "la", type: "worksheet", draft: { answer: "kept on the device", marking: marking(6, 6) } }]);
  const score = endScore({ answered: 3, correct: 3, mistakes: 0 }, written);
  assert.equal(score.unit, "marks");
  assert.equal(endPercent(score), 100);
  assert.equal(endBand(score), "perfect");
});

test("mistakes the score cannot see: it says what it covers and is never flawless", () => {
  // A gap-fill or an earlier attempt left mistakes; quizzes and cards were all right.
  const score = endScore({ answered: 5, correct: 5, mistakes: 2 }, NONE);
  assert.equal(score.covers, "quizzes");
  assert.equal(endBand(score), "strong");
  // With a wrong answer on show the two lines already agree.
  assert.equal(endScore({ answered: 5, correct: 4, mistakes: 2 }, NONE).covers, "all");
});

test("a mark won back on a second try still counts as lost: it is still a mistake to fix", () => {
  const written = writtenMarks([
    { id: "la", type: "worksheet", draft: { marking: marking(4, 4, { recovery: { first: 2, attempts: 1, open: false } }) } },
  ]);
  assert.deepEqual(written, { got: 2, outOf: 4, trail: [false] });
});

test("a part left blank is not in the score; a part answered and given nothing is", () => {
  const written = writtenMarks([
    {
      id: "ws",
      type: "worksheet",
      draft: { markings: { "0-0": marking(0, 2), "0-1": marking(0, 3), "0-2": marking(1, 1) }, skipped: { "0-1": true } },
    },
  ]);
  assert.deepEqual(written, { got: 1, outOf: 3, trail: [false, true] });
});

test("parts are read in the order asked (step 2 before step 10)", () => {
  const written = writtenMarks([
    { id: "ws", type: "worksheet", draft: { markings: { "10-0": marking(1, 1), "2-0": marking(0, 1), "0-0": marking(1, 1) } } },
  ]);
  assert.deepEqual(written.trail, [true, false, true]);
});

test("drafts held on the device win over the server's copy; other activity types add nothing", () => {
  const activities = [
    { id: "ws", type: "worksheet", draft: { markings: { "0-0": marking(0, 2) } } },
    { id: "q", type: "mcq", draft: { markings: { "0-0": marking(0, 9) }, answersByQ: [1, 2] } },
  ];
  const written = writtenMarks(activities, (id, d) => (id === "ws" ? { markings: { "0-0": marking(2, 2) } } : d));
  assert.deepEqual(written, { got: 2, outOf: 2, trail: [true] });
});

test("broken or missing drafts are ignored, not counted as zero", () => {
  const written = writtenMarks([
    { id: "a", type: "worksheet" },
    { id: "b", type: "worksheet", draft: { markings: { "0-0": null, "0-1": { achievedPoints: "2", totalPoints: 2 }, "0-2": marking(1, 0) } } },
  ]);
  assert.deepEqual(written, NONE);
});

test("nothing marked: no score at all", () => {
  const score = endScore({ answered: 0, correct: 0, mistakes: 0 }, NONE);
  assert.equal(score.accuracy, null);
  assert.equal(endPercent(score), null);
  assert.equal(endBand(score), "done");
});

test("per cent: 100 only for a full score, 0 only for an empty one", () => {
  const written = { got: 199, outOf: 200, trail: [false] };
  assert.equal(endPercent(endScore({ answered: 0, correct: 0 }, written)), 99);
  assert.equal(endPercent(endScore({ answered: 0, correct: 0 }, { got: 1, outOf: 400, trail: [false] })), 1);
  assert.equal(endPercent(endScore({ answered: 2, correct: 0 }, NONE)), 0);
});

test("half marks add up without rounding noise", () => {
  const written = writtenMarks([{ id: "ws", type: "worksheet", draft: { markings: { "0-0": marking(0.1, 1), "0-1": marking(0.2, 1) } } }]);
  assert.equal(written.got, 0.3);
});
