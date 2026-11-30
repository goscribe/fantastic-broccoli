import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ConjugationTable } from "@/types";
import { accentKeys, checkCell, insertAtCaret, markTableLocally } from "./language-answer";

const COMER: ConjugationTable = {
  verb: "comer",
  tense: "present",
  language: "es",
  rows: [
    { pronoun: "yo", answer: "como", given: true },
    { pronoun: "tú", answer: "comes" },
    { pronoun: "él/ella/usted", answer: "come" },
    { pronoun: "nosotros/nosotras", answer: "comemos", given: true },
    { pronoun: "vosotros/vosotras", answer: "coméis", optional: true },
    { pronoun: "ellos/ellas/ustedes", answer: "comen" },
  ],
};

describe("conjugation table, local marking", () => {
  it("marks each blank, accepts accents with a flag, skips optional vosotros", () => {
    const r = markTableLocally(COMER, { "tú": "comes", "él/ella/usted": "comé", "ellos/ellas/ustedes": "comin" });
    assert.equal(r.total, 3);
    assert.equal(r.achieved, 2);
    assert.equal(r.cells.find((c) => c.pronoun === "él/ella/usted")!.note, "Watch the accent: come");
    assert.equal(r.cells.find((c) => c.pronoun.startsWith("vosotros"))!.verdict, "skipped");
  });

  it("checks vosotros when filled in, without counting it", () => {
    const r = markTableLocally(COMER, { "tú": "comes", "él/ella/usted": "come", "vosotros/vosotras": "comeis", "ellos/ellas/ustedes": "comen" });
    assert.equal(r.achieved, 3);
    assert.equal(r.cells.find((c) => c.pronoun.startsWith("vosotros"))!.verdict, "accent");
  });

  it("cells: pronoun typed in, alternatives, wrong", () => {
    assert.equal(checkCell("tú comes", "comes").verdict, "exact");
    assert.equal(checkCell("fährst", "fährst").verdict, "exact");
    assert.equal(checkCell("fahrst", "fährst").verdict, "accent");
    assert.equal(checkCell("vous êtes", "êtes").verdict, "exact");
    assert.equal(checkCell("comí", "comía", ["comí"]).verdict, "exact");
    assert.equal(checkCell("", "come").verdict, "wrong");
  });

  it("accent helper keys per language", () => {
    assert.deepEqual(accentKeys("es").slice(0, 7), ["á", "é", "í", "ó", "ú", "ñ", "ü"]);
    assert.deepEqual(accentKeys("de"), ["ä", "ö", "ü", "ß"]);
    assert.deepEqual(accentKeys("fr", "é è"), ["é", "è"]);
    assert.deepEqual(accentKeys("ja"), []);
    assert.deepEqual(insertAtCaret("habla", 5, 5, "s"), { value: "hablas", caret: 6 });
    assert.deepEqual(insertAtCaret("esta", 3, 4, "á"), { value: "está", caret: 4 });
  });
});
