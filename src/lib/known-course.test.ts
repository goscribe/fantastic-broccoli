import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTO_SESSION_KEY, AUTO_START_KEY, courseFromLandingPage, coursesFromKeyword, knownCourse, KNOWN_COURSE_TTL_MS, parseSignupCourse, SIGNUP_COURSE_KEY, signupCourseFromQuery } from "./known-course";
import { ownerOnSession, ownerOnSignOut, parseBrowserOwner, PENDING_STATE_KEYS } from "./browser-owner";
import { PENDING_QUICK5_KEY } from "./notes-public/quick5";
import { QUIZ_INTENT_KEY, QUIZ_SESSION_KEY } from "./quiz-intent";
import { PENDING_MOCKS_KEY } from "./mocks-plan";
import { boardOrder, firstTopic, likelyCourses } from "./courses";
import type { CatalogTopic, CourseSummary } from "./api/courses";

const c = (id: string, title: string, board: CourseSummary["board"], subject: string): CourseSummary => ({
  id,
  title,
  board,
  boardName: board === "IB" ? "IB Diploma Programme" : board === "AP" ? "College Board AP" : "AQA",
  subject,
  qualification: board === "A_LEVEL" ? "A-level" : board,
  unitCount: 1,
  topicCount: 1,
});

const CATALOG = [
  c("ib-biology", "IB Biology", "IB", "Biology"),
  c("ib-chemistry", "IB Chemistry", "IB", "Chemistry"),
  c("ib-math-aa", "IB Mathematics: Analysis and Approaches", "IB", "Mathematics"),
  c("ib-math-ai", "IB Mathematics: Applications and Interpretation", "IB", "Mathematics"),
  c("ap-biology", "AP Biology", "AP", "Biology"),
  c("ap-calculus-ab", "AP Calculus AB", "AP", "Mathematics"),
  c("ap-calculus-bc", "AP Calculus BC", "AP", "Mathematics"),
  c("ap-psychology", "AP Psychology", "AP", "Psychology"),
  c("aqa-gcse-biology", "AQA GCSE Biology", "GCSE", "Biology"),
  c("aqa-alevel-biology", "AQA A-level Biology", "A_LEVEL", "Biology"),
  c("aqa-alevel-psychology", "AQA A-level Psychology", "A_LEVEL", "Psychology"),
];
const NOW = 1_800_000_000_000;
const US = boardOrder("en-US", "America/Chicago");
const UK = boardOrder("en-GB", "Europe/London");

test("likelyCourses: the student's board first, one course per subject, later boards fill the rest", () => {
  assert.deepEqual(likelyCourses(CATALOG, US, 4).map((x) => x.id), ["ap-biology", "ap-calculus-ab", "ap-psychology", "ib-biology"]);
  assert.deepEqual(likelyCourses(CATALOG, UK, 4).map((x) => x.id), ["aqa-gcse-biology", "aqa-alevel-biology", "aqa-alevel-psychology", "ib-biology"]);
  assert.deepEqual(likelyCourses(CATALOG, undefined, 3).map((x) => x.id), ["ib-biology", "ib-chemistry", "ib-math-aa"]);
});

test("likelyCourses: a known course leads, is not repeated, and unknown ids are dropped", () => {
  assert.deepEqual(likelyCourses(CATALOG, US, 3, ["aqa-alevel-psychology", "nope"]).map((x) => x.id), ["aqa-alevel-psychology", "ap-biology", "ap-calculus-ab"]);
  assert.deepEqual(likelyCourses(CATALOG, US, 3, ["ap-calculus-bc"]).map((x) => x.id), ["ap-calculus-bc", "ap-biology", "ap-psychology"]);
});

test("likelyCourses: a small catalog is shown whole, without repeats", () => {
  const small = CATALOG.filter((x) => x.board === "AP");
  assert.deepEqual(likelyCourses(small, US, 6).map((x) => x.id), ["ap-biology", "ap-calculus-ab", "ap-psychology", "ap-calculus-bc"]);
  assert.deepEqual(likelyCourses([], US), []);
});

