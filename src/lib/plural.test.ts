import { test } from "node:test";
import assert from "node:assert/strict";
import { countLabel } from "./plural";

const table: Record<string, string> = {
  "prof.buildSteps": "{count} steps",
  "prof.buildStepsOne": "1 step",
  "session.progressPlanned": "{count} activities planned",
  "session.progressPlannedOne": "1 activity planned",
  "only.many": "{count} things",
};
const t = (key: string) => table[key] ?? key;

test("one is singular, everything else plural (the wait screen's '1 activities planned' / '1 steps')", () => {
  assert.equal(countLabel(t, "session.progressPlanned", 1), "1 activity planned");
  assert.equal(countLabel(t, "session.progressPlanned", 4), "4 activities planned");
  assert.equal(countLabel(t, "prof.buildSteps", 1), "1 step");
  assert.equal(countLabel(t, "prof.buildSteps", 0), "0 steps");
  assert.equal(countLabel(t, "prof.buildSteps", 7), "7 steps");
});

test("a table without the singular falls back to the plural form, never the raw key", () => {
  assert.equal(countLabel(t, "only.many", 1), "1 things");
});
