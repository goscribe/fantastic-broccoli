/**
 * Every UI string has every fully supported locale (en, es, fr, de, zh, hi,
 * tl), and translations keep the English placeholders ({n}, {topic}…).
 *
 * Gaps that existed when this test was added are listed in
 * i18n-coverage-baseline.json. The list may only shrink: a new key without
 * a translation fails, and so does a baseline entry that has since been
 * translated (delete it from the file). Regenerate after filling gaps with
 *   I18N_WRITE_BASELINE=1 npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { FULLY_SUPPORTED_LOCALES, registrations } from "./i18n-registry";

const here = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(here, "i18n-coverage-baseline.json");

for (const file of readdirSync(join(here, "i18n")).filter((f) => f.endsWith(".ts")).sort()) {
  await import(`./i18n/${file}`);
}

function gaps(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const { english, translations } of registrations) {
    for (const key of Object.keys(english)) {
      const missing = FULLY_SUPPORTED_LOCALES.filter(
        (l) => l !== "en" && !translations[l]?.[key],
      );
      if (missing.length) out[key] = [...new Set([...(out[key] ?? []), ...missing])].sort();
    }
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

test("every i18n file registered strings", () => {
  assert.ok(registrations.length >= 30);
});

test("no new UI string is missing a fully supported locale", () => {
  const now = gaps();
  if (process.env.I18N_WRITE_BASELINE === "1") {
    const lines = Object.entries(now).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
    writeFileSync(BASELINE, `{\n${lines.join(",\n")}\n}\n`);
  }
  const baseline: Record<string, string[]> = JSON.parse(readFileSync(BASELINE, "utf8"));
  const added: string[] = [];
  const filled: string[] = [];
  for (const [key, locales] of Object.entries(now)) {
    for (const l of locales) if (!baseline[key]?.includes(l)) added.push(`${key} [${l}]`);
  }
  for (const [key, locales] of Object.entries(baseline)) {
    for (const l of locales) if (!now[key]?.includes(l)) filled.push(`${key} [${l}]`);
  }
  assert.deepEqual(added, [], `untranslated keys: add the translations\n${added.slice(0, 40).join("\n")}`);
  assert.deepEqual(filled, [], `translated now: remove from i18n-coverage-baseline.json\n${filled.slice(0, 40).join("\n")}`);
});

test("the language practice strings are complete in every supported locale", () => {
  const now = gaps();
  const lang = Object.keys(now).filter((k) => k.startsWith("conj.") || k.startsWith("writing.") || k.startsWith("studyTopic."));
  assert.deepEqual(lang, []);
});

test("translations keep the English placeholders", () => {
  const bad: string[] = [];
  const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  for (const { english, translations } of registrations) {
    for (const [locale, dict] of Object.entries(translations)) {
      for (const [key, text] of Object.entries(dict ?? {})) {
        if (key in english && names(english[key]) !== names(text)) bad.push(`${key} [${locale}]`);
      }
    }
  }
  assert.deepEqual(bad, []);
});
