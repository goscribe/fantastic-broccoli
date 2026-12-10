import { test } from "node:test";
import assert from "node:assert/strict";

import { detectContentLanguage } from "./content-language";
import { recognitionLang } from "./voice-scribe";

// Synthetic study text, one per language.
const SAMPLES: Record<string, string> = {
  en: "Explain why the rate of photosynthesis increases when the light intensity is higher.",
  fr: "Explique pourquoi la vitesse de la photosynthèse augmente quand la lumière est plus forte.",
  es: "Explica por qué la velocidad de la fotosíntesis aumenta cuando hay más luz sobre la hoja.",
  de: "Erkläre, warum die Photosynthese schneller wird, wenn die Lichtstärke höher ist und es warm ist.",
  tl: "Ipaliwanag kung bakit bumibilis ang fotosintesis kapag mas malakas ang liwanag sa mga dahon.",
  zh: "请解释为什么光照强度增加时光合作用的速率会提高。",
  hi: "समझाओ कि प्रकाश की तीव्रता बढ़ने पर प्रकाश संश्लेषण की दर क्यों बढ़ती है।",
  ar: "اشرح لماذا يزداد معدل التمثيل الضوئي عندما تزداد شدة الضوء.",
  ja: "光の強さが増すと光合成の速さが上がる理由を説明しなさい。",
};

for (const [code, text] of Object.entries(SAMPLES)) {
  test(`detectContentLanguage reads ${code}`, () => {
    assert.equal(detectContentLanguage(text), code);
  });
}

test("detectContentLanguage abstains on formulas, numbers and short options", () => {
  for (const text of ["$x^2 + 3x = 10$", "H2O + CO2 → C6H12O6 + O2", "12.5 km/h", "Paris", "True", "x = 4", ""]) {
    assert.equal(detectContentLanguage(text), null, text);
  }
});

test("LaTeX-heavy French maths is still French", () => {
  assert.equal(detectContentLanguage("Calcule la dérivée de $f(x) = 3x^2 + 2x - 5$ puis trouve pour quelle valeur de $x$ elle est nulle."), "fr");
});

test("recognitionLang: the question's language beats the UI locale (French notes, English UI)", () => {
  assert.equal(recognitionLang("en", ["en-GB", "fr-FR"], SAMPLES.fr), "fr-FR");
  assert.equal(recognitionLang("en", ["en-GB"], SAMPLES.fr), "fr");
  assert.equal(recognitionLang("en", ["en-US"], SAMPLES.zh), "zh");
});

test("recognitionLang: unclear or same-language questions keep the UI locale", () => {
  assert.equal(recognitionLang("en", ["en-GB"], "$x^2 = 4$"), "en-GB");
  assert.equal(recognitionLang("fr", ["fr-CA"], SAMPLES.fr), "fr-CA");
  assert.equal(recognitionLang("es", [], ""), "es");
});

test("recognitionLang: a Spanish question in a Spanish course for a French speaker is heard in Spanish", () => {
  assert.equal(recognitionLang("fr", ["fr-FR", "es-ES"], "¿Qué te gusta hacer los fines de semana con tus amigos y tu familia?"), "es-ES");
});
