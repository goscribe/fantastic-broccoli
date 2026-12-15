import { test } from "node:test";
import assert from "node:assert/strict";

import type { MarkedPoint, PartMarking } from "@/types";
import {
  MAX_RECOVERY_ATTEMPTS,
  attemptsLeft,
  canRecover,
  closeRecovery,
  firstTryScore,
  mergeRecovery,
  missedMarks,
  recoveredMarks,
  recoveryGoals,
  recoveryOpen,
  withRecovery,
} from "./mark-recovery";

const point = (achievedPoints: number, extra: Partial<MarkedPoint> = {}, worth = 1): MarkedPoint => ({ point: worth, requirements: "The requirement (gives the answer away)", achievedPoints, feedback: "", ...extra });
const marking = (points: MarkedPoint[], extra: Partial<PartMarking> = {}): PartMarking => {
  const achievedPoints = points.reduce((n, p) => n + p.achievedPoints, 0);
  const totalPoints = points.reduce((n, p) => n + p.point, 0);
  return { points, achievedPoints, totalPoints, correct: achievedPoints >= totalPoints, ...extra };
};
const TYPED = { typed: true, answerSeen: false };

const FIVE_OF_SIX = marking([
  point(1, { evidence: "E = mc²" }),
  point(1, { evidence: "0.002 kg" }),
  point(1),
  point(1),
  point(1),
  point(0, { missing: "Give the unit of your final answer." }),
]);

test("offered when every missed point says what it needs", () => {
  assert.equal(canRecover(FIVE_OF_SIX, TYPED), true);
  assert.equal(missedMarks(FIVE_OF_SIX), 1);
  assert.deepEqual(recoveryGoals(FIVE_OF_SIX), ["Give the unit of your final answer."]);
  const offered = withRecovery(FIVE_OF_SIX, TYPED);
  assert.deepEqual(offered.recovery, { attempts: 0, first: 5, open: true });
  assert.equal(recoveryOpen(offered), true);
  assert.equal(attemptsLeft(offered), MAX_RECOVERY_ATTEMPTS);
});

test("optional fields: an older server (no `missing` lines) never offers it, and the marking is left as it came", () => {
  const old = marking([point(1), point(0, { feedback: "No unit." })]);
  assert.equal(canRecover(old, TYPED), false);
  assert.equal(withRecovery(old, TYPED), old, "the same object: nothing added");
  assert.equal(recoveryOpen(old), false);
  assert.equal(recoveryOpen(null), false);
  assert.deepEqual(recoveryGoals(old), []);
  // One missed point without a line is enough to hold it back: its goal could not be shown.
  const mixed = marking([point(0, { missing: "Name the force." }), point(0, { missing: null }), point(0, { missing: "  " })]);
  assert.equal(canRecover(mixed, TYPED), false);
  assert.equal(firstTryScore(old), 1);
  assert.equal(recoveredMarks(old), 0);
});

test("not offered once the answer has been shown, for a drawing, at full marks, or for non-written marking", () => {
  assert.equal(canRecover(FIVE_OF_SIX, { typed: true, answerSeen: true }), false);
  assert.equal(canRecover(FIVE_OF_SIX, { typed: false, answerSeen: false }), false);
  assert.equal(canRecover(marking([point(1), point(1)]), TYPED), false, "nothing to recover");
  assert.equal(canRecover(marking([], { totalPoints: 1 }), TYPED), false, "no mark points");
  assert.equal(canRecover({ ...FIVE_OF_SIX, code: { gradedBy: "tests" } }, TYPED), false);
  assert.equal(canRecover({ ...FIVE_OF_SIX, cells: [] }, TYPED), false);
});

test("opening the answer ends the offer; nothing else changes", () => {
  const offered = withRecovery(FIVE_OF_SIX, TYPED);
  const closed = closeRecovery(offered);
  assert.deepEqual(closed.recovery, { attempts: 0, first: 5, open: false });
  assert.equal(recoveryOpen(closed), false);
  assert.deepEqual(closed.points, offered.points);
  assert.equal(closeRecovery(closed), closed);
  assert.equal(closeRecovery(FIVE_OF_SIX), FIVE_OF_SIX, "never offered: untouched");
});