test("firstTopic: the first topic everyone on the course studies, never a locked one", () => {
  const t = (id: string, extra: Partial<CatalogTopic> = {}): CatalogTopic => ({ id, code: id, name: id, objectives: [], ...extra });
  const units = [
    { id: "u1", code: "1", name: "One", topics: [t("a", { locked: true }), t("b", { hlOnly: true }), t("c")] },
    { id: "u2", code: "2", name: "Two", topics: [t("d")] },
  ];
  assert.equal(firstTopic({ units })?.topic.id, "c");
  assert.equal(firstTopic({ units: [{ id: "u", code: "1", name: "One", topics: [t("x", { locked: true }), t("y", { advanced: true })] }] })?.topic.id, "y");
  assert.equal(firstTopic({ units: [{ id: "u", code: "1", name: "One", topics: [t("x", { locked: true })] }] }), null);
  assert.equal(firstTopic({ units: [] }), null);
});

test("signup link: course and topic are read, anything odd is ignored", () => {
  assert.deepEqual(signupCourseFromQuery("?from=notes&course=ib-biology&topic=a1-1-water", NOW), { courseId: "ib-biology", topicId: "a1-1-water", at: NOW });
  assert.deepEqual(signupCourseFromQuery("?course=ib-biology&topic=<x>", NOW), { courseId: "ib-biology", at: NOW });
  assert.equal(signupCourseFromQuery("?from=notes", NOW), null);
  assert.equal(signupCourseFromQuery("?course=../../etc", NOW), null);
  assert.equal(parseSignupCourse("{not json"), null);
  assert.equal(parseSignupCourse(JSON.stringify({ courseId: 7 })), null);
  assert.deepEqual(parseSignupCourse(JSON.stringify({ courseId: "ap-biology", at: 5 })), { courseId: "ap-biology", at: 5 });
});

test("landing page: only the public notes paths name a course", () => {
  assert.deepEqual(courseFromLandingPage("/notes/ib-biology/a1-1-water?utm_source=google"), { courseId: "ib-biology", topicId: "a1-1-water" });
  assert.deepEqual(courseFromLandingPage("/notes/ap-biology"), { courseId: "ap-biology" });
  assert.equal(courseFromLandingPage("/notes"), null);
  assert.equal(courseFromLandingPage("/landing/pricing"), null);
  assert.equal(courseFromLandingPage(undefined), null);
});

test("ad keyword: filler words dropped, every other word must fit, a board alone names nothing", () => {
  assert.deepEqual(coursesFromKeyword("ib biology revision notes", CATALOG).map((x) => x.id), ["ib-biology"]);
  assert.deepEqual(coursesFromKeyword("AP_Bio_quiz", CATALOG).map((x) => x.id), ["ap-biology"]);
  assert.deepEqual(coursesFromKeyword("a level psychology past papers", CATALOG).map((x) => x.id), ["aqa-alevel-psychology"]);
  assert.deepEqual(coursesFromKeyword("biology revision", CATALOG, UK).map((x) => x.id), ["aqa-gcse-biology", "aqa-alevel-biology", "ib-biology", "ap-biology"]);
  assert.deepEqual(coursesFromKeyword("ib math", CATALOG).map((x) => x.id), ["ib-math-aa", "ib-math-ai"]);
  assert.deepEqual(coursesFromKeyword("ib", CATALOG), []);
  assert.deepEqual(coursesFromKeyword("free study app", CATALOG), []);
  assert.deepEqual(coursesFromKeyword("organic chemistry tutor near me", CATALOG), []);
  assert.deepEqual(coursesFromKeyword(undefined, CATALOG), []);
});

