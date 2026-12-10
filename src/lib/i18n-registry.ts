/**
 * The translation registry, without React, so node tests can load every
 * file under src/lib/i18n/ (they import registerTranslations from here) and
 * check each key has every fully supported UI locale. `i18n.tsx` seeds it
 * with the base dictionaries and reads from it.
 */

/** Every locale the app offers in Settings. */
export const UI_LOCALES = {
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  zh: "中文（简体）",
  hi: "हिन्दी",
  tl: "Filipino",
  ja: "日本語",
  ko: "한국어",
  pt: "Português",
  it: "Italiano",
  ar: "العربية",
  ru: "Русский",
  vi: "Tiếng Việt",
  id: "Bahasa Indonesia",
  tr: "Türkçe",
} as const;

export type Locale = keyof typeof UI_LOCALES;

/** Locales whose every key is translated (the others fall back to English). */
export const FULLY_SUPPORTED_LOCALES = ["en", "es", "fr", "de", "zh", "hi", "tl"] as const satisfies readonly Locale[];

export type Dictionary = Record<string, string>;

export interface Registration {
  english: Dictionary;
  translations: Partial<Record<Locale, Dictionary>>;
}

export const enStore: Dictionary = {};
export const localeStores: Partial<Record<Locale, Dictionary>> = {};
/** Every registerTranslations call, in order (read by the coverage test). */
export const registrations: Registration[] = [];

/**
 * Registers a feature area's strings. `english` maps key → English source
 * text; `translations` maps locale → key → translated text. Call at module
 * scope in a file under src/lib/i18n/ and import it for side effect from the
 * components that use the keys.
 */
export function registerTranslations(
  english: Dictionary,
  translations: Partial<Record<Locale, Dictionary>>,
): void {
  registrations.push({ english, translations });
  Object.assign(enStore, english);
  for (const [code, dict] of Object.entries(translations)) {
    if (!dict) continue;
    const store = (localeStores[code as Locale] ??= {});
    Object.assign(store, dict);
  }
}

/** The text for `key` in `locale`, else English, else the key itself. */
export function translate(locale: Locale, key: string): string {
  return localeStores[locale]?.[key] ?? enStore[key] ?? key;
}
