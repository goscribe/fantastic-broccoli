import { test } from "node:test";
import assert from "node:assert/strict";
import { fileQuestionLabel, growAnswers, pendingOf, playableWhileWriting, totalQuestions, waitingForNext } from "./first-question";
import { normalizeActivityContent } from "./api/activity-content";
import type { McqContent } from "@/types";

const q = (s: string) => ({ question: s, options: ["a", "b", "c", "d"], correctIndex: 0, explanation: "" });
const streamed = { questions: [q("Why does a plant cell not burst?")], pendingQuestions: 4 };

test("first-question-ready: a generating Quick 5 with question one saved is played, not waited on", () => {
  const activity = { id: "a1", type: "mcq", content: streamed };
  assert.equal(playableWhileWriting({ generating: true, quickStart: true, activities: [activity] }), activity);
  // Nothing saved yet, a full session, or already written: the usual screens.
  assert.equal(playableWhileWriting({ generating: true, quickStart: true, activities: [] }), null);
  assert.equal(playableWhileWriting({ generating: true, quickStart: false, activities: [activity] }), null);
  assert.equal(playableWhileWriting({ generating: false, quickStart: true, activities: [activity] }), null);
  assert.equal(playableWhileWriting({ generating: true, quickStart: true, activities: [{ id: "r", type: "reading", content: {} }] }), null);
  assert.equal(playableWhileWriting({ generating: true, quickStart: true, activities: [{ id: "a", type: "mcq", content: { questions: [] } }] }), null);
  assert.equal(playableWhileWriting(undefined), null);
});

test("the quiz counts the questions still being written: Question 1 of 5", () => {
  assert.equal(totalQuestions(streamed), 5);
  assert.equal(totalQuestions({ questions: [q("a"), q("b"), q("c"), q("d"), q("e")] }), 5);
  assert.equal(pendingOf({ pendingQuestions: -2 }), 0);
});

test("after answering the last question there is, the card waits for the next instead of finishing", () => {
  assert.equal(waitingForNext({ index: 0, available: 1, pending: 4, revealed: true }), true);
  assert.equal(waitingForNext({ index: 0, available: 1, pending: 4, revealed: false }), false, "still answering it");
  assert.equal(waitingForNext({ index: 0, available: 5, pending: 0, revealed: true }), false, "the rest have landed");
  assert.equal(waitingForNext({ index: 4, available: 5, pending: 0, revealed: true }), false, "complete: Finish quiz");
});

test("answers given so far survive the questions being appended", () => {
  assert.deepEqual(growAnswers([2], 5), [2, null, null, null, null]);
  const same = [1, 2];
  assert.equal(growAnswers(same, 2), same);
});

test("the API's MCQ content keeps pendingQuestions, the file source and question numbers", () => {
  const out = normalizeActivityContent("mcq", {
    questions: [{ ...q("x"), sourceNumber: 12 }],
    pendingQuestions: 4,
    source: "question_bank",
  }) as McqContent;
  assert.equal(out.pendingQuestions, 4);
  assert.equal(out.source, "question_bank");
  assert.equal(out.questions[0].sourceNumber, 12);
  const done = normalizeActivityContent("mcq", { questions: [q("x")] }) as McqContent;
  assert.equal("pendingQuestions" in done, false);
});

test("a question from the student's own file says so", () => {
  const t = (k: string) => ({ "firstQuestion.fromYourFile": "From your file", "firstQuestion.fromYourFileNumber": "Question {n} from your file" })[k] ?? k;
  assert.equal(fileQuestionLabel(t, { source: "question_bank" }, 12), "Question 12 from your file");
  assert.equal(fileQuestionLabel(t, { source: "question_bank" }, undefined), "From your file");
  assert.equal(fileQuestionLabel(t, {}, 3), null);
});
