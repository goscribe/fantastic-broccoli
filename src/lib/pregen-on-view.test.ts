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
