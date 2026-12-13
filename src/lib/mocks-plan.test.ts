import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dateProblem,
  mocksBoardFrom,
  parsePendingPlan,
  planCoverage,
  planSubjects,
  planTimeline,
  previewTaskTitle,
  saveOrder,
  suggestedMockDate,
  utmProps,
  utmSlug,
  type MockPick,
  type PlanPreview,
} from "./mocks-plan";

test("?board= picks the variant; anything else is the general page", () => {
  assert.equal(mocksBoardFrom("ib"), "ib");
  assert.equal(mocksBoardFrom("IB"), "ib");
  assert.equal(mocksBoardFrom("alevel"), "alevel");
  assert.equal(mocksBoardFrom("a-level"), "alevel");
  assert.equal(mocksBoardFrom(["alevels", "ib"]), "alevel");
  assert.equal(mocksBoardFrom("gcse"), "all");
  assert.equal(mocksBoardFrom(undefined), "all");
});

test("the suggested mock date is the second week of January over the break, else four weeks out", () => {
  // Monday 11 January 2027.
  assert.equal(suggestedMockDate("2026-12-12"), "2027-01-11");
  assert.equal(suggestedMockDate("2026-11-20"), "2027-01-11");
  assert.equal(suggestedMockDate("2027-01-02"), "2027-01-11");
  // Too close (or past): four weeks out instead.
  assert.equal(suggestedMockDate("2027-01-10"), "2027-02-07");
  assert.equal(suggestedMockDate("2026-03-04"), "2026-04-01");
  for (const today of ["2026-12-12", "2027-01-10", "2026-06-30"]) assert.equal(dateProblem(suggestedMockDate(today), today), null);
});

test("mock dates must be after today and within 180 days", () => {
  assert.equal(dateProblem("", "2026-12-12"), "missing");
  assert.equal(dateProblem("2026-12-12", "2026-12-12"), "past");
  assert.equal(dateProblem("2026-12-13", "2026-12-12"), null);
  assert.equal(dateProblem("2027-06-10", "2026-12-12"), null);
  assert.equal(dateProblem("2027-06-11", "2026-12-12"), "far");
});

const pick = (courseId: string, date: string): MockPick => ({ courseId, title: courseId, subject: "Biology", date });

test("a kept plan survives signup only when it is well formed and fresh", () => {
  const now = Date.parse("2026-12-12T10:00:00Z");
  const raw = JSON.stringify({ v: 1, at: now - 60_000, board: "ib", minutesPerDay: 60, method: "google", exams: [pick("ib-biology", "2027-01-11"), { ...pick("ib-chemistry", "2027-01-12"), level: "SL" }] });
  const plan = parsePendingPlan(raw, now);
  assert.equal(plan?.board, "ib");
  assert.equal(plan?.minutesPerDay, 60);
  assert.equal(plan?.method, "google");
  assert.deepEqual(plan?.exams.map((e) => [e.courseId, e.level]), [["ib-biology", undefined], ["ib-chemistry", "SL"]]);
  // Stale, junk, repeated or bad ids and dates are dropped.
  assert.equal(parsePendingPlan(JSON.stringify({ v: 1, at: now - 15 * 86_400_000, exams: [pick("ib-biology", "2027-01-11")] }), now), null);
  assert.equal(parsePendingPlan("{nope", now), null);
  assert.equal(parsePendingPlan(JSON.stringify({ v: 1, at: now, exams: [pick("../x", "2027-01-11"), pick("ib-biology", "11/01/2027")] }), now), null);
  const deduped = parsePendingPlan(JSON.stringify({ v: 1, at: now, minutesPerDay: 9999, exams: [pick("ib-biology", "2027-01-11"), pick("ib-biology", "2027-01-12")] }), now);
  assert.equal(deduped?.exams.length, 1);
  assert.equal(deduped?.minutesPerDay, 240);
  assert.equal(deduped?.board, "all");
});

