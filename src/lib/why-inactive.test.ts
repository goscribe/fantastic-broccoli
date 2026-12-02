import { test } from "node:test";
import assert from "node:assert/strict";
import { WHY_INACTIVE_ANSWERS, WHY_INACTIVE_LABELS, WHY_INACTIVE_PROMPTS, cleanComment, parseWhyLink, pickCourseHref } from "./why-inactive";
import { isPublicPath } from "./public-paths";

test("the email's link gives the page its token and answer", () => {
  assert.deepEqual(parseWhyLink("?t=dXNlcjEuMTc5OQ.sig_nature-x&a=too_slow&utm_source=lifecycle"), {
    ok: true,
    token: "dXNlcjEuMTc5OQ.sig_nature-x",
    answer: "too_slow",
  });
  for (const a of WHY_INACTIVE_ANSWERS) assert.equal(parseWhyLink(`?t=abcdefghijkl&a=${a}`).ok, true);
});

test("a cut or edited link records nothing", () => {
  assert.deepEqual(parseWhyLink(""), { ok: false, reason: "missing" });
  assert.deepEqual(parseWhyLink("?a=too_slow"), { ok: false, reason: "missing" });
  assert.deepEqual(parseWhyLink("?t=abcdefghijkl"), { ok: false, reason: "missing" });
  assert.deepEqual(parseWhyLink("?t=abcdefghijkl&a=hated_it"), { ok: false, reason: "missing" });
  assert.deepEqual(parseWhyLink("?t=short&a=other"), { ok: false, reason: "missing" });
});

test("the answers match the email's, word for word", () => {
  assert.deepEqual(
    WHY_INACTIVE_ANSWERS.map((a) => WHY_INACTIVE_LABELS[a]),
    ["It wasn't for my course", "Too slow / too many steps", "I wasn't sure what to do", "I'll use it closer to exams", "Something else"],
  );
  for (const a of WHY_INACTIVE_ANSWERS) assert.ok(WHY_INACTIVE_PROMPTS[a].split(" ").length <= 8, a);
});

test("the page works signed out, and leads back to picking a course", () => {
  assert.equal(isPublicPath("/feedback/why"), true);
  assert.equal(isPublicPath("/feedback"), true);
  assert.equal(pickCourseHref(true), "/");
  assert.equal(pickCourseHref(false), "/login?redirect=%2F");
});

test("the optional comment", () => {
  assert.equal(cleanComment("   "), null);
  assert.equal(cleanComment("  IB Spanish B  "), "IB Spanish B");
  assert.equal(cleanComment("x".repeat(3000))?.length, 2000);
});
