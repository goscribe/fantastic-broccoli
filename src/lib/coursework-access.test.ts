import { test } from "node:test";
import assert from "node:assert/strict";
import { COURSEWORK_NAV_KEY, COURSEWORK_UPGRADE_HREF, courseworkAccess, creditsLeft, creditsLine, parsePricingQuery, pricingPick, readNavEntry, type PickablePlan } from "./coursework-access";

test("access: Coursework is open on every plan (no crown, no lock), whatever the status says", () => {
  assert.equal(courseworkAccess(), "open");
});

test("the sidebar never brings back a lock remembered from before: old entries are ignored", () => {
  assert.equal(COURSEWORK_NAV_KEY, "scribe.coursework.nav.v3");
  assert.equal(readNavEntry(JSON.stringify({ state: "locked", creditsLeft: 0 })), null);
  assert.deepEqual(readNavEntry(JSON.stringify({ state: "open", creditsLeft: 2 })), { state: "open", creditsLeft: 2 });
  assert.deepEqual(readNavEntry(JSON.stringify({ state: "hidden", creditsLeft: -4 })), { state: "hidden", creditsLeft: 0 });
  assert.equal(readNavEntry("{not json"), null);
  assert.equal(readNavEntry(null), null);
});

test("credits: never negative; the line is plural-aware and absent at zero", () => {
  assert.equal(creditsLeft({ creditsLeft: -1 }), 0);
  assert.equal(creditsLeft(null), 0);
  assert.equal(creditsLeft({ creditsLeft: 5 }), 5);
  assert.equal(creditsLine(5), "+5 gift credits");
  assert.equal(creditsLine(1), "+1 gift credit");
  assert.equal(creditsLine(0), null);
});

const FREE: PickablePlan = { id: "plan_free", name: "free", priceDollars: 0, isActive: true, courseworkReviewsPerMonth: 1 };
const STARTER: PickablePlan = { id: "plan_starter", name: "starter", priceDollars: 5, isActive: false, courseworkReviewsPerMonth: 3 };
const PRO: PickablePlan = { id: "plan_pro", name: "pro", priceDollars: 19, isActive: false, courseworkReviewsPerMonth: 60 };
const ULTRA: PickablePlan = { id: "plan_ultra_202611", name: "ultra", priceDollars: 39, isActive: false, courseworkReviewsPerMonth: null };
const PASS: PickablePlan = { id: "plan_pass", name: "exam_pass", priceDollars: 29, isActive: false, courseworkReviewsPerMonth: 3 };

test("the link for more reviews asks for Ultra, for coursework", () => {
  assert.deepEqual(parsePricingQuery(new URL(COURSEWORK_UPGRADE_HREF, "https://scribe.study").search), { plan: "ultra", for: "coursework" });
  assert.deepEqual(parsePricingQuery("?plan=Ultra"), { plan: "ultra", for: null });
  assert.deepEqual(parsePricingQuery(""), { plan: null, for: null });
});

test("pricing pick: Ultra when it is on sale; otherwise the plan the server lists with the most coursework reviews (Pro)", () => {
  const q = { plan: "ultra", for: "coursework" };
  assert.equal(pricingPick([FREE, STARTER, PRO, ULTRA, PASS], q), ULTRA.id);
  // Ultra's price not configured: the server does not list it. Pro, not a dead page.
  assert.equal(pricingPick([FREE, STARTER, PRO, PASS], q), PRO.id);
  // Decided from the caps the server returns, not plan names: a plan with more reviews wins whatever it is called.
  assert.equal(pricingPick([FREE, PRO, { ...STARTER, courseworkReviewsPerMonth: 100 }], q), STARTER.id);
  // Never a plan the student already has, never the free plan.
  assert.equal(pricingPick([FREE, STARTER, { ...PRO, isActive: true }, ULTRA], q), ULTRA.id);
  // On Pro without Ultra on sale: nothing with more reviews, so no pick (never Starter's 3).
  assert.equal(pricingPick([FREE, STARTER, { ...PRO, isActive: true }], q), null);
  // Without Pro or Ultra on sale: the plan with the most reviews (Starter and the pass tie at 3: the cheaper).
  assert.equal(pricingPick([FREE, STARTER, PASS], q), STARTER.id);
  // An older server that does not say: the page's own default.
  assert.equal(pricingPick([FREE, { ...PRO, courseworkReviewsPerMonth: undefined }], q), null);
  // `plan` alone picks that plan when it is listed; nothing otherwise.
  assert.equal(pricingPick([FREE, STARTER, PRO], { plan: "starter", for: null }), STARTER.id);
  assert.equal(pricingPick([FREE, STARTER, PRO], { plan: "ultra", for: null }), null);
  assert.equal(pricingPick([FREE, STARTER, PRO], { plan: null, for: null }), null);
});
