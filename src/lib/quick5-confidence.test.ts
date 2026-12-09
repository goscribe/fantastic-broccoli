import { test } from "node:test";
import assert from "node:assert/strict";
import { ASK_QUICK5_CONFIDENCE, confidenceSkipKey, difficultyResults, quick5LevelLine, quick5Path, quick5SaidGot } from "./quick5-confidence";
import { confidenceResult } from "./start-check";

test("the confidence question is off before a Quick 5", () => {
  assert.equal(ASK_QUICK5_CONFIDENCE, false);
});

test("a rating, when one is given, maps to the server's two mixes (0-4 gentle, 5-10 standard)", () => {
  assert.deepEqual([0, 2, 4, 5, 7, 8, 10].map(quick5Path), ["gentle", "gentle", "gentle", "standard", "standard", "standard", "standard"]);
});

test("skip is remembered per subject: the question is asked once per subject", () => {
  assert.equal(confidenceSkipKey({ workspaceId: "ws1" }), "subject:ws1");
});

test("nothing asked: no 'You said' row on the end screen, for a Quick 5 or a full session", () => {
  assert.equal(quick5SaidGot(null, 3, 5), null);
  assert.equal(quick5SaidGot(undefined, 3, 5), null);
  assert.equal(confidenceResult(null, 3, 5), null);
  assert.equal(confidenceResult(undefined, 3, 5), null);
});

test("a Quick 5 shows its own score out of 5; the verdict still compares on one scale", () => {
  assert.deepEqual(quick5SaidGot(7, 3, 5), { said: 7, got: 3, of: 5, verdict: "asExpected" });
  assert.deepEqual(quick5SaidGot(9, 2, 5), { said: 9, got: 2, of: 5, verdict: "tougher" });
  assert.deepEqual(quick5SaidGot(2, 4, 5), { said: 2, got: 4, of: 5, verdict: "better" });
  assert.equal(quick5SaidGot(null, 3, 5), null);
  assert.equal(quick5SaidGot(5, 0, 0), null);
});

const q = (difficulty: string | undefined, correctIndex = 0) => ({ question: "q", options: ["a", "b", "c", "d"], correctIndex, explanation: "", ...(difficulty ? { difficulty } : {}) });

test("exam-level results count medium and hard answers, never the warm-up", () => {
  const activities = [
    {
      id: "a1",
      type: "mcq",
      content: { questions: [q("easy"), q("medium"), q("medium"), q("hard"), q("hard")] },
      draft: { answersByQ: [1, 0, 0, 0, 2] },
    },
  ];
  assert.deepEqual(difficultyResults(activities), { examLevel: { right: 3, total: 4 }, hard: { right: 1, total: 2 }, easyShown: true });
  // Unanswered questions are left out; the draft from local storage wins over the server's.
  assert.deepEqual(
    difficultyResults(activities, () => ({ answersByQ: [0, 0, null, 1] })),
    { examLevel: { right: 1, total: 2 }, hard: { right: 0, total: 1 }, easyShown: true },
  );
});

test("the end screen's line: 'harder questions' after an easy first one, the hard ones when there was none", () => {
  const struggling = [{ id: "a", type: "mcq", content: { questions: [q("easy"), q("medium"), q("medium"), q("hard"), q("hard")] }, draft: { answersByQ: [0, 0, 1, 0, 1] } }];
  assert.deepEqual(quick5LevelLine(difficultyResults(struggling)), { kind: "harder", right: 2, total: 4 });
  // The standard mix: medium, medium, hard, hard, hard. "4 of 5 harder questions" would only repeat the score.
  const standard = [{ id: "a", type: "mcq", content: { questions: [q("medium"), q("medium"), q("hard"), q("hard"), q("hard")] }, draft: { answersByQ: [0, 0, 0, 1, 1] } }];
  assert.equal(difficultyResults(standard)?.easyShown, false);
  assert.deepEqual(quick5LevelLine(difficultyResults(standard)), { kind: "hard", right: 1, total: 3 });
  // Nothing answered yet, or untagged: no line.
  assert.equal(quick5LevelLine(difficultyResults([{ ...standard[0], draft: { answersByQ: [] } }])), null);
  assert.equal(quick5LevelLine(null), null);
});

test("untagged questions (older Quick 5s, full sessions) give no exam-level line", () => {
  assert.equal(difficultyResults([{ id: "a", type: "mcq", content: { questions: [q(undefined)] }, draft: { answersByQ: [0] } }]), null);
  assert.equal(difficultyResults([]), null);
});
