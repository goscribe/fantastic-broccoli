import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

/**
 * Makes a page render the same on every machine: no network beyond the app
 * and the mock API, a fixed clock, the committed Inter subset instead of
 * whatever fonts the OS or Google Fonts serve, and no animation.
 */

const FONT_DIR = path.join(__dirname, "fonts");
const WEIGHTS: [string, number][] = [["Regular", 400], ["Medium", 500], ["SemiBold", 600], ["Bold", 700], ["ExtraBold", 800]];

let fontCss: string | null = null;
function pinnedFontCss(): string {
  if (fontCss) return fontCss;
  const faces = WEIGHTS.map(([name, weight]) => {
    const b64 = readFileSync(path.join(FONT_DIR, `Inter-${name}.woff2`)).toString("base64");
    return `@font-face{font-family:"PinnedInter";font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${b64}) format("woff2");}`;
  }).join("");
  fontCss =
    faces +
    // Everything but KaTeX (its fonts come from the pinned katex package) uses the pinned face.
    `:root,body,body *:not(.katex):not(.katex *){font-family:"PinnedInter",sans-serif !important;}` +
    `*,*::before,*::after{animation-duration:0s !important;animation-delay:0s !important;transition:none !important;caret-color:transparent !important;}` +
    // Scrollbars differ by OS theme.
    `*{scrollbar-width:none !important;}*::-webkit-scrollbar{display:none !important;}` +
    // Next's dev-tools badge.
    `nextjs-portal{display:none !important;}`;
  return fontCss;
}

export const FIXED_NOW = new Date("2026-03-04T10:00:00Z");

export interface PinOptions {
  /** Hosts the page may reach besides itself (the mock API). */
  allow?: RegExp;
  /** Snooze the monthly rating card (visual runs); the overflow audit keeps it. */
  hideRating?: boolean;
}

export async function pinPage(page: Page, opts: PinOptions = {}): Promise<void> {
  const allow = opts.allow ?? /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (allow.test(url) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    return route.abort("blockedbyclient");
  });
  await page.clock.setFixedTime(FIXED_NOW);
  await page.addInitScript(
    ({ hideRating }) => {
      try {
        localStorage.setItem("scribe.tour.v2", "seen");
        if (hideRating) localStorage.setItem("scribe-rating-snoozed-until", String(Date.now() + 864e9));
      } catch {}
    },
    { hideRating: !!opts.hideRating },
  );
}

/** After navigation: pinned fonts and no motion, lazy images loaded, fonts ready. */
export async function settle(page: Page): Promise<void> {
  await page.addStyleTag({ content: pinnedFontCss() });
  // Lazy images only load near the viewport: walk every scroller to the end and back.
  await page.evaluate(async () => {
    const scrollers = [document.scrollingElement!, ...Array.from(document.querySelectorAll<HTMLElement>("*")).filter((el) => {
      const s = getComputedStyle(el);
      return /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 4;
    })];
    for (const s of scrollers) {
      for (let y = 0; y <= s.scrollHeight; y += Math.max(200, s.clientHeight / 2)) {
        s.scrollTop = y;
        await new Promise((r) => setTimeout(r, 30));
      }
      s.scrollTop = 0;
    }
    document.querySelectorAll("img").forEach((img) => img.setAttribute("loading", "eager"));
    await Promise.all(
      Array.from(document.images).map((img) =>
        img.complete ? null : new Promise((r) => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); }),
      ),
    );
    await document.fonts.ready;
  });
  await page.waitForTimeout(300);
}