test("a recovered mark is flagged recovered, and the first try's score is kept", () => {
  const offered = withRecovery(FIVE_OF_SIX, TYPED);
  const again = marking([...FIVE_OF_SIX.points.slice(0, 5), point(1, { evidence: "J", awarded: true, missing: null })]);
  const merged = mergeRecovery(offered, again);
  assert.equal(merged.achievedPoints, 6);
  assert.equal(merged.correct, true);
  assert.deepEqual(merged.recovery, { attempts: 1, first: 5, open: false });
  assert.equal(merged.points[5].recovered, 1);
  assert.equal(merged.points[5].evidence, "J");
  assert.equal(merged.points[5].requirements, FIVE_OF_SIX.points[5].requirements);
  assert.equal(merged.points.slice(0, 5).some((p) => "recovered" in p), false, "first-try marks are not flagged");
  assert.equal(firstTryScore(merged), 5);
  assert.equal(recoveredMarks(merged), 1);
});

test("a re-mark never takes away a mark already earned", () => {
  const offered = withRecovery(FIVE_OF_SIX, TYPED);
  // The edit fixed nothing and the marker now disagrees about two earlier points.
  const worse = marking([point(0, { missing: "x" }), point(0.5, { missing: "y" }), point(1), point(1), point(1), point(0, { missing: "Still no unit." })]);
  const merged = mergeRecovery(offered, worse);
  assert.equal(merged.achievedPoints, 5);
  assert.deepEqual(merged.points.map((p) => p.achievedPoints), [1, 1, 1, 1, 1, 0]);
  assert.equal(merged.points[0].evidence, "E = mc²", "the earlier point stands as it was");
  assert.equal(merged.points[5].missing, "Still no unit.", "a missed point takes the newer line");
  assert.deepEqual(merged.recovery, { attempts: 1, first: 5, open: true });
  assert.equal(recoveredMarks(merged), 0);
});

test("two attempts, then the offer is over", () => {
  let m = withRecovery(marking([point(1), point(0, { missing: "a" }), point(0, { missing: "b" })]), TYPED);
  assert.equal(attemptsLeft(m), 2);
  m = mergeRecovery(m, marking([point(1), point(1), point(0, { missing: "b" })]));
  assert.deepEqual(m.recovery, { attempts: 1, first: 1, open: true });
  assert.equal(attemptsLeft(m), 1);
  assert.equal(canRecover(m, TYPED), true);
  m = mergeRecovery(m, marking([point(1), point(1), point(0, { missing: "b" })]));
  assert.deepEqual(m.recovery, { attempts: MAX_RECOVERY_ATTEMPTS, first: 1, open: false });
  assert.equal(attemptsLeft(m), 0);
  assert.equal(canRecover(m, TYPED), false);
  assert.equal(m.achievedPoints, 2);
  assert.equal(firstTryScore(m), 1);
  assert.equal(recoveredMarks(m), 1);
});

test("part marks: half a mark won back is counted as half", () => {
  const before = withRecovery(marking([point(1, {}, 2), point(0.5, { missing: "Say why." })]), TYPED);
  assert.equal(missedMarks(before), 1.5);
  const merged = mergeRecovery(before, marking([point(1.5, { missing: "Nearly." }, 2), point(1)]));
  assert.deepEqual(merged.points.map((p) => [p.achievedPoints, p.recovered]), [[1.5, 0.5], [1, 0.5]]);
  assert.equal(merged.achievedPoints, 2.5);
  assert.equal(recoveredMarks(merged), 1);
  assert.equal(merged.recovery?.open, true);
});

test("a re-mark that cannot be compared point by point leaves the marking as it was, with the attempt used", () => {
  const before = withRecovery(FIVE_OF_SIX, TYPED);
  const merged = mergeRecovery(before, marking([point(1), point(1)]));
  assert.deepEqual(merged.points, before.points);
  assert.equal(merged.achievedPoints, 5);
  assert.equal(merged.recovery?.attempts, 1);
});

test("a re-mark from a server that stopped sending `missing` ends the offer rather than show a goal-less retry", () => {
  const before = withRecovery(FIVE_OF_SIX, TYPED);
  const merged = mergeRecovery(before, marking([...FIVE_OF_SIX.points.slice(0, 5), point(0, { missing: null })]));
  assert.equal(merged.recovery?.open, false);
});