test("knownCourse: the signup link wins, then what they practised, read, landed on, then the keyword", () => {
  const practiceRaw = JSON.stringify({ v: 1, topics: { "ap-biology/1-1": { answers: { q1: 0 }, correct: { q1: true }, updatedAt: NOW - 1000 }, "ib-chemistry/s1-1": { answers: {}, correct: {}, updatedAt: NOW - 5000 } }, promptDismissedAt: null });
  const readingRaw = JSON.stringify({ v: 1, topics: { "ib-chemistry/s1-1": { read: ["s1"], total: 3, updatedAt: NOW - 10 } } });
  const attribution = { landingPage: "/notes/aqa-gcse-biology/cells", utmTerm: "ib biology notes" };
  const all = knownCourse({ signup: { courseId: "ib-math-aa", topicId: "1-1", at: NOW - 60_000 }, practiceRaw, readingRaw, attribution }, CATALOG, undefined, NOW);
  assert.deepEqual(all.known, { courseId: "ib-math-aa", topicId: "1-1", source: "signup" });
  assert.deepEqual(all.lead, ["ib-math-aa", "ap-biology", "ib-chemistry", "aqa-gcse-biology", "ib-biology"]);
  assert.deepEqual(knownCourse({ practiceRaw, readingRaw, attribution }, CATALOG, undefined, NOW).known, { courseId: "ap-biology", topicId: "1-1", source: "practice" });
  assert.deepEqual(knownCourse({ readingRaw, attribution }, CATALOG, undefined, NOW).known, { courseId: "ib-chemistry", topicId: "s1-1", source: "reading" });
  assert.deepEqual(knownCourse({ attribution }, CATALOG, undefined, NOW).known, { courseId: "aqa-gcse-biology", topicId: "cells", source: "landing" });
  assert.deepEqual(knownCourse({ attribution: { utmTerm: "ib biology notes" } }, CATALOG, undefined, NOW).known, { courseId: "ib-biology", source: "keyword" });
});

test("knownCourse: a keyword that fits several courses orders the tiles but starts nothing", () => {
  const out = knownCourse({ attribution: { utmCampaign: "biology_revision" } }, CATALOG, US, NOW);
  assert.equal(out.known, null);
  assert.deepEqual(out.lead, ["ap-biology", "ib-biology", "aqa-gcse-biology", "aqa-alevel-biology"]);
});

test("knownCourse: stale signals, courses not in the catalog and broken storage are ignored", () => {
  const old = NOW - KNOWN_COURSE_TTL_MS - 1;
  assert.deepEqual(knownCourse({ signup: { courseId: "ib-biology", at: old } }, CATALOG, undefined, NOW), { known: null, lead: [] });
  assert.deepEqual(knownCourse({ signup: { courseId: "retired-course", at: NOW } }, CATALOG, undefined, NOW), { known: null, lead: [] });
  const practiceRaw = JSON.stringify({ v: 1, topics: { "ib-biology/a1": { answers: {}, correct: {}, updatedAt: old }, "gone/x": { answers: {}, correct: {}, updatedAt: NOW } }, promptDismissedAt: null });
  assert.deepEqual(knownCourse({ practiceRaw, readingRaw: "{oops", attribution: { landingPage: "/notes/gone/x" } }, CATALOG, undefined, NOW), { known: null, lead: [] });
  assert.deepEqual(knownCourse({}, CATALOG, undefined, NOW), { known: null, lead: [] });
});

test("mayKnowCourse: only signals that could name a course hold the first screen back", async () => {
  const { mayKnowCourse } = await import("./known-course");
  assert.equal(mayKnowCourse({}), false);
  assert.equal(mayKnowCourse({ attribution: { utmSource: "google", landingPage: "/landing", referrer: "https://www.google.com/" } }), false);
  assert.equal(mayKnowCourse({ attribution: { utmTerm: "ib biology" } }), true);
  assert.equal(mayKnowCourse({ attribution: { landingPage: "/notes/ib-biology" } }), true);
  assert.equal(mayKnowCourse({ signup: { courseId: "ib-biology", at: 1 } }), true);
});

// --- Whose the browser's saved signals are (browser-owner.ts) ---

