import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ULTRA_UPSELL,
  bandLabel,
  findQuoteInText,
  graderGate,
  graderWallVariant,
  highlightSpans,
  isGraderLimitError,
  overallLabel,
  pollDelayMs,
  remainingLine,
  reviewsPerMonthLabel,
  wordCountState,
} from "./grader";
import { courseworkPerk, paidPerks, wallReason } from "./wall";
import type { GraderStatus, MarkedResult } from "./api/grader";

const status = (over: Partial<GraderStatus> = {}): GraderStatus => ({
  tier: "pro",
  allowed: true,
  reason: null,
  limit: 2,
  usedToday: 0,
  remainingToday: 2,
  resetsAt: new Date("2026-11-23T00:00:00Z"),
  timezone: "Europe/London",
  ultraAvailable: false,
  ultraPlanId: null,
  ...over,
});

test("the gate follows the server: hidden without a grader, ready on Free, limit when the month is used", () => {
  assert.equal(graderGate(false), "hidden");
  assert.equal(graderGate(null), "hidden");
  assert.equal(graderGate(status()), "ready");
  assert.equal(graderGate(status({ tier: "free", limit: 1, period: "month", remainingThisMonth: 1, remainingToday: 1 })), "ready");
  assert.equal(graderGate(status({ tier: "free", allowed: false, reason: "monthly_limit", limit: 1, remainingThisMonth: 0, remainingToday: 0 })), "limit");
  // An older server's free plan.
  assert.equal(graderGate(status({ tier: "free", allowed: false, reason: "locked", limit: 0, remainingToday: 0 })), "locked");
  assert.equal(graderGate(status({ tier: "ultra", allowed: false, reason: "abuse_cap", limit: null, remainingToday: null })), "limit");
  assert.equal(graderWallVariant("locked"), "locked");
  assert.equal(graderWallVariant("limit"), "limit");
  assert.equal(graderWallVariant("ready"), null);
});

test("limit refusals are recognised and classed as the grader wall", () => {
  const msg = "Free plan limit reached: you've used this month's free coursework review — it resets on 1 January. Upgrade for more reviews.";
  assert.ok(isGraderLimitError(msg));
  assert.ok(isGraderLimitError("Free plan limit reached: you've used this month's 3 coursework reviews on Starter — they reset on 1 January. Pro has 60 a month."));
  assert.ok(isGraderLimitError("Coursework review limit: that's a lot of reviews for one day. You can review more tomorrow."));
  assert.ok(!isGraderLimitError("Free plan limit reached: you've used this month's 6 free study sessions — they reset on 1 January."));
  assert.ok(!isGraderLimitError("Review not found"));
  assert.equal(wallReason(msg), "grader");
  assert.equal(wallReason("Coursework review limit: coursework reviews come with Pro and Ultra."), "grader");
});

test("plan lines: reviews a month, Ultra unlimited, nothing for plans without reviews or older servers", () => {
  assert.equal(reviewsPerMonthLabel(60), "60 reviews a month");
  assert.equal(reviewsPerMonthLabel(1), "1 review a month");
  assert.equal(reviewsPerMonthLabel(null), "Unlimited reviews");
  assert.equal(reviewsPerMonthLabel(0), null);
  assert.equal(reviewsPerMonthLabel(undefined), null);
  assert.equal(courseworkPerk(1), "1 coursework review a month");
  assert.equal(courseworkPerk(3), "3 coursework reviews a month");
  assert.equal(courseworkPerk(60), "60 coursework reviews a month");
  assert.equal(courseworkPerk(null), "Unlimited coursework reviews");
  assert.equal(courseworkPerk(0), null);
  assert.equal(ULTRA_UPSELL, "Unlimited reviews with Ultra — +$20/month");
});

