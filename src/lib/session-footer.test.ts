import { test } from "node:test";
import assert from "node:assert/strict";
import { footerBackStep, footerNextStep, nextActivityId, nextUnanswered, sessionBonusEarned, sessionFinished, showSessionFooter, unfinishedSummary } from "./session-footer";

test("a one-activity session (Quick 5) has no bottom bar", () => {
  assert.equal(showSessionFooter(1), false);
  assert.equal(showSessionFooter(0), false);
  assert.equal(showSessionFooter(2), true);
});

test("Next moves to the next question first, then the next activity, then the summary", () => {
  assert.equal(footerNextStep({ canItemNext: true, activeIndex: 0, activityCount: 3 }), "item");
  assert.equal(footerNextStep({ canItemNext: false, activeIndex: 0, activityCount: 3 }), "activity");
  assert.equal(footerNextStep({ canItemNext: false, activeIndex: 2, activityCount: 3 }), "summary");
  // Already on the summary: nowhere to go.
  assert.equal(footerNextStep({ canItemNext: false, activeIndex: 3, activityCount: 3 }), "none");
});

test("Back moves to the previous question first, then the previous activity", () => {
  assert.equal(footerBackStep({ canItemBack: true, activeIndex: 0 }), "item");
  assert.equal(footerBackStep({ canItemBack: false, activeIndex: 1 }), "activity");
  assert.equal(footerBackStep({ canItemBack: false, activeIndex: 0 }), "none");
});

test("the end screen celebrates only finished work", () => {
  assert.equal(sessionFinished([]), false);
  assert.equal(sessionFinished([{ status: "completed" }, { status: "skipped" }]), true);
  assert.equal(sessionFinished([{ status: "completed" }, { status: "in_progress" }]), false);
  assert.equal(sessionFinished([{ status: "pending" }]), false);
});

test("an unfinished session says what is left and resumes where the student was", () => {
  const acts = [
    { id: "a", status: "completed", estimatedMinutes: 3 },
    { id: "b", status: "pending", estimatedMinutes: 4 },
    { id: "c", status: "in_progress", estimatedMinutes: 2.4 },
  ];
  assert.deepEqual(unfinishedSummary(acts), { left: 2, minutes: 6, resumeId: "c" });
  assert.deepEqual(unfinishedSummary([{ id: "x", status: "pending" }]), { left: 1, minutes: 1, resumeId: "x" });
  assert.deepEqual(unfinishedSummary([{ id: "x", status: "completed" }]), { left: 0, minutes: 0, resumeId: null });
});

test("a quiz goes back to questions passed over before it can finish", () => {
  assert.equal(nextUnanswered([1, null, 2, null, 0], 4), 1);
  assert.equal(nextUnanswered([1, null, 2, null, 0], 1), 3);
  assert.equal(nextUnanswered([1, 0, 2], 2), null);
  assert.equal(nextUnanswered([null], 0), 0);
});

test("the optional review at the end never holds a session open or costs the bonus", () => {
  const acts = [
    { id: "a", status: "completed" },
    { id: "b", status: "completed" },
    { id: "r", status: "pending", optional: true, estimatedMinutes: 2 },
  ];
  assert.equal(sessionFinished(acts), true);
  assert.equal(sessionBonusEarned(acts), true);
  assert.deepEqual(unfinishedSummary(acts), { left: 0, minutes: 0, resumeId: null });
  assert.equal(sessionBonusEarned([{ status: "completed" }, { status: "skipped", optional: true }]), true);
  assert.equal(sessionBonusEarned([{ status: "completed" }, { status: "skipped" }]), false, "skipping a required one still costs the bonus");
  assert.equal(sessionFinished([{ status: "pending", optional: true }]), false, "nothing required: not a finished session");
  assert.deepEqual(unfinishedSummary([{ id: "a", status: "pending" }, { id: "r", status: "pending", optional: true }]), { left: 1, minutes: 1, resumeId: "a" });
});

const plan = (statuses: string[], optionalLast = false) =>
  statuses.map((status, i) => ({ id: `a${i + 1}`, status, ...(optionalLast && i === statuses.length - 1 ? { optional: true } : {}) }));

test("Next opens the next activity that is not finished", () => {
  // In order, as on a first pass.
  assert.equal(nextActivityId(plan(["completed", "in_progress", "pending", "pending"]), "a2"), "a3");
  // Finished and skipped ones are passed over.
  assert.equal(nextActivityId(plan(["in_progress", "completed", "skipped", "pending"]), "a1"), "a4");
  // An activity that is not in the plan leads nowhere.
  assert.equal(nextActivityId(plan(["pending", "pending"]), "nope"), null);
});

test("finishing an activity passed over earlier ends the session, never reopens a finished one", () => {
  // The tester's session: activity 4 passed, 5 to 7 finished, then sent back to 4.
  const acts = plan(["completed", "completed", "completed", "in_progress", "completed", "completed", "completed"]);
  assert.equal(nextActivityId(acts, "a4"), null, "after the last outstanding activity comes the end screen, not activity 5");
  // The same when it had been skipped on purpose and is redone from the step bar.
  assert.equal(nextActivityId(plan(["completed", "completed", "completed", "skipped", "completed", "completed", "completed"]), "a4"), null);
});

test("after the last activity, Next goes back to one passed over earlier", () => {
  const acts = plan(["completed", "in_progress", "completed", "pending", "in_progress"]);
  assert.equal(nextActivityId(acts, "a5"), "a2", "the first one still to do");
  // Those after the current one come before any earlier one.
  assert.equal(nextActivityId(acts, "a2"), "a4");
  // One skipped on purpose is not gone back to.
  assert.equal(nextActivityId(plan(["skipped", "completed", "in_progress"]), "a3"), null);
});

test("the optional review keeps its place at the end but is never gone back to", () => {
  // It follows the last required activity, as before.
  assert.equal(nextActivityId(plan(["completed", "in_progress", "pending"], true), "a2"), "a3");
  // Done with it (or skipped it): back to what was passed over, then the end.
  assert.equal(nextActivityId(plan(["in_progress", "completed", "in_progress"], true), "a3"), "a1");
  assert.equal(nextActivityId(plan(["completed", "completed", "completed"], true), "a2"), null);
  // Opened and left unfinished: still ahead in the plan, so it comes next.
  assert.equal(nextActivityId(plan(["in_progress", "completed", "in_progress"], true), "a1"), "a3");
});
