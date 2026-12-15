import { expect, test, type Page } from "@playwright/test";
import { pinPage, settle } from "../pin";

/**
 * "Ask a parent to pay" at 390px and 1440px against the mock API: the
 * parent-facing /pay/<token> page (a pass to pay for, and "already sorted"),
 * the same page in French from the browser's language, and the student's
 * share step with its QR code. Baselines live in __screenshots__; re-record
 * on CI (ci.yml with update_snapshots) after an intended change.
 */

const WIDTHS = [390, 1440] as const;

async function open(page: Page, route: string, width: number, ready: string) {
  await page.setViewportSize({ width, height: 900 });
  await pinPage(page, { hideRating: true });
  await page.goto(route, { waitUntil: "networkidle" });
  await page.locator(ready).first().waitFor();
  await settle(page);
}

for (const width of WIDTHS) {
  test(`pay page: a pass to pay for @ ${width}px`, async ({ page }) => {
    await open(page, "/pay/demo-pass", width, "text=Maya is asking you to pay for Scribe");
    await expect(page).toHaveScreenshot(`pay-open-${width}.png`, { fullPage: true });
  });

  test(`pay page: already sorted @ ${width}px`, async ({ page }) => {
    await open(page, "/pay/demo-sorted", width, "text=Already sorted");
    await expect(page).toHaveScreenshot(`pay-sorted-${width}.png`, { fullPage: true });
  });

  test(`ask a parent: share step with QR @ ${width}px`, async ({ page }) => {
    await open(page, "/design/ask-parent?step=qr", width, "#ask-parent-qr svg");
    await expect(page.getByRole("dialog")).toHaveScreenshot(`ask-parent-qr-${width}.png`);
  });
}

test("pay page follows the browser's language and has a switcher", async ({ browser }) => {
  const context = await browser.newContext({ locale: "fr-FR", viewport: { width: 390, height: 900 } });
  const page = await context.newPage();
  try {
    await open(page, "/pay/demo-open", 390, "text=Maya");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Maya");
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText("is asking you");
    await expect(page.locator("select")).toHaveValue("fr");
    await page.locator("select").selectOption("de");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText("is asking you");
  } finally {
    await context.close();
  }
});
