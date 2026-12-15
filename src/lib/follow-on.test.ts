import { test } from "node:test";
import assert from "node:assert/strict";
import {
  carryOn,
  carryOnSessions,
  endChoiceProps,
  endChoices,
  RESUME_MAX_AGE_MS,
  sameTopic,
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

test("endChoices: fix first when there is something to fix, else continue; finish is always there", () => {
  // Got something wrong: fixing it is the main button, whatever else is on offer.
  assert.deepEqual(endChoices({ mistakes: 1, canContinue: true }), ["fix", "continue", "finish"]);
  assert.deepEqual(endChoices({ mistakes: 3, canContinue: false }), ["fix", "finish"]);
  // Nothing to fix: continuing is the main button.
  assert.deepEqual(endChoices({ mistakes: 0, canContinue: true }), ["continue", "finish"]);
  // Nothing to fix and nothing to go on to: finishing is the one button.
  assert.deepEqual(endChoices({ mistakes: 0, canContinue: false }), ["finish"]);
  for (const mistakes of [0, 1, 5]) for (const canContinue of [true, false]) {
    assert.equal(endChoices({ mistakes, canContinue }).at(-1), "finish", "always there, never before a way to study");
  }
});

test("endChoiceProps: which choice was tapped, on whose end screen, and whether it was the main button", () => {
  // "Started a full session after a Quick 5" keeps the kind it always had.
  assert.deepEqual(endChoiceProps("continue", { after: "quick5", main: "continue" }), { kind: "session", after: "quick5", primary: true });
  assert.deepEqual(endChoiceProps("continue", { after: "quick5", main: "fix" }), { kind: "session", after: "quick5", primary: false });
  assert.deepEqual(endChoiceProps("fix", { after: "quick5", main: "fix" }), { kind: "mistakes", after: "quick5", primary: true });
  assert.deepEqual(endChoiceProps("finish", { after: "quick5", main: "fix" }), { kind: "home", after: "quick5", primary: false });
  // After a full session "continue" is a session on its weakest topic, as before.
  assert.deepEqual(endChoiceProps("continue", { after: "session", main: "continue" }), { kind: "topic", after: "session", primary: true });
  assert.deepEqual(endChoiceProps("finish", { after: "session", main: "finish" }), { kind: "home", after: "session", primary: true });
  // "Just study": practice questions on what was read.
  assert.deepEqual(endChoiceProps("continue", { after: "study", main: "continue" }), { kind: "session", after: "study", primary: true });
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

// ---------- which unfinished session a Quick 5 may resume ----------

const NOW = Date.parse("2026-12-09T12:00:00Z");
const ago = (h: number) => new Date(NOW - h * 3600_000).toISOString();
const pending = [{ status: "completed" }, { status: "completed" }, { status: "pending" }, { status: "pending" }];
const sess = (over: Partial<import("./follow-on").CarrySession> & { id: string }) => ({
  title: "Session",
  quickStart: false,
  status: "active",
  generating: false,
  createdAt: ago(1),
  activities: pending,
  ...over,
});

test("carryOnSessions: the founder's case: a Quick 5 on 1.10 never resumes the old 4.1-4.5 session or a mistakes review", () => {
  const quick5 = sess({ id: "q5", title: "1.10 Counting principles", quickStart: true, status: "completed", courseTopic: "ib-math-aa:1-10", topics: "Counting principles", activities: [{ status: "completed" }] });
  const probability = sess({ id: "old", title: "14 topics · Statistics and probability", durationMinutes: 45, courseTopic: "ib-math-aa:4-1,4-2,4-3,4-4,4-5", createdAt: ago(14 * 24) });
  const generic = sess({ id: "gen", title: "IB Maths AA", durationMinutes: 15, createdAt: ago(16 * 24) });
  const mistakes = sess({ id: "mis", title: "Practice my mistakes", autoCreated: true, mistakesPractice: true, createdAt: ago(13 * 24), updatedAt: ago(1) });
  const all = [quick5, probability, generic, mistakes];
  const { resume, other } = carryOnSessions(all, "q5", NOW);
  assert.equal(resume, undefined, "nothing to resume: the follow-on on 1.10 is pregenerated and started");
  assert.equal(other?.id, "old", "the unrelated unfinished session is only a secondary link");
  assert.equal(wantsFollowOnPregen({ quickStart: true, studyOnly: false, planReady: true, hasOpenFullSession: !!resume }), true);
  assert.deepEqual(carryOn({ sessionsLoaded: true, fullSession: resume, followOn: { sessionId: "fo", reused: false, ready: false } }), { kind: "follow-on", ready: false });
  // A same-topic mistakes review is never resumed either.
  const review = sess({ id: "rev", courseTopic: "ib-math-aa:1-10", autoCreated: true });
  assert.equal(carryOnSessions([quick5, review], "q5", NOW).resume, undefined);
  assert.equal(carryOnSessions([quick5, { ...review, autoCreated: false, mistakesPractice: true }], "q5", NOW).resume, undefined);
});

test("carryOnSessions: a recent unfinished session on the same course topic is resumed", () => {
  const quick5 = sess({ id: "q5", quickStart: true, status: "completed", courseTopic: "ib-math-aa:1-10" });
  const same = sess({ id: "same", title: "1.9 and 1.10", courseTopic: "ib-math-aa:1-9,1-10", createdAt: ago(20) });
  assert.equal(carryOnSessions([quick5, same], "q5", NOW).resume?.id, "same");
  // Another course with the same topic id is not the same topic.
  assert.equal(carryOnSessions([quick5, { ...same, courseTopic: "ib-math-ai:1-10" }], "q5", NOW).resume, undefined);
});

test("carryOnSessions: the same topic but older than the window: a new follow-on", () => {
  const quick5 = sess({ id: "q5", quickStart: true, status: "completed", courseTopic: "ib-math-aa:1-10" });
  const old = sess({ id: "old", courseTopic: "ib-math-aa:1-10", createdAt: new Date(NOW - RESUME_MAX_AGE_MS - 60_000).toISOString() });
  const { resume, other } = carryOnSessions([quick5, old], "q5", NOW);
  assert.equal(resume, undefined);
  assert.equal(other?.id, "old");
});

test("carryOnSessions: a subject without a course matches on the topics (or the title)", () => {
  const quick5 = sess({ id: "q5", title: "Osmosis", topics: "Osmosis", quickStart: true, status: "completed" });
  const same = sess({ id: "same", title: "Water and cells", topics: "  osmosis " });
  const other = sess({ id: "other", title: "Enzymes", topics: "Enzymes", updatedAt: ago(0.5) });
  const r = carryOnSessions([quick5, same, other], "q5", NOW);
  assert.equal(r.resume?.id, "same");
  assert.equal(r.other?.id, "other");
  assert.equal(sameTopic({ title: "Biology" }, { title: "biology" }), true, "no topics: the titles");
  assert.equal(sameTopic({ title: "Biology", topics: "Osmosis" }, { title: "Biology", topics: "Enzymes" }), false);
  // A course Quick 5 never matches a session without catalog topics.
  assert.equal(sameTopic({ title: "1.10", courseTopic: "ib-math-aa:1-10" }, { title: "1.10" }), false);
});

test("carryOnSessions: finished, quick and \"Just study\" sessions are never resumed; a ready one beats one still written", () => {
  const quick5 = sess({ id: "q5", topics: "Osmosis", quickStart: true, status: "completed" });
  const done = sess({ id: "done", topics: "Osmosis", status: "completed", activities: [{ status: "completed" }] });
  const study = sess({ id: "study", topics: "Osmosis", mode: "study" });
  const otherQ5 = sess({ id: "q5b", topics: "Osmosis", quickStart: true });
  assert.equal(carryOnSessions([quick5, done, study, otherQ5], "q5", NOW).resume, undefined);
  const writing = sess({ id: "writing", topics: "Osmosis", generating: true, activities: [], updatedAt: ago(0.1) });
  const ready = sess({ id: "ready", topics: "Osmosis", updatedAt: ago(5) });
  assert.equal(carryOnSessions([quick5, writing, ready], "q5", NOW).resume?.id, "ready");
});
