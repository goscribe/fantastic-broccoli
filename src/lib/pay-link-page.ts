/**
 * The public /pay/<token> page ("Ask a parent to pay"): which language it is
 * shown in, and what it says for each state of the link. No React, so node
 * tests can load it (pay-link-page.test.ts).
 *
 * Language: the payer is usually not a Scribe user and has never set one, so
 * the page follows their browser (navigator.languages) among the fully
 * translated locales, unless the link carries `?lang=` or they picked one on
 * the page's switcher (remembered on that device, for this page only: it never
 * touches the app's own `scribe.locale`, so a student previewing their link
 * does not change their app's language).
 */
import { FULLY_SUPPORTED_LOCALES, type Locale } from "./i18n-registry";

export type PayLocale = (typeof FULLY_SUPPORTED_LOCALES)[number];

export const PAY_LOCALES: readonly PayLocale[] = FULLY_SUPPORTED_LOCALES;

/** localStorage key of the language picked on the pay page's switcher. */
export const PAY_LOCALE_KEY = "scribe.pay.locale";

const isPayLocale = (code: string | null | undefined): code is PayLocale =>
  !!code && (PAY_LOCALES as readonly string[]).includes(code);

/** "fr-CA" → "fr", "zh-Hant-TW" → "zh", "fil-PH" → "tl" (Filipino's code in browsers). */
export function baseLanguage(tag: string): string {
  const base = tag.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return base === "fil" ? "tl" : base;
}

/** The first of the browser's languages the page is translated into; English otherwise. */
export function browserPayLocale(languages: readonly string[] | null | undefined): PayLocale {
  for (const tag of languages ?? []) {
    const base = baseLanguage(tag);
    if (isPayLocale(base)) return base;
  }
  return "en";
}

/** `?lang=` from the link, then the switcher's saved choice, then the browser. */
export function pickPayLocale(input: {
  query?: string | null;
  saved?: string | null;
  languages?: readonly string[] | null;
}): PayLocale {
  const query = input.query ? baseLanguage(input.query) : null;
  if (isPayLocale(query)) return query;
  if (isPayLocale(input.saved)) return input.saved;
  return browserPayLocale(input.languages);
}

/** The switcher's labels: each language in its own name. */
export function payLocaleOptions(names: Record<Locale, string>): { code: PayLocale; label: string }[] {
  return PAY_LOCALES.map((code) => ({ code, label: names[code] }));
}

export type PayLinkStatus = "open" | "paid" | "expired" | "unavailable";
export type PayLinkReason = "sorted" | "replaced" | "off_sale" | "account";

export interface PayNotice {
  pose: "sleep" | "think" | "trophy" | "cheer";
  title: string;
  body: string;
  /** Use the "{name}" variant of `body` (the student's first name is known). */
  named: boolean;
}

/**
 * What the page says when there is nothing to pay; null when the pay form
 * shows. "Already sorted" (the student got the plan another way) is said
 * plainly and positively: nothing to pay, nothing was charged.
 * `reason` is null from servers older than the field: those read as before.
 */
export function payNotice(view: { status: PayLinkStatus; reason?: PayLinkReason | null; firstName: string | null } | null): PayNotice | null {
  if (!view) return { pose: "sleep", title: "pay.notFoundTitle", body: "pay.notFoundBody", named: false };
  const named = !!view.firstName;
  if (view.status === "paid") {
    return { pose: "trophy", title: "pay.paidTitle", body: named ? "pay.paidBodyNamed" : "pay.paidBody", named };
  }
  if (view.status === "unavailable" && view.reason === "sorted") {
    return { pose: "cheer", title: "pay.sortedTitle", body: named ? "pay.sortedBodyNamed" : "pay.sortedBody", named };
  }
  if (view.status === "expired") return { pose: "sleep", title: "pay.expiredTitle", body: "pay.expiredBody", named: false };
  if (view.status === "unavailable") {
    return { pose: "think", title: "pay.unavailableTitle", body: view.reason === "replaced" ? "pay.replacedBody" : "pay.unavailableBody", named: false };
  }
  if (view.status === "open") return null;
  // A status this app does not know yet (a newer server): never offer to pay.
  return { pose: "think", title: "pay.unavailableTitle", body: "pay.unavailableBody", named: false };
}
