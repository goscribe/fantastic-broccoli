import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FEEL_START,
  cleanActivity,
  itemFraction,
  leadingEdge,
  momentFor,
  moodFor,
  nextFeel,
  outcomeOfMarks,
  payOnFinish,
  runMarker,
  shownPoints,
  type FeelState,
  type Moment,
  type Outcome,
} from "./session-feel";

/** Plays answers in order; returns the moment each one got and the state at the end. */
function play(outcomes: Outcome[], from: FeelState = FEEL_START) {
  let state = from;
  const moments: (Moment | null)[] = [];
  for (const o of outcomes) {
    moments.push(momentFor(state, o));
    state = nextFeel(state, o);
  }
  return { state, moments };
}

test("in a row: counts right answers, shows from two", () => {
  const { state, moments } = play(["right", "right"]);
  assert.equal(state.run, 2);
  assert.deepEqual(moments, [null, { kind: "run", n: 2 }]);
  assert.equal(runMarker(1), null);
  assert.equal(runMarker(2), 2);
  assert.equal(runMarker(7), 7);
});

test("in a row: three and five are the bigger moments, four and six are plain", () => {
  const { moments } = play(["right", "right", "right", "right", "right", "right"]);
  assert.deepEqual(
    moments.map((m) => m && `${m.kind}:${m.n}`),
    [null, "run:2", "milestone:3", "run:4", "milestone:5", "run:6"],
  );
});

test("in a row: a wrong answer ends the run with no moment of its own", () => {
  const { state, moments } = play(["right", "right", "wrong"]);
  assert.equal(state.run, 0);
  assert.equal(runMarker(state.run), null);
  assert.equal(moments[2], null);
});

test("in a row: a part-right written answer ends the run but is not 'wrong'", () => {
  const { state, moments } = play(["right", "right", "partial", "right"]);
  assert.equal(state.run, 1);
  assert.deepEqual(moments.slice(2), [null, null]);
});

test("in a row: the run carries across activities (state is the session's, not the activity's)", () => {
  const first = play(["right", "right"]);
  const second = play(["right"], first.state);
  assert.deepEqual(second.moments, [{ kind: "milestone", n: 3 }]);
});

test("back on track: a right answer straight after a wrong one", () => {
  const { moments } = play(["wrong", "right"]);
  assert.deepEqual(moments, [null, { kind: "back", n: 0 }]);
});

test("back on track: only the first right answer after the wrong one", () => {
  const { moments } = play(["wrong", "right", "right"]);
  assert.deepEqual(moments, [null, { kind: "back", n: 0 }, { kind: "run", n: 2 }]);
});

test("back on track: not after two wrong in a row until one is right, and not at the very start", () => {
  assert.deepEqual(play(["wrong", "wrong"]).moments, [null, null]);
  assert.deepEqual(play(["wrong", "wrong", "right"]).moments[2], { kind: "back", n: 0 });
  assert.deepEqual(play(["right"]).moments, [null]);
});

test("clean activity: every question marked and right, at least two questions", () => {
  assert.equal(cleanActivity({ right: 5, marked: 5, total: 5 }), true);
  assert.equal(cleanActivity({ right: 4, marked: 5, total: 5 }), false);
  assert.equal(cleanActivity({ right: 4, marked: 4, total: 5 }), false);
  assert.equal(cleanActivity({ right: 1, marked: 1, total: 1 }), false);
});

test("clean activity: one moment, ahead of the run it also reached", () => {
  const before: FeelState = { run: 2, afterWrong: false };
  assert.deepEqual(momentFor(before, "right", { total: 3 }), { kind: "clean", n: 3 });
  // A wrong last answer is never a clean activity, whatever the caller passes.
  assert.equal(momentFor(before, "wrong", { total: 3 }), null);
});

test("the cat: pleased when right, encouraging otherwise", () => {
  assert.equal(moodFor("right"), "pleased");
  assert.equal(moodFor("wrong"), "encouraging");
  assert.equal(moodFor("partial"), "encouraging");
});

test("marks as an outcome", () => {
  assert.equal(outcomeOfMarks(4, 4), "right");
  assert.equal(outcomeOfMarks(2, 4), "partial");
  assert.equal(outcomeOfMarks(0, 4), "wrong");
  assert.equal(outcomeOfMarks(0, 0), "wrong");
});

test("the bar: how far into an activity", () => {
  assert.equal(itemFraction(0, 5), 0);
  assert.equal(itemFraction(2, 5), 0.4);
  assert.equal(itemFraction(9, 5), 1);
  assert.equal(itemFraction(1, 0), 0);
});

