import { test } from "node:test";
import assert from "node:assert/strict";
import { quick5WaitLine, quick5WaitTopic } from "./quick5-wait";

const t = (key: string) =>
  ({ "quick5Wait.writing": "Writing your 5 questions on {topic}…", "quick5Wait.writingThis": "Writing your 5 questions…" })[key] ?? key;

test("the syllabus code is dropped from the topic in the sentence", () => {
  assert.equal(quick5WaitTopic("1.9 The binomial theorem"), "The binomial theorem");
  assert.equal(quick5WaitTopic("5.5 Sectional conflict"), "Sectional conflict");
  assert.equal(quick5WaitTopic("A2.1 Water"), "Water");
  assert.equal(quick5WaitTopic("C3 Moles"), "Moles");
  assert.equal(quick5WaitTopic("Photosynthesis"), "Photosynthesis");
  // Not codes: a leading word or count stays.
  assert.equal(quick5WaitTopic("A level biology"), "A level biology");
  assert.equal(quick5WaitTopic("3 ways to solve quadratics"), "3 ways to solve quadratics");
  // A title that is only a number keeps it.
  assert.equal(quick5WaitTopic("1984"), "1984");
  assert.equal(quick5WaitTopic(""), "");
});

test("one calm line, with no slider and no confidence question", () => {
  assert.equal(quick5WaitLine(t, "1.9 The binomial theorem"), "Writing your 5 questions on The binomial theorem…");
  assert.equal(quick5WaitLine(t, "  "), "Writing your 5 questions…");
  assert.equal(quick5WaitLine(t, undefined), "Writing your 5 questions…");
});