test("knownCourse: what another account left in this browser never picks a new account's course", () => {
  // Prod (Dec 2026): a new account got a Quick 5 on "Fusion and stars" right after sign-up, unasked: the last account's topic.
  const since = NOW - 60_000;
  const before = since - 5 * 60_000;
  const left = {
    signup: { courseId: "ib-math-aa", topicId: "1-1", at: before },
    practiceRaw: JSON.stringify({ v: 1, topics: { "ap-biology/1-1": { answers: {}, correct: {}, updatedAt: before } }, promptDismissedAt: null }),
    readingRaw: JSON.stringify({ v: 1, topics: { "ib-chemistry/s1-1": { read: ["s1"], total: 3, updatedAt: before } } }),
    attribution: { landingPage: "/notes/aqa-gcse-biology/cells", utmTerm: "ib biology notes", capturedAt: new Date(before).toISOString() },
  };
  // The account that saved them still gets its course.
  assert.equal(knownCourse(left, CATALOG, undefined, NOW).known?.courseId, "ib-math-aa");
  assert.equal(knownCourse({ ...left, since: 0 }, CATALOG, undefined, NOW).known?.courseId, "ib-math-aa");
  // The next account is asked: nothing is known, nothing leads the tiles.
  assert.deepEqual(knownCourse({ ...left, since }, CATALOG, undefined, NOW), { known: null, lead: [] });
  // A first visit with no date cannot be shown to be theirs either.
  assert.deepEqual(knownCourse({ attribution: { landingPage: "/notes/aqa-gcse-biology/cells" }, since }, CATALOG, undefined, NOW), { known: null, lead: [] });
  // What they did themselves after the last account left still counts.
  const own = {
    ...left,
    since,
    readingRaw: JSON.stringify({ v: 1, topics: { "ib-chemistry/s1-1": { read: ["s1"], total: 3, updatedAt: before }, "ib-biology/a1": { read: ["s1"], total: 2, updatedAt: since + 1000 } } }),
  };
  assert.deepEqual(knownCourse(own, CATALOG, undefined, NOW), { known: { courseId: "ib-biology", topicId: "a1", source: "reading" }, lead: ["ib-biology"] });
  assert.equal(knownCourse({ signup: { courseId: "ap-psychology", at: since + 5 }, since }, CATALOG, undefined, NOW).known?.source, "signup");
});

test("browser owner: saved state goes to an account only when nobody else was signed in when it was saved", () => {
  // The first account this browser sees: what was done before signing up is theirs.
  assert.deepEqual(ownerOnSession(null, "ann", NOW), { userId: "ann", since: 0 });
  const ann = { userId: "ann", since: 0 };
  assert.equal(ownerOnSession(ann, "ann", NOW + 5), ann, "the same account again changes nothing");
  // Ann signs out; Ben signs up later: only what was saved after the sign-out is his.
  const out = ownerOnSignOut(NOW);
  assert.deepEqual(out, { userId: null, since: NOW });
  assert.deepEqual(ownerOnSession(out, "ben", NOW + 90_000), { userId: "ben", since: NOW });
  // Ann back after her own sign-out: the same rule (she is past the first screen anyway).
  assert.deepEqual(ownerOnSession(out, "ann", NOW + 90_000), { userId: "ann", since: NOW });
  // No sign-out in between (an expired session, cleared cookies): nothing saved so far is known to be Ben's.
  assert.deepEqual(ownerOnSession(ann, "ben", NOW + 90_000), { userId: "ben", since: NOW + 90_000 });
});

test("browser owner: the stored record survives a round trip and bad storage reads as none", () => {
  assert.deepEqual(parseBrowserOwner(JSON.stringify({ userId: "ann", since: 12 })), { userId: "ann", since: 12 });
  assert.deepEqual(parseBrowserOwner(JSON.stringify(ownerOnSignOut(NOW))), { userId: null, since: NOW });
  assert.deepEqual(parseBrowserOwner(JSON.stringify({ userId: "ann", since: "soon" })), { userId: "ann", since: 0 });
  for (const raw of [null, undefined, "", "{oops", "7", JSON.stringify({ since: 5 }), JSON.stringify({ userId: 7, since: 5 })]) {
    assert.equal(parseBrowserOwner(raw), null);
  }
});

test("browser owner: sign-out clears everything that waits in the browser for the next sign-in", () => {
  assert.deepEqual([...PENDING_STATE_KEYS.local].sort(), [SIGNUP_COURSE_KEY, AUTO_START_KEY, PENDING_QUICK5_KEY, QUIZ_INTENT_KEY, QUIZ_SESSION_KEY, PENDING_MOCKS_KEY].sort());
  assert.deepEqual([...PENDING_STATE_KEYS.session], [AUTO_SESSION_KEY]);
});
