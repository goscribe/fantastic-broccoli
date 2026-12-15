import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { pinPage, settle } from "../pin";
import { detectOverflow, scrollAllToEnd, type Finding } from "./detect";
import { ALLOW, allowed } from "./allowlist";

/**
 * Layout overflow audit: every main route, against the mock API (signed in
 * as the demo student, the monthly rating card showing), at four sizes.
 * Finds sideways page scroll, text clipped by overflow:hidden or a fixed
 * height, scrollers that cannot scroll, text spilling out of its box,
 * controls off the side of the screen, and floating cards over controls.
 *
 * Writes e2e/.overflow-report/{report.json,report.md} with a screenshot per
 * finding, and fails on any finding not in allowlist.ts.
 */

export const ROUTES: string[] = [
  "/",
  "/settings",
  "/library",
  "/planner",
  "/mistakes",
  "/coursework",
  "/courses",
  "/quiz-generator",
  "/grade-calculator",
  "/notes",
  "/pricing",
  "/shop",
  "/new-subject",
  "/workspace/ws-1",
  "/workspace/ws-1/session/ses-1",
  "/landing",
  "/landing/pricing",
  "/login",
  "/signup",
  "/mocks",
  "/mocks?board=ib",
  // "Ask a parent to pay": the parent's page (mock tokens pick the state) and the student's share step.
  "/pay/demo-open",
  "/pay/demo-pass",
  "/pay/demo-sorted",
  "/pay/demo-paid",
  "/design/ask-parent?step=choose",
  "/design/ask-parent?step=qr",
  // Session and onboarding states (static mock screens).
  "/design/question?type=mcq&state=fb",
  "/design/question?type=text&state=fb",
  "/design/complete",
  "/design/quick5",
  "/design/feel",
  "/design/feel?demo=end",
  "/design/session-wait?state=done",
  "/design/onboarding?step=1",
  "/design/onboarding?step=2",
  "/design/loading?step=4",
  "/design/graphics-gallery",
  "/design/coding?view=write&state=fail",
  "/design/coding?view=trace",
  "/design/coding?view=java",
  "/design/coding?view=ask",
  "/design/coding?view=lmc",
  "/design/coding?view=lmc&state=fail",
];

export const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
  { width: 2000, height: 1100 },
];

const OUT = path.join(__dirname, "..", ".overflow-report");
const only = process.env.OVERFLOW_ROUTES?.split(",");

interface Row extends Finding {
  route: string;
  viewport: string;
  where: "top" | "end";
  allowedBy?: string;
  screenshot?: string;
}

const rows: Row[] = [];
const slug = (route: string) => route.replace(/[^a-z0-9]+/gi, "_");


for (const route of only ?? ROUTES) {
  test(`overflow ${route}`, async ({ page }) => {
    const errors: string[] = [];
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await pinPage(page);
      await page.goto(route, { waitUntil: "networkidle" }).catch((e) => errors.push(String(e)));
      await page.waitForTimeout(1200);
      await settle(page);
      const viewport = `${vp.width}x${vp.height}`;
      for (const where of ["top", "end"] as const) {
        if (where === "end") await page.evaluate(scrollAllToEnd);
        await page.waitForTimeout(150);
        // A floating card over a control only matters where scrolling cannot move it clear: at the end.
        const found = await page.evaluate(detectOverflow, { cover: where === "end" });
        for (const f of found) {
          const row: Row = { ...f, route, viewport, where, allowedBy: allowed(route, viewport, f)?.reason };
          if (rows.some((r) => r.route === route && r.viewport === viewport && r.rule === row.rule && r.target === row.target)) continue;
          if (!row.allowedBy) {
            mkdirSync(path.join(OUT, "shots"), { recursive: true });
            const name = `${slug(route)}-${viewport}-${rows.length}.png`;
            const r = f.rect;
            const clip = { x: Math.max(0, r.x - 40), y: Math.max(0, r.y - 40), width: Math.min(vp.width, r.width + 80), height: Math.min(vp.height, r.height + 80) };
            clip.width = Math.max(1, Math.min(clip.width, vp.width - clip.x));
            clip.height = Math.max(1, Math.min(clip.height, vp.height - clip.y));
            await page.evaluate((rect) => {
              const box = document.createElement("div");
              box.id = "__overflow_mark";
              Object.assign(box.style, { position: "fixed", left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px`, outline: "3px solid #ff00ff", zIndex: "2147483647", pointerEvents: "none" });
              document.body.appendChild(box);
            }, r);
            await page.screenshot({ path: path.join(OUT, "shots", name), clip }).catch(() => {});
            await page.evaluate(() => document.getElementById("__overflow_mark")?.remove());
            row.screenshot = `shots/${name}`;
          }
          rows.push(row);
        }
      }
    }
    // One file per route: a failed test restarts the worker, which would lose in-memory rows.
    mkdirSync(path.join(OUT, "rows"), { recursive: true });
    writeFileSync(path.join(OUT, "rows", `${slug(route)}.json`), JSON.stringify(rows.filter((r) => r.route === route)));
    const fresh = rows.filter((r) => r.route === route && !r.allowedBy);
    expect(errors, "navigation").toEqual([]);
    expect(fresh.map((r) => `${r.viewport} ${r.rule}: ${r.target}${r.by ? ` (by ${r.by})` : ""} — ${r.detail}`), `overflow on ${route}`).toEqual([]);
  });
}

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  const rows = (only ?? ROUTES).flatMap((route) => {
    const file = path.join(OUT, "rows", `${slug(route)}.json`);
    return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Row[]) : [];
  });
  writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ routes: only ?? ROUTES, viewports: VIEWPORTS, allowlist: ALLOW, findings: rows }, null, 2));
  const open = rows.filter((r) => !r.allowedBy);
  const md = [
    `# Overflow audit`,
    ``,
    `${(only ?? ROUTES).length} routes × ${VIEWPORTS.length} viewports. ${open.length} open finding(s), ${rows.length - open.length} allow-listed.`,
    ``,
    `| Route | Viewport | Rule | Element | By | Detail | Shot |`,
    `| --- | --- | --- | --- | --- | --- | --- |`,
    ...rows.map((r) => `| ${r.route} | ${r.viewport} | ${r.allowedBy ? `~~${r.rule}~~ (allowed: ${r.allowedBy})` : `**${r.rule}**`} | \`${r.target.replace(/\|/g, "/")}\` | ${r.by ? `\`${r.by.replace(/\|/g, "/")}\`` : ""} | ${r.detail} | ${r.screenshot ? `![](${r.screenshot})` : ""} |`),
  ].join("\n");
  writeFileSync(path.join(OUT, "report.md"), md + "\n");
});
