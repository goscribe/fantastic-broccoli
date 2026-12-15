import { expect, test, type Locator, type Page } from "@playwright/test";
import { pinPage, settle } from "../pin";

/**
 * Visual regression for every graphic surface on /design/graphics-gallery:
 * marks (tick / part / cross / not marked), score rings at 0%, part and 100%,
 * result cards, worksheet and long-answer mark schemes (incl. long labels),
 * progress dots, charts, the radar, question figures (built-in diagrams, a
 * graph and a sketch from spec, an SVG figure with KaTeX and a table, the
 * diagrams the figure pass draws for worksheet questions), the cat poses and
 * the illustrations, at 390px and 1440px.
 *
 * Baselines live in __screenshots__ next to this file. After an intended
 * change: `npm run test:visual -- --update-snapshots`, look at every changed
 * PNG, and commit them with the change.
 */

const GALLERY = "/design/graphics-gallery";
const WIDTHS = [390, 1440] as const;

const HEIGHT = 900;

async function openGallery(page: Page, width: number) {
  await page.setViewportSize({ width, height: HEIGHT });
  await pinPage(page, { hideRating: true });
  await page.goto(GALLERY, { waitUntil: "networkidle" });
  await page.locator("[data-gallery-ready]").waitFor();
  await settle(page);
  // Sandboxed figure frames paint after their (blocked) CDN scripts give up.
  for (const frame of page.frames().filter((f) => f !== page.mainFrame())) {
    await frame.waitForLoadState("load").catch(() => {});
  }
  await page.waitForTimeout(500);
}

/**
 * A figure frame is a sandboxed (cross-origin) iframe: the browser draws it a
 * moment after it scrolls into view, so a screenshot taken straight away can
 * show an empty frame. Wait until each frame in the block has drawn once on
 * screen (or 1.5s, for a frame that stays off screen).
 *
 * A block taller than the window is captured by resizing the page for the
 * shot, and a frame is redrawn while that happens (it came out blank, or
 * collapsed to its smallest height, in some shots): make the window tall
 * enough for such a block first.
 */
async function figuresDrawn(page: Page, block: Locator, width: number) {
  const frames = await block.locator("iframe").elementHandles();
  const box = frames.length > 0 ? await block.boundingBox() : null;
  const height = box && box.height > HEIGHT ? Math.ceil(box.height) + 100 : HEIGHT;
  if (page.viewportSize()?.height !== height) await page.setViewportSize({ width, height });
  await block.scrollIntoViewIfNeeded();
  for (const handle of frames) {
    const frame = await handle.contentFrame();
    await frame
      ?.evaluate(() => new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done(null)));
        setTimeout(() => done(null), 1500);
      }))
      .catch(() => {});
  }
}

async function blockIds(page: Page): Promise<string[]> {
  return page.locator("[data-gfx]").evaluateAll((els) => els.map((el) => el.getAttribute("data-gfx")!));
}

for (const width of WIDTHS) {
  test(`graphics gallery @ ${width}px`, async ({ page }) => {
    await openGallery(page, width);
    const ids = await blockIds(page);
    expect(ids.length).toBeGreaterThan(15);
    for (const id of ids) {
      const block = page.locator(`[data-gfx="${id}"]`);
      await figuresDrawn(page, block, width);
      await expect.soft(block).toHaveScreenshot(`${id}-${width}.png`);
    }
  });
}

test("dark system theme leaves the marks as they are (the new UI is light only)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openGallery(page, 390);
  await expect(page.locator('[data-gfx="mark-icons"]')).toHaveScreenshot("mark-icons-390.png");
});

/**
 * The same mark invariants as lib/mark-display.test.ts, checked on what the
 * browser actually paints: a tick is always on green, a cross on red, a part
 * mark on amber, and the glyph matches the tone.
 */
test("painted marks: tick on green, cross on red, part on amber", async ({ page }) => {
  await openGallery(page, 1440);
  const marks = await page.locator("[data-mark-tone]").evaluateAll((els) => {
    // Computed colours may be oklch(); let the canvas turn them into sRGB.
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    return els.map((el) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = getComputedStyle(el).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return { tone: el.getAttribute("data-mark-tone"), icon: el.getAttribute("data-mark-icon"), rgb: [r, g, b], text: el.closest("[data-gfx]")?.getAttribute("data-gfx") };
    });
  });
  expect(marks.length).toBeGreaterThan(20);
  const hue = ([r, g, b]: number[]) => {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max === min) return -1;
    const d = max - min;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  for (const m of marks) {
    const h = hue(m.rgb);
    const where = `${m.text}: ${m.tone} ${m.icon} rgb(${m.rgb})`;
    if (m.tone === "correct") { expect(m.icon, where).toBe("check"); expect(h > 90 && h < 180, where).toBe(true); }
    if (m.tone === "wrong") { expect(m.icon, where).toBe("cross"); expect(h > 330 || h < 15, where).toBe(true); }
    if (m.tone === "partial") { expect(m.icon, where).toBe("partial"); expect(h > 25 && h < 55, where).toBe(true); }
    if (m.tone === "unanswered") expect(m.icon, where).toBe("none");
  }
});

test("part scores are coloured by their tone and read marks/total", async ({ page }) => {
  await openGallery(page, 1440);
  const scores = await page.locator("[data-part-score]").evaluateAll((els) => els.map((el) => ({ tone: el.getAttribute("data-part-score"), text: el.textContent?.trim() })));
  expect(scores).toEqual([
    { tone: "correct", text: "3/3" },
    { tone: "partial", text: "2/4" },
    { tone: "wrong", text: "0/2" },
    { tone: "partial", text: "1/2" },
  ]);
});
