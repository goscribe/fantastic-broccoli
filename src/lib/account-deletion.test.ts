import { test } from "node:test";
import assert from "node:assert/strict";
import { DELETION_GRACE_DAYS, deletionDate, isDeletionConfirmed } from "./account-deletion";

test("the confirm button stays disabled until DELETE or the account email is typed", () => {
  for (const typed of ["", " ", "DELET", "DELETED", "delete me", "yes", "m@x.tes", "DELETE m@x.test"]) {
    assert.equal(isDeletionConfirmed(typed, "m@x.test"), false, JSON.stringify(typed));
  }
  for (const typed of ["DELETE", "delete", " Delete ", "m@x.test", "M@X.TEST", "  m@x.test  "]) {
    assert.equal(isDeletionConfirmed(typed, "m@x.test"), true, JSON.stringify(typed));
  }
});

test("without an email on file only the word confirms, and an empty email never matches", () => {
  for (const email of [undefined, null, "", "  "]) {
    assert.equal(isDeletionConfirmed("DELETE", email), true);
    assert.equal(isDeletionConfirmed("", email), false);
    assert.equal(isDeletionConfirmed("  ", email), false);
  }
});

test("permanent deletion is the server's 30 days after the request", () => {
  assert.equal(DELETION_GRACE_DAYS, 30);
  const at = new Date("2026-11-21T10:00:00Z");
  assert.equal(deletionDate(at).toISOString(), "2026-12-21T10:00:00.000Z");
});

test("the reason is optional: nothing tapped sends nothing", async () => {
  const { deletionReasonInput } = await import("./account-deletion");
  assert.equal(deletionReasonInput(null), undefined);
  assert.equal(deletionReasonInput(null, "typed but no reason"), undefined);
});

test("a tapped reason is sent; text only with Other, trimmed and capped at 300", async () => {
  const { DELETION_REASONS, DELETION_REASON_TEXT_MAX, deletionReasonInput } = await import("./account-deletion");
  assert.deepEqual([...DELETION_REASONS], [
    "signed_up_by_mistake",
    "too_many_emails",
    "billing_worry",
    "not_useful",
    "using_something_else",
    "other",
  ]);
  assert.deepEqual(deletionReasonInput("too_many_emails", "ignored"), { reason: "too_many_emails" });
  assert.deepEqual(deletionReasonInput("other", "   "), { reason: "other" });
  assert.deepEqual(deletionReasonInput("other", "  Exams are over  "), { reason: "other", detail: "Exams are over" });
  assert.equal(deletionReasonInput("other", "x".repeat(900))!.detail!.length, DELETION_REASON_TEXT_MAX);
});
