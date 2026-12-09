import { test } from "node:test";
import assert from "node:assert/strict";
import {
  autoAdvances,
  carryOn,
  countdownLeft,
  FOLLOW_ON_COUNTDOWN_S,
  FOLLOW_ON_MINUTES,
  followOnCreateInput,
  holdsHabitAsk,
  wantsFollowOnPregen,
} from "./follow-on";

test("wantsFollowOnPregen: a Quick 5 being answered, with no open full session to carry on with", () => {
  const base = { quickStart: true, studyOnly: false, planReady: true, hasOpenFullSession: false };
  assert.equal(wantsFollowOnPregen(base), true);
  assert.equal(wantsFollowOnPregen({ ...base, quickStart: false }), false, "a full session has no follow-on");
  assert.equal(wantsFollowOnPregen({ ...base, studyOnly: true }), false, "\"Just study\" is never a Quick 5");
  assert.equal(wantsFollowOnPregen({ ...base, planReady: false }), false, "not while the Quick 5 itself is written");
  assert.equal(wantsFollowOnPregen({ ...base, hasOpenFullSession: true }), false, "the end screen opens that one");
  assert.equal(wantsFollowOnPregen({ ...base, hasOpenFullSession: undefined }), false, "not before the subject's sessions are known");
});

test("carryOn: an open full session first, then the follow-on, else a start as before", () => {
  const ready = { sessionId: "s2", reused: true, ready: true };
  assert.deepEqual(carryOn({ sessionsLoaded: false, fullSession: undefined, followOn: ready }), { kind: "pending", ready: false });
  assert.deepEqual(carryOn({ sessionsLoaded: true, fullSession: { generating: false }, followOn: ready }), { kind: "open-full", ready: true });
  assert.deepEqual(carryOn({ sessionsLoaded: true, fullSession: { generating: true }, followOn: undefined }), { kind: "open-full", ready: false });
  assert.deepEqual(carryOn({ sessionsLoaded: true, fullSession: undefined, followOn: undefined }), { kind: "pending", ready: false });
  assert.deepEqual(carryOn({ sessionsLoaded: true, fullSession: undefined, followOn: ready }), { kind: "follow-on", ready: true });
  assert.deepEqual(carryOn({ sessionsLoaded: true, fullSession: undefined, followOn: { ...ready, ready: false } }), { kind: "follow-on", ready: false });
  // Nothing pregenerated (the free limit, an older server): the button starts one as before.
  assert.deepEqual(carryOn({ sessionsLoaded: true, fullSession: undefined, followOn: null }), { kind: "start", ready: false });
});

test("autoAdvances: only into something that opens at once, and never after the student stayed", () => {
  const idle = { cancelled: false, busy: false };
  assert.equal(autoAdvances({ kind: "follow-on", ready: true }, idle), true);
  assert.equal(autoAdvances({ kind: "open-full", ready: true }, idle), true);
  assert.equal(autoAdvances({ kind: "follow-on", ready: false }, idle), false, "still being written: the button, no countdown into a wait");
  assert.equal(autoAdvances({ kind: "start", ready: false }, idle), false, "might meet the wall: never automatic");
  assert.equal(autoAdvances({ kind: "pending", ready: false }, idle), false);
  assert.equal(autoAdvances({ kind: "follow-on", ready: true }, { cancelled: true, busy: false }), false);
  assert.equal(autoAdvances({ kind: "follow-on", ready: true }, { cancelled: false, busy: true }), false);
});

test("holdsHabitAsk: a Quick 5 that carries on asks on the next end screen; one that cannot asks here", () => {
  const q5 = { quickStart: true, studyOnly: false };
  assert.equal(holdsHabitAsk({ kind: "follow-on", ready: false }, q5), true);
  assert.equal(holdsHabitAsk({ kind: "open-full", ready: true }, q5), true);
  assert.equal(holdsHabitAsk({ kind: "pending", ready: false }, q5), true, "not decided yet: wait rather than cover the button");
  assert.equal(holdsHabitAsk({ kind: "start", ready: false }, q5), false);
  // A full session's (the follow-on's own) end screen asks as always.
  assert.equal(holdsHabitAsk({ kind: "follow-on", ready: true }, { quickStart: false, studyOnly: false }), false);
  assert.equal(holdsHabitAsk({ kind: "follow-on", ready: true }, { quickStart: true, studyOnly: true }), false);
});

test("followOnCreateInput: a full start that names its Quick 5; older servers start the same session as before", () => {
  const input = followOnCreateInput({ workspaceId: "w1", quick5Id: "q5", fallbackTitle: "Biology" });
  assert.deepEqual(input, {
    workspaceId: "w1",
    title: "Biology",
    depth: "moderate",
    durationMinutes: FOLLOW_ON_MINUTES,
    quickStart: false,
    followOn: { sessionId: "q5" },
  });
});

test("countdownLeft: whole seconds down to zero, never below", () => {
  assert.equal(countdownLeft(1000, 1000), FOLLOW_ON_COUNTDOWN_S);
  assert.equal(countdownLeft(1000, 1999), FOLLOW_ON_COUNTDOWN_S);
  assert.equal(countdownLeft(1000, 3000), FOLLOW_ON_COUNTDOWN_S - 2);
  assert.equal(countdownLeft(1000, 1000 + FOLLOW_ON_COUNTDOWN_S * 1000), 0);
  assert.equal(countdownLeft(1000, 99_000), 0);
});