test("subjects are saved earliest mock first, within the free plan's subject room", () => {
  const exams = [pick("chem", "2027-01-14"), pick("bio", "2027-01-11"), pick("maths", "2027-01-12")];
  assert.deepEqual(saveOrder(exams).map((e) => e.courseId), ["bio", "maths", "chem"]);
  // Free plan, brand-new account: one subject, the earliest mock.
  const free = planSubjects(exams, { caps: { workspaces: 1 }, used: { workspaces: 0 }, owned: [] });
  assert.deepEqual(free.save.map((e) => e.courseId), ["bio"]);
  assert.deepEqual(free.skip.map((e) => e.courseId), ["maths", "chem"]);
  // At the cap already: the first new one still goes in (the server adopts the empty signup-day subject).
  assert.deepEqual(planSubjects(exams, { caps: { workspaces: 1 }, used: { workspaces: 1 }, owned: [] }).save.map((e) => e.courseId), ["bio"]);
  // A course they already follow is free.
  assert.deepEqual(planSubjects(exams, { caps: { workspaces: 1 }, used: { workspaces: 1 }, owned: ["chem"] }).save.map((e) => e.courseId), ["bio", "chem"]);
  // A priced plan (no caps), or caps unknown: all of them.
  assert.equal(planSubjects(exams, { caps: null, used: null, owned: [] }).save.length, 3);
});

test("UTM values go out as short slugs or not at all", () => {
  assert.equal(utmSlug("Instagram"), "instagram");
  assert.equal(utmSlug("Paid Social"), "paid_social");
  assert.equal(utmSlug("jane@example.com"), undefined);
  assert.equal(utmSlug(""), undefined);
  assert.deepEqual(utmProps({ utmSource: "TikTok", utmMedium: "cpc", utmCampaign: "Jan mocks / IB" }), { utmSource: "tiktok", utmMedium: "cpc" });
  assert.deepEqual(utmProps(null), {});
});

test("the timeline lists every day with work or a mock, up to the last mock", () => {
  const preview: PlanPreview = {
    today: "2026-12-12",
    minutesPerDay: 45,
    exams: [
      { courseId: "bio", level: "HL", title: "IB Biology HL", date: "2026-12-15", daysLeft: 3, studyDays: 3, topics: 2, covered: 2 },
    ],
    days: [
      { date: "2026-12-12", tasks: [{ kind: "learn", courseId: "bio", label: "Water", paper: false, minutes: 25 }] },
      { date: "2026-12-14", tasks: [{ kind: "quick5", courseId: "bio", label: "IB Biology HL", paper: true, minutes: 5 }] },
    ],
  };
  assert.deepEqual(
    planTimeline(preview).map((d) => [d.date, d.tasks.length, d.mocks.length]),
    [["2026-12-12", 1, 0], ["2026-12-14", 1, 0], ["2026-12-15", 0, 1]],
  );
  assert.equal(previewTaskTitle({ kind: "mock", label: "IB Biology HL", paper: true }), "Mock paper: IB Biology HL");
  assert.equal(previewTaskTitle({ kind: "quick5", label: "IB Biology HL", paper: true }), "Last recap: IB Biology HL");
  assert.equal(previewTaskTitle({ kind: "learn", label: "Water", paper: false }), "Water");
});

test("the countdown card's bar and label show the same coverage", () => {
  // 10 of 10 is a full bar, not a part-filled one.
  assert.deepEqual(planCoverage({ topics: 10, covered: 10 }), { percent: 100, label: "Plan covers 10/10 topics" });
  assert.deepEqual(planCoverage({ topics: 10, covered: 9 }), { percent: 90, label: "Plan covers 9/10 topics" });
  assert.deepEqual(planCoverage({ topics: 8, covered: 0 }), { percent: 0, label: "Plan covers 0/8 topics" });
  // Out-of-range numbers from the server are clamped the same way for both.
  assert.deepEqual(planCoverage({ topics: 10, covered: 12 }), { percent: 100, label: "Plan covers 10/10 topics" });
  assert.deepEqual(planCoverage({ topics: 10, covered: -1 }), { percent: 0, label: "Plan covers 0/10 topics" });
  // No topics: no bar at all.
  assert.equal(planCoverage({ topics: 0, covered: 0 }), null);
  for (let topics = 1; topics <= 12; topics++)
    for (let covered = 0; covered <= topics; covered++) {
      const c = planCoverage({ topics, covered })!;
      assert.equal(c.percent, Math.round((covered / topics) * 100));
      assert.ok(c.label.startsWith(`Plan covers ${covered}/${topics} `));
    }
});
