import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultStart, emptyWeekKind, hasPlanSwitch, newStudyBlock, nextDays, prepOffers, scribePlans, studyDays } from "./week-plan";

test("scribePlans: only a switch that is off stops Scribe placing study times; an older server still places them", () => {
  assert.equal(scribePlans({ autoPlan: false }), false);
  assert.equal(scribePlans({ autoPlan: true }), true);
  assert.equal(scribePlans({}), true);
  assert.equal(scribePlans(null), true);
});

test("hasPlanSwitch: shown only when the server sends it", () => {
  assert.equal(hasPlanSwitch({ autoPlan: false }), true);
  assert.equal(hasPlanSwitch({ autoPlan: true }), true);
  assert.equal(hasPlanSwitch({}), false);
  assert.equal(hasPlanSwitch(undefined), false);
});

test("emptyWeekKind: the student's own week, Scribe's with nothing to plan, or an older server", () => {
  assert.equal(emptyWeekKind({ autoPlan: false }), "own");
  assert.equal(emptyWeekKind({ autoPlan: true }), "auto");
  assert.equal(emptyWeekKind({}), "legacy");
});

test("prepOffers: the offers on a planner note, and which are added", () => {
  const block = { weekStart: "2026-12-14", date: "2026-12-16", start: 1020, end: 1050, title: "Prep: Biology test" };
  const meta = {
    added: 0,
    source: "calendar",
    offer: [
      { event: "Biology test", date: "2026-12-18", blocks: [block, { ...block, date: "2026-12-17" }] },
      { event: "History essay", date: "2026-12-20", blocks: [block], addedAt: "2026-12-15T10:00:00.000Z" },
      { event: "No time found", date: "2026-12-21", blocks: [] },
      null,
    ],
  };
  assert.deepEqual(prepOffers(meta), [
    { index: 0, event: "Biology test", date: "2026-12-18", sessions: 2, added: false },
    { index: 1, event: "History essay", date: "2026-12-20", sessions: 1, added: true },
  ]);
});

test("prepOffers: notes with no offer (an older server's 'added' note, the chat's action list) offer nothing", () => {
  assert.deepEqual(prepOffers({ added: 2, source: "calendar" }), []);
  assert.deepEqual(prepOffers([{ name: "add_block", label: "Added Tue 16:00" }]), []);
  assert.deepEqual(prepOffers(null), []);
  assert.deepEqual(prepOffers({ offer: "nope" }), []);
});

test("studyDays: from today to the end of the week shown", () => {
  const week = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"];
  assert.deepEqual(studyDays(week, "2026-12-17"), week.slice(3));
  assert.deepEqual(studyDays(week, "2026-12-21"), []);
  assert.deepEqual(studyDays(week, "2026-12-01"), week);
});

test("defaultStart: the study window's start, else 17:00", () => {
  assert.equal(defaultStart("15:30"), "15:30");
  assert.equal(defaultStart(undefined), "17:00");
  assert.equal(defaultStart("7pm"), "17:00");
});

test("newStudyBlock: minutes from midnight, filed under the day's Monday, inside the day", () => {
  assert.deepEqual(newStudyBlock({ date: "2026-12-17", start: "16:30", minutes: 45 }), { weekStart: "2026-12-14", date: "2026-12-17", start: 990, end: 1035 });
  // Sunday belongs to the week that started the Monday before.
  assert.equal(newStudyBlock({ date: "2026-12-20", start: "09:00", minutes: 30 })?.weekStart, "2026-12-14");
  assert.equal(newStudyBlock({ date: "2026-12-17", start: "23:30", minutes: 60 }), null);
  assert.equal(newStudyBlock({ date: "2026-12-17", start: "25:00", minutes: 30 }), null);
  assert.equal(newStudyBlock({ date: "2026-12-17", start: "10:00", minutes: 0 }), null);
  assert.equal(newStudyBlock({ date: "", start: "10:00", minutes: 30 }), null);
});

test("nextDays: seven days from today, across the end of the week and the month", () => {
  assert.deepEqual(nextDays("2026-12-27"), ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.deepEqual(nextDays("2026-03-29", 2), ["2026-03-29", "2026-03-30"]);
  assert.deepEqual(nextDays("nope"), []);
});
