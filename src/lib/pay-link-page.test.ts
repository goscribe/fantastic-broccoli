import { test } from "node:test";
import assert from "node:assert/strict";
import { UI_LOCALES } from "./i18n-registry";
import { baseLanguage, browserPayLocale, payLocaleOptions, payNotice, pickPayLocale } from "./pay-link-page";

test("the parent's browser language picks the page language among the 7 translated ones", () => {
  assert.equal(browserPayLocale(["fr-CA", "en-US"]), "fr");
  assert.equal(browserPayLocale(["zh-Hant-TW"]), "zh");
  assert.equal(browserPayLocale(["fil-PH"]), "tl", "browsers say fil for Filipino");
  assert.equal(browserPayLocale(["hi_IN"]), "hi");
  assert.equal(browserPayLocale(["ja-JP", "de-AT"]), "de", "skips languages the page is not fully translated into");
  assert.equal(browserPayLocale(["ja-JP"]), "en");
  assert.equal(browserPayLocale([]), "en");
  assert.equal(browserPayLocale(undefined), "en");
});

test("?lang= beats the saved switcher choice, which beats the browser", () => {
  assert.equal(pickPayLocale({ query: "es", saved: "de", languages: ["fr"] }), "es");
  assert.equal(pickPayLocale({ query: "xx", saved: "de", languages: ["fr"] }), "de");
  assert.equal(pickPayLocale({ query: null, saved: "ja", languages: ["fr"] }), "fr", "a saved locale the page lacks is ignored");
  assert.equal(pickPayLocale({}), "en");
  assert.equal(baseLanguage(" PT-br "), "pt");
});

test("the switcher lists exactly the 7 app languages, each in its own name", () => {
  const options = payLocaleOptions(UI_LOCALES);
  assert.deepEqual(options.map((o) => o.code), ["en", "es", "fr", "de", "zh", "hi", "tl"]);
  assert.equal(options.find((o) => o.code === "de")?.label, "Deutsch");
});

test("already sorted: the student got the plan another way, so the parent is told nothing is needed", () => {
  assert.deepEqual(payNotice({ status: "unavailable", reason: "sorted", firstName: "Maya" }), {
    pose: "cheer",
    title: "pay.sortedTitle",
    body: "pay.sortedBodyNamed",
    named: true,
  });
  assert.equal(payNotice({ status: "unavailable", reason: "sorted", firstName: null })?.body, "pay.sortedBody");
});

test("other states: open shows the form, the rest say why and never offer to pay", () => {
  assert.equal(payNotice({ status: "open", reason: null, firstName: "Maya" }), null);
  assert.equal(payNotice({ status: "paid", firstName: "Maya" })?.body, "pay.paidBodyNamed");
  assert.equal(payNotice({ status: "expired", firstName: "Maya" })?.title, "pay.expiredTitle");
  assert.equal(payNotice({ status: "unavailable", reason: "replaced", firstName: "Maya" })?.body, "pay.replacedBody");
  assert.equal(payNotice({ status: "unavailable", reason: "off_sale", firstName: null })?.body, "pay.unavailableBody");
  // An older server sends no reason: as before.
  assert.equal(payNotice({ status: "unavailable", firstName: null })?.title, "pay.unavailableTitle");
  assert.equal(payNotice(null)?.title, "pay.notFoundTitle");
  // A status from a newer server: never the pay form.
  assert.notEqual(payNotice({ status: "refunded" as never, firstName: null }), null);
});