test("paid perks add the coursework line from the server, and keep the billing line last", () => {
  const base = { name: "pro", priceDollars: 19, interval: "month", monthlyTokens: 2000 };
  const pro = paidPerks({ ...base, courseworkReviewsPerMonth: 60 });
  assert.ok(pro.includes("60 coursework reviews a month"));
  assert.equal(pro.at(-1), "Renews every month, cancel anytime");
  const starter = paidPerks({ ...base, name: "starter", priceDollars: 5, courseworkReviewsPerMonth: 3 });
  assert.ok(starter.includes("3 coursework reviews a month"));
  const ultra = paidPerks({ ...base, name: "ultra", priceDollars: 39, courseworkReviewsPerMonth: null });
  assert.equal(ultra[0], "Unlimited coursework reviews");
  assert.ok(!paidPerks({ ...base, name: "starter", courseworkReviewsPerMonth: 0 }).some((l) => /coursework/.test(l)));
  assert.ok(!paidPerks(base).some((l) => /coursework/.test(l)), "older server: no line");
});

test("remaining and word count lines", () => {
  assert.equal(remainingLine(status({ limit: 60, remainingThisMonth: 47 })), "47 of 60 reviews left this month");
  assert.equal(remainingLine(status({ limit: 60, remainingThisMonth: 0 })), "No reviews left this month");
  assert.equal(remainingLine(status({ limit: null, remainingToday: null })), "Unlimited reviews");
  assert.deepEqual(wordCountState(3850, 4000), { words: 3850, limit: 4000, label: "3,850 / 4,000 words", tone: "near", over: 0 });
  assert.equal(wordCountState(4120, 4000).tone, "over");
  assert.equal(wordCountState(4120, 4000).over, 120);
  assert.equal(wordCountState(1200, 4000).tone, "ok");
  assert.equal(wordCountState(900, null).label, "900 words");
});

test("band and overall labels; feedback mode has no overall marks", () => {
  assert.equal(bandLabel(4, 5, 6), "4–5 / 6");
  assert.equal(bandLabel(6, 6, 6), "6 / 6");
  const marked = { mode: "marked", overall: { marksLow: 19, marksHigh: 23, totalMarks: 30, gradeLow: null, gradeHigh: null, summary: "" } } as unknown as MarkedResult;
  // A server before the estimate sent the band sums: the midpoint (rounded down) with the narrow range inside them.
  assert.equal(overallLabel(marked), "21 / 30 (likely 19–23)");
  assert.equal(overallLabel({ ...marked, overall: { ...marked.overall, gradeLow: "B", gradeHigh: "A" } }), "21 / 30 (likely 19–23) · B–A");
  const current = { ...marked, overall: { ...marked.overall, marksEstimate: 22, marksLow: 20, marksHigh: 24, gradeEstimate: "A", gradeLow: "B", gradeHigh: "A" } };
  assert.equal(overallLabel(current), "22 / 30 (likely 20–24) · A");
  assert.equal(overallLabel({ mode: "feedback", overall: { summary: "x" } } as never), null);
  assert.equal(pollDelayMs(1000), 3000);
  assert.equal(pollDelayMs(60_000), 5000);
});

test("highlight spans are sorted, inside the text and never overlap", () => {
  const spans = highlightSpans(
    [
      { letter: "A", evidence: [{ quote: "", comment: "", start: 10, end: 20 }, { quote: "", comment: "", start: 50, end: 60 }] },
      { letter: "B", evidence: [{ quote: "", comment: "", start: 15, end: 25 }, { quote: "", comment: "", start: 0, end: 5 }, { quote: "", comment: "", start: 90, end: 120 }] },
    ],
    100,
  );
  assert.deepEqual(spans, [
    { start: 0, end: 5, letter: "B" },
    { start: 10, end: 20, letter: "A" },
    { start: 50, end: 60, letter: "A" },
  ]);
});

test("a quote is found again in edited text, or reported gone", () => {
  const text = "Intro.\n\nThe yield rose by  12% when\nthe temperature increased.";
  assert.deepEqual(findQuoteInText("yield rose", text), { start: 12, end: 22 });
  const loose = findQuoteInText("rose by 12% when the temperature", text);
  assert.ok(loose && text.slice(loose.start, loose.end).startsWith("rose by"));
  assert.equal(findQuoteInText("this sentence was deleted", text), null);
});
