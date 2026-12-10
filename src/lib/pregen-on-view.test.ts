import { test } from "node:test";
import assert from "node:assert/strict";
import { ASKED_TTL_MS, PregenMemory, subjectPregenKey, topicPregenKey } from "./pregen-on-view";

test("a Quick 5 is asked for once while it can still be claimed, then again", () => {
  const m = new PregenMemory();
  const key = topicPregenKey("ib-math-aa", "1-9");
  assert.equal(m.claim(key, 0), true);
  assert.equal(m.claim(key, 60_000), false);
  assert.equal(m.claim(key, ASKED_TTL_MS - 1), false);
  assert.equal(m.claim(key, ASKED_TTL_MS + 1), true);
});

test("different Quick 5s are separate; a failed ask can be retried", () => {
  const m = new PregenMemory();
  assert.equal(m.claim(topicPregenKey("c", "a"), 0), true);
  assert.equal(m.claim(topicPregenKey("c", "b"), 0), true);
  m.forget(topicPregenKey("c", "a"));
  assert.equal(m.claim(topicPregenKey("c", "a"), 1), true);
  assert.notEqual(subjectPregenKey("w", "Quick 5", "A"), subjectPregenKey("w", "Quick 5", "B"));
});

test("a Quick 5 the server took to write ahead is known as written (its start skips the wait) until it can no longer be claimed", () => {
  const m = new PregenMemory();
  assert.equal(m.wasWritten("subject:w:Bio:", 0), false);
  m.claim("subject:w:Bio:", 0);
  // Asked, not yet taken (or refused): still the wait.
  assert.equal(m.wasWritten("subject:w:Bio:", 10), false);
  m.markWritten("subject:w:Bio:", 10);
  assert.equal(m.wasWritten("subject:w:Bio:", 20), true);
  assert.equal(m.wasWritten("subject:w:Bio:", 10 + ASKED_TTL_MS), false);
  assert.equal(m.wasWritten(null, 20), false);
  m.forget("subject:w:Bio:");
  assert.equal(m.wasWritten("subject:w:Bio:", 20), false);
});
