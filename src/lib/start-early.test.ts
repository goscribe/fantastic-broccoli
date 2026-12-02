import { test } from "node:test";
import assert from "node:assert/strict";
import { earlyInput, settleWithin, wantsEarlyStart } from "./start-early";
import { HANDOFF_TTL_MS, handOff, startHandoff } from "./start-handoff";

test("a start is pregenerated unless it is already study or a full session", () => {
  assert.equal(wantsEarlyStart({ quickStart: true }), true);
  // No explicit kind: the server decides (a learner's first session is a Quick 5).
  assert.equal(wantsEarlyStart({}), true);
  assert.equal(wantsEarlyStart({ quickStart: false }), false);
  assert.equal(wantsEarlyStart({ quickStart: true, mode: "study" }), false);
});

test("the pregenerate call carries the start's own input, never answers it does not have yet", () => {
  const out = earlyInput({ workspaceId: "w", title: "Biology", quickStart: true, startCheck: { confidence: 3 } });
  assert.deepEqual(out, { workspaceId: "w", title: "Biology", quickStart: true });
});

test("the create waits for the pregenerate call, but never long and never on a failure", async () => {
  assert.equal(await settleWithin(Promise.resolve({ sessionId: "s1" }), 50).then((v) => v?.sessionId), "s1");
  assert.equal(await settleWithin(Promise.reject(new Error("old server")), 50), null);
  assert.equal(await settleWithin(null, 50), null);
  const slow = new Promise((resolve) => setTimeout(() => resolve("late"), 200));
  const at = Date.now();
  assert.equal(await settleWithin(slow, 20), null);
  assert.ok(Date.now() - at < 150);
});

test("the session page opens on the start's wait (a hand-off), only right after the start", () => {
  handOff("s1", { title: "Biology", quickStart: true }, 1_000);
  assert.equal(startHandoff("s1", 1_500)?.title, "Biology");
  assert.equal(startHandoff("other", 1_500), null);
  assert.equal(startHandoff("s1", 1_000 + HANDOFF_TTL_MS + 1), null);
});
