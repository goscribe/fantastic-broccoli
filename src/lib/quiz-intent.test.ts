import { test } from "node:test";
import assert from "node:assert/strict";
import {
  firstRunMode,
  isQuizKeyword,
  isQuizLandingPage,
  isQuizPathSession,
  parseQuizIntent,
  parseQuizSession,
  QUIZ_INTENT_TTL_MS,
  QUIZ_SIGNUP_HREF,
  quizIntentFromQuery,
  wantsQuizPath,
} from "./quiz-intent";

const NOW = 1_800_000_000_000;

test("quizIntentFromQuery: only ?intent=quiz (any case) is an intent", () => {
  assert.deepEqual(quizIntentFromQuery("?intent=quiz", NOW), { at: NOW });
  assert.deepEqual(quizIntentFromQuery("?utm_source=google&intent=QUIZ", NOW), { at: NOW });
  assert.equal(quizIntentFromQuery("?intent=course", NOW), null);
  assert.equal(quizIntentFromQuery("", NOW), null);
  assert.equal(quizIntentFromQuery("?from=notes&course=ib-biology", NOW), null);
});

test("the landing page's signup link carries the intent", () => {
  assert.deepEqual(quizIntentFromQuery(QUIZ_SIGNUP_HREF.split("?")[1], NOW), { at: NOW });
});

test("parseQuizIntent / parseQuizSession: junk is ignored", () => {
  assert.deepEqual(parseQuizIntent(JSON.stringify({ at: NOW })), { at: NOW });
  assert.equal(parseQuizIntent("not json"), null);
  assert.equal(parseQuizIntent(JSON.stringify({ at: "soon" })), null);
  assert.equal(parseQuizIntent(null), null);
  assert.deepEqual(parseQuizSession(JSON.stringify({ workspaceId: "w1", sessionId: "s_1", at: NOW })), { workspaceId: "w1", sessionId: "s_1", at: NOW });
  assert.equal(parseQuizSession(JSON.stringify({ workspaceId: "w1" })), null);
  assert.equal(parseQuizSession(JSON.stringify({ workspaceId: "../x", sessionId: "s1" })), null);
  assert.equal(parseQuizSession("{"), null);
});

test("isQuizLandingPage: the quiz page with any query, nothing else", () => {
  assert.equal(isQuizLandingPage("/quiz-generator?utm_source=google&utm_medium=cpc&utm_term=ai+quiz+generator"), true);
  assert.equal(isQuizLandingPage("/quiz-generator/"), true);
  assert.equal(isQuizLandingPage("/Quiz-Generator"), true);
  assert.equal(isQuizLandingPage("/?utm_source=google&utm_medium=cpc"), false);
  assert.equal(isQuizLandingPage("/landing"), false);
  assert.equal(isQuizLandingPage("/quiz-generator-pro"), false);
  assert.equal(isQuizLandingPage(undefined), false);
});

test("isQuizKeyword: asks for a quiz made from their material", () => {
  for (const k of [
    "ai quiz generator",
    "AI Quiz Generator",
    "quiz generator",
    "quiz maker from notes",
    "pdf to quiz",
    "turn notes into quiz",
    "make a quiz from my notes",
    "quiz from notes",
    "quiz_generator",
    "free ai quiz maker",
    "generate quiz questions",
  ]) {
    assert.equal(isQuizKeyword(k), true, k);
  }
});

test("isQuizKeyword: a subject quiz or no quiz at all is not the quiz path", () => {
  for (const k of ["ib biology quiz", "gcse chemistry quiz questions", "ap bio notes", "ai study tool", "flashcard maker", "", undefined, "quizlet alternative"]) {
    assert.equal(isQuizKeyword(k), false, String(k));
  }
});

test("wantsQuizPath: a fresh stored intent", () => {
  assert.equal(wantsQuizPath({ stored: { at: NOW - 1000 } }, NOW), true);
  assert.equal(wantsQuizPath({ stored: { at: NOW - QUIZ_INTENT_TTL_MS - 1 } }, NOW), false);
  // A clock that went backwards (or a hand-edited value) is not trusted.
  assert.equal(wantsQuizPath({ stored: { at: NOW + 60_000 } }, NOW), false);
});

test("wantsQuizPath: the attribution's landing page or keyword (Google sign-in from the homepage, another tab)", () => {
  assert.equal(wantsQuizPath({ attribution: { landingPage: "/quiz-generator?gclid=x" } }, NOW), true);
  assert.equal(wantsQuizPath({ attribution: { landingPage: "/?utm_source=google", utmTerm: "ai quiz generator" } }, NOW), true);
  assert.equal(wantsQuizPath({ attribution: { landingPage: "/", utmCampaign: "quiz_generator_search" } }, NOW), true);
  assert.equal(wantsQuizPath({ attribution: { landingPage: "/", utmTerm: "ib biology notes" } }, NOW), false);
  assert.equal(wantsQuizPath({ attribution: { landingPage: "/notes/ib-biology" } }, NOW), false);
  assert.equal(wantsQuizPath({}, NOW), false);
  assert.equal(wantsQuizPath({ stored: null, attribution: null }, NOW), false);
});

test("wantsQuizPath: spent once the first quiz was started", () => {
  const started = { workspaceId: "w1", sessionId: "s1", at: NOW - 5000 };
  assert.equal(wantsQuizPath({ stored: { at: NOW }, started }, NOW), false);
  assert.equal(wantsQuizPath({ attribution: { landingPage: "/quiz-generator" }, started }, NOW), false);
});

test("firstRunMode: only a first run with the intent opens on the upload; everyone else is unchanged", () => {
  assert.equal(firstRunMode({ firstRun: true, quiz: true, requested: "start" }), "upload");
  assert.equal(firstRunMode({ firstRun: true, quiz: false, requested: "start" }), "start");
  // "Add a subject" later is never the quiz path.
  assert.equal(firstRunMode({ firstRun: false, quiz: true, requested: "start" }), "start");
  // An explicit view (paste after an upload elsewhere didn't finish) is kept.
  assert.equal(firstRunMode({ firstRun: true, quiz: true, requested: "paste" }), "paste");
});

test("isQuizPathSession: only the first quiz's own end screen", () => {
  const started = { workspaceId: "w1", sessionId: "s1", at: NOW };
  assert.equal(isQuizPathSession(started, "s1"), true);
  assert.equal(isQuizPathSession(started, "s2"), false);
  assert.equal(isQuizPathSession(null, "s1"), false);
});
