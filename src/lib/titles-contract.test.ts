/**
 * Title contract: the session and deck titles the app writes itself follow
 * the subject's content language. For every UI locale other than English,
 * no title builder may emit an English word.
 *
 * A French university student (French course PDFs, app setting French) got
 * "Optique: all topics" and "a.pdf + 3 more" after the language harness
 * (#411) covered generated content; those are the named cases below.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { UI_LOCALES, type Locale } from "./i18n-registry";
import { joinedTitle, newSessionScope, sessionTitleText } from "./subject-page";
import { titleLanguage } from "./content-language";
import { localizePracticeSession } from "./mistakes";

const LOCALES = Object.keys(UI_LOCALES) as Locale[];
const NON_ENGLISH = LOCALES.filter((l) => l !== "en");

const wordsOf = (s: string) => s.replace(/\{[a-z]+\}/g, " ").toLowerCase().match(/\p{L}[\p{L}’']{2,}/gu) ?? [];

/** Every English word in the app's title templates, plus the words of the titles this contract was written for. */
const ENGLISH_WORDS = new Set(
  wordsOf(
    [
      sessionTitleText("en", "title.allTopics"),
      sessionTitleText("en", "title.andMore"),
      sessionTitleText("en", "title.thisSubject"),
      sessionTitleText("en", "title.review"),
      "Practice my mistakes Questions you got wrong Exam prep Session",
    ].join(" "),
  ),
);

function englishWords(text: string): string[] {
  return wordsOf(text).filter((w) => ENGLISH_WORDS.has(w));
}

/** Titles the student's own words go into: French course PDFs and topics. */
const SUBJECT = { subject: "Optique", picked: [], topics: ["Réfraction", "Lentilles minces"], materials: ["GF Cours 4.pdf"] };

test("titles contract: the English check catches an English title", () => {
  assert.deepEqual(englishWords("Optique: all topics"), ["all", "topics"]);
  assert.deepEqual(englishWords("a.pdf + 3 more"), ["more"]);
  assert.deepEqual(englishWords("Optique : tous les thèmes"), []);
});

for (const locale of NON_ENGLISH) {
  test(`titles contract: titles the app writes have no English / ${locale}`, () => {
    const titles = [
      newSessionScope(SUBJECT, locale).title,
      newSessionScope({ ...SUBJECT, subject: "" }, locale).title,
      newSessionScope({ ...SUBJECT, picked: ["a.pdf", "b.pdf", "c.pdf", "d.pdf"] }, locale).title,
      joinedTitle(["Cours 1.pdf", "Cours 2.pdf", "Cours 3.pdf"], locale),
      sessionTitleText(locale, "title.review", { subject: "Optique" }),
    ];
    for (const title of titles) assert.deepEqual(englishWords(title), [], `${locale}: "${title}"`);
  });
}

// ---- named regressions ---------------------------------------------------------

test('regression (fr): "all topics" is "tous les thèmes", with a space before the colon', () => {
  assert.equal(newSessionScope(SUBJECT, "fr").title, "Optique : tous les thèmes");
  assert.equal(newSessionScope(SUBJECT, "es").title, "Optique: todos los temas");
  assert.equal(newSessionScope(SUBJECT, "de").title, "Optique: alle Themen");
  assert.equal(newSessionScope(SUBJECT).title, "Optique: all topics");
});

test('regression: the title "+ 3 more" is in the subject\'s language', () => {
  const picked = ["a.pdf", "b.pdf", "c.pdf", "d.pdf"];
  assert.equal(newSessionScope({ ...SUBJECT, picked }, "fr").title, "a.pdf et 3 autres");
  assert.equal(newSessionScope({ ...SUBJECT, picked }, "en").title, "a.pdf + 3 more");
  for (const locale of NON_ENGLISH) assert.doesNotMatch(joinedTitle(picked, locale), /\bmore\b/, locale);
  // Two files stay joined with "+" in every language.
  assert.equal(joinedTitle(["a.pdf", "b.pdf"], "fr"), "a.pdf + b.pdf");
});

test("regression (fr): the title language is the subject's, not only the UI locale", () => {
  // The server's resolved language wins, even in an English UI.
  assert.equal(titleLanguage({ contentLanguage: "fr", uiLocale: "en" }), "fr");
  // Without the server (an older one), the subject's own French text decides.
  assert.equal(
    titleLanguage({ contentLanguage: null, texts: ["Optique", "La réfraction de la lumière dans les milieux transparents et les lentilles minces"], uiLocale: "en" }),
    "fr",
  );
  // Nothing to go on: the UI locale.
  assert.equal(titleLanguage({ texts: ["Optique"], uiLocale: "de" }), "de");
  // A language the app has no UI strings for falls through.
  assert.equal(titleLanguage({ contentLanguage: "nl", uiLocale: "es" }), "es");
});

test('regression (fr): a "Practice my mistakes" round the server titled in French keeps its title', () => {
  const t = (k: string) => `T(${k})`;
  const fr = { id: "s", title: "Revoir mes erreurs · Biologie, Chimie", mistakesPractice: true, activities: [{ id: "a", type: "mcq", title: "Questions ratées" }] };
  const out = localizePracticeSession(fr as never, t) as unknown as typeof fr;
  assert.equal(out.title, "Revoir mes erreurs · Biologie, Chimie");
  assert.equal(out.activities[0].title, "Questions ratées");
  // An older English round is still put in the UI language.
  const en = { ...fr, title: "Practice my mistakes · Biology", activities: [{ id: "a", type: "mcq", title: "Questions you got wrong" }] };
  const old = localizePracticeSession(en as never, t) as unknown as typeof fr;
  assert.equal(old.title, "T(mistakes.sessionTitle) · Biology");
  assert.equal(old.activities[0].title, "T(mistakes.actMcq)");
});