test("the bar: the leading edge is the open activity plus the way into it", () => {
  assert.equal(leadingEdge({ count: 4, activeIndex: 0, fraction: 0, activeDone: false }), 0);
  assert.equal(leadingEdge({ count: 4, activeIndex: 1, fraction: 0.5, activeDone: false }), 1.5);
  assert.equal(leadingEdge({ count: 4, activeIndex: 1, fraction: 0.2, activeDone: true }), 2);
  assert.equal(leadingEdge({ count: 4, activeIndex: 4, fraction: 0, activeDone: false }), 4);
  assert.equal(leadingEdge({ count: 0, activeIndex: 0, fraction: 0.5, activeDone: false }), 0);
});

const RATES = { activity: 10, session: 25 };
const FINISH = { local: false, hadBonus: false, hasBonus: false, last: false, bonus: "none" as const };

test("points: an activity pays its points; one that only exists on this device pays nothing", () => {
  assert.deepEqual(payOnFinish(FINISH, RATES), { points: 10, bonus: "none", held: 0 });
  assert.deepEqual(payOnFinish({ ...FINISH, local: true }, RATES), { points: 0, bonus: "none", held: 0 });
});

test("points: the last activity also flies the session's points, once", () => {
  const last = payOnFinish({ ...FINISH, hasBonus: true, last: true }, RATES);
  assert.deepEqual(last, { points: 35, bonus: "flown", held: 0 });
  // Anything finished afterwards is just an activity.
  assert.equal(payOnFinish({ ...FINISH, hadBonus: true, hasBonus: true, last: true, bonus: last.bonus }, RATES).points, 10);
});

test("points: a session finished on an earlier visit does not pay its points again", () => {
  assert.equal(payOnFinish({ ...FINISH, hadBonus: true, hasBonus: true, last: true }, RATES).points, 10);
});

test("points: a finish sent twice (a quick second tap) pays once", () => {
  const first = payOnFinish({ ...FINISH, hasBonus: true, last: false }, RATES);
  assert.deepEqual(first, { points: 10, bonus: "held", held: 25 });
  assert.deepEqual(payOnFinish({ ...FINISH, again: true, hadBonus: true, hasBonus: true, last: false, bonus: first.bonus }, RATES), { points: 0, bonus: "held", held: 25 });
  assert.deepEqual(payOnFinish({ ...FINISH, again: true }, RATES), { points: 0, bonus: "none", held: 0 });
});

test("points: a skipped activity means no session points", () => {
  assert.deepEqual(payOnFinish({ ...FINISH, hasBonus: false, last: true }, RATES), { points: 10, bonus: "none", held: 0 });
});

test("one completion moment: with an optional review to come, the session's points wait for the real end", () => {
  const required = payOnFinish({ ...FINISH, hasBonus: true, last: false }, RATES);
  assert.deepEqual(required, { points: 10, bonus: "held", held: 25 });
  const review = payOnFinish({ ...FINISH, hadBonus: true, hasBonus: true, last: true, bonus: required.bonus }, RATES);
  assert.deepEqual(review, { points: 35, bonus: "flown", held: 0 });
});

test("points: a run of right answers earns nothing by itself", () => {
  // Display only: the state has no points in it, and the counter only moves by what payOnFinish returns.
  const { state } = play(["right", "right", "right", "right", "right"]);
  assert.deepEqual(Object.keys(state).sort(), ["afterWrong", "run"]);
});

test("points counter: ticks when the flight lands, not when the server answers first", () => {
  // In the air, server already paid: still the old number.
  assert.equal(shownPoints({ server: 130, anchor: 120, landed: 0, flying: 10 }), 120);
  // Landed: the new number, whether or not the server has answered yet.
  assert.equal(shownPoints({ server: 130, anchor: 120, landed: 10, flying: 0 }), 130);
  assert.equal(shownPoints({ server: 120, anchor: 120, landed: 10, flying: 0 }), 130);
});

test("points counter: reduced motion (nothing flies) still adds up", () => {
  assert.equal(shownPoints({ server: 120, anchor: 120, landed: 35, flying: 0 }), 155);
});

test("points counter: session points held for the end are not shown early", () => {
  // The server has paid 10 + 25; only the 10 has landed and 25 are held.
  assert.equal(shownPoints({ server: 155, anchor: 120, landed: 10, flying: 0, held: 25 }), 130);
  assert.equal(shownPoints({ server: 165, anchor: 120, landed: 45, flying: 0, held: 0 }), 165);
});

test("points counter: follows the server when it knows more, and works before it has answered", () => {
  assert.equal(shownPoints({ server: 200, anchor: 120, landed: 10, flying: 0 }), 200);
  assert.equal(shownPoints({ server: undefined, anchor: 0, landed: 10, flying: 0 }), 10);
});
