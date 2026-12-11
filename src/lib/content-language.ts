/**
 * Which language a piece of on-screen study text is in, cheaply and
 * conservatively: scripts decide zh/ja/ko/ar/hi/ru, stopwords decide the
 * Latin-script languages. Formulas, LaTeX, numbers and short labels are
 * ignored, and anything short or unclear returns null (callers then keep
 * the UI locale). Used so voice answers are recognised in the language the
 * question is written in (French notes with an English UI), not only the
 * UI language.
 */

import { UI_LOCALES, type Locale } from "./i18n-registry";

const STOPWORDS: Record<string, string[]> = {
  en: "the and is are of to that it with for this you what which was were be by on as an or not from have has how why when does do can will would should these those their there they its into than then".split(" "),
  fr: "le la les des du et est une pour avec dans je tu nous vous ce cette pas très mais sont qui que quel quelle sur au aux par il elle ils elles leur combien pourquoi comment chaque sans plus entre quand où être ont aussi".split(" "),
  es: "el los las del que y es por para con una yo muy pero cómo qué está son se su sus al lo como cuál cuánto porque también cada sin más entre cuando donde ser hay sobre este esta".split(" "),
  de: "der die das und ist nicht ein eine ich du wir sie mit auf für sehr aber sind den dem des zu im von welche wie warum wird werden auch oder nach bei aus einer einen".split(" "),
  it: "il gli della delle dei che è per con io noi voi sono molto ma non nel nella come anche di da alla quale perché questo questa ogni senza più tra quando dove cosa".split(" "),
  pt: "os do da dos das que é para com um eu você nós não muito mas são está em no na ao como qual porque também seu sua pelo pela".split(" "),
  tl: "ang ng mga sa na ay at ito si ni kung hindi para siya sila kami tayo ano bakit paano kapag rin din lamang lang dahil mula nang".split(" "),
  id: "yang dan di ini itu dengan untuk dari tidak adalah dalam akan pada juga ke atau bisa ada mereka kami kita apa mengapa bagaimana karena".split(" "),
  vi: "và của là có không những các được cho với trong một này người để khi đã sẽ thì như tại sao nào gì".split(" "),
};

const shared = new Set(
  Object.values(STOPWORDS).flat().filter((w) => Object.values(STOPWORDS).filter((ws) => ws.includes(w)).length > 1),
);
const STOPSETS = Object.fromEntries(
  Object.entries(STOPWORDS).map(([l, ws]) => [l, new Set(ws.filter((w) => !shared.has(w)))]),
);

const NON_PROSE =
  /\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|`[^`]*`|https?:\/\/\S+|\S*\d\S*|\b[A-Z]{1,2}\b/g;

function scriptOf(ch: string): string | null {
  const o = ch.codePointAt(0) ?? 0;
  if ((o >= 0x0600 && o <= 0x06ff) || (o >= 0x0750 && o <= 0x077f)) return "ar";
  if (o >= 0x0900 && o <= 0x097f) return "hi";
  if (o >= 0xac00 && o <= 0xd7af) return "ko";
  if (o >= 0x3040 && o <= 0x30ff) return "ja";
  if ((o >= 0x4e00 && o <= 0x9fff) || (o >= 0x3400 && o <= 0x4dbf)) return "zh";
  if (o >= 0x0400 && o <= 0x04ff) return "ru";
  if (/\p{L}/u.test(ch)) return "latin";
  return null;
}

/**
 * The language of a title the app writes itself ("Optique : tous les
 * thèmes"), mirroring the server's resolveOutputLanguage: the subject's
 * resolved language from the server (`workspace.contentLanguage`: its
 * material, what was typed, the app setting), else what its topics and
 * file names are written in, else the UI locale. A language the app has no
 * UI strings for falls through to the next signal.
 */
export function titleLanguage(input: {
  contentLanguage?: string | null;
  texts?: Array<string | null | undefined>;
  uiLocale: string;
}): Locale {
  const asLocale = (v: string | null | undefined): Locale | null => {
    const code = String(v ?? "").trim().toLowerCase().split(/[-_]/)[0];
    return code && Object.prototype.hasOwnProperty.call(UI_LOCALES, code) ? (code as Locale) : null;
  };
  return (
    asLocale(input.contentLanguage) ??
    asLocale(detectContentLanguage((input.texts ?? []).filter(Boolean).join(" . "))) ??
    asLocale(input.uiLocale) ??
    "en"
  );
}

/** ISO 639-1 code of `text`, or null when it is short, mixed or unclear. */
export function detectContentLanguage(text: string, minWords = 5): string | null {
  const prose = (text ?? "").replace(NON_PROSE, " ");
  const counts: Record<string, number> = {};
  for (const ch of prose) {
    const s = scriptOf(ch);
    if (s) counts[s] = (counts[s] ?? 0) + 1;
  }
  const letters = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!letters) return null;
  const [script, n] = Object.entries(counts)
    .filter(([s]) => s !== "latin")
    .sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  if (n >= 4 && n >= 0.3 * letters) {
    // Japanese mixes kanji with kana.
    if (script === "zh" && (counts.ja ?? 0) >= 0.1 * n) return "ja";
    return script;
  }
  const words = prose.toLowerCase().match(/\p{L}+(?:['’]\p{L}+)?/gu) ?? [];
  if (words.length < minWords) return null;
  const scores = Object.entries(STOPSETS)
    .map(([lang, set]) => [lang, words.filter((w) => set.has(w) || set.has(w.split(/['’]/)[0])).length] as const)
    .sort((a, b) => b[1] - a[1]);
  const [best, top] = scores[0];
  const second = scores[1]?.[1] ?? 0;
  if (top < 2 || top < second + 2 || top < 0.15 * words.length) return null;
  return best;
}
