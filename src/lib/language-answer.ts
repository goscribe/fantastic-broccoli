import type { CellMark, ConjugationTable } from "@/types";

/**
 * Language answers in the app: the accent helper row and the local check of
 * a conjugation table (used when the server marker cannot be reached; the
 * server's `src/lib/language-answer.ts` is the authority and follows the
 * same rules: accents accepted but flagged, optional cells not required).
 */

/** The accent helper row per language. */
export const ACCENTS: Record<string, string[]> = {
  es: ["á", "é", "í", "ó", "ú", "ñ", "ü", "¿", "¡"],
  fr: ["é", "è", "ê", "ë", "à", "â", "ç", "î", "ï", "ô", "û", "ù", "œ"],
  de: ["ä", "ö", "ü", "ß"],
  it: ["à", "è", "é", "ì", "ò", "ù"],
  pt: ["á", "â", "ã", "à", "ç", "é", "ê", "í", "ó", "ô", "õ", "ú"],
};

/** Letters for the helper row: the content's own list, else the language's, else none. */
export function accentKeys(language?: string, listed?: string): string[] {
  const fromContent = (listed ?? "").split(/\s+/).filter(Boolean);
  if (fromContent.length) return fromContent;
  return ACCENTS[(language ?? "").toLowerCase()] ?? [];
}

export function normalizeLanguageAnswer(raw: string): string {
  return (raw ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/^[\s.,;:!?¡¿"“”«»()]+|[\s.,;:!?¡¿"“”«»()]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function foldAccents(s: string): string {
  return s.normalize("NFD").replace(/\p{M}+/gu, "").replace(/ß/g, "ss").normalize("NFC");
}

const PRONOUN_PREFIX =
  /^(yo|tú|tu|él|el|ella|usted|nosotros|nosotras|vosotros|vosotras|ellos|ellas|ustedes|je|j'|il|elle|on|nous|vous|ils|elles|ich|du|er|sie|es|wir|ihr|io|lui|lei|noi|voi|loro|eu|ele|ela|você|nós|eles|elas|vocês)\s+/i;

/** One cell: exact, right but for an accent, or wrong. */
export function checkCell(given: string, expected: string, alternatives: string[] = []): { verdict: "exact" | "accent" | "wrong"; note: string } {
  const g = normalizeLanguageAnswer(given).replace(PRONOUN_PREFIX, "");
  if (!g) return { verdict: "wrong", note: "" };
  const forms = [expected, ...alternatives].map((f) => normalizeLanguageAnswer(f).replace(PRONOUN_PREFIX, ""));
  if (forms.includes(g)) return { verdict: "exact", note: "" };
  const i = forms.findIndex((f) => foldAccents(f) === foldAccents(g));
  if (i >= 0) return { verdict: "accent", note: `Watch the accent: ${[expected, ...alternatives][i].trim()}` };
  return { verdict: "wrong", note: "" };
}

/** Marks a table locally, cell by cell (same rules as the server). */
export function markTableLocally(table: ConjugationTable, cells: Record<string, string>): { cells: CellMark[]; achieved: number; total: number } {
  const out: CellMark[] = [];
  let achieved = 0;
  let total = 0;
  for (const row of table.rows) {
    if (row.given) continue;
    const given = (cells[row.pronoun] ?? "").trim();
    if (row.optional && !given) {
      out.push({ pronoun: row.pronoun, given, expected: row.answer, verdict: "skipped", note: "Optional" });
      continue;
    }
    const check = checkCell(given, row.answer, row.alternatives);
    if (!row.optional) {
      total += 1;
      if (check.verdict !== "wrong") achieved += 1;
    }
    out.push({ pronoun: row.pronoun, given, expected: row.answer, verdict: check.verdict, note: check.note });
  }
  return { cells: out, achieved, total };
}

/** Inserts a letter at the caret of an input and returns the new value and caret. */
export function insertAtCaret(value: string, start: number | null, end: number | null, letter: string): { value: string; caret: number } {
  const s = start ?? value.length;
  const e = end ?? s;
  return { value: value.slice(0, s) + letter + value.slice(e), caret: s + letter.length };
}
