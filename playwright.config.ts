import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

/**
 * Visual regression (e2e/visual) and the layout overflow audit (e2e/overflow).
 * Run with `npm run test:visual` / `npm run test:overflow`; CI runs both in the
 * "visual" job (.github/workflows/ci.yml).
 *
 * Determinism: one pinned Chrome build (CHROME_PATH; CI installs Chrome for
 * Testing 153.0.8010.12, the build the baselines were taken with), fonts
 * pinned to the committed Inter subset (e2e/fonts, injected by e2e/pin.ts),
 * UTC, en-GB, reduced motion, animations off, and no network beyond the app
 * and the local mock API.
 */
const APP_PORT = Number(process.env.E2E_APP_PORT ?? 3310);
const MOCK_PORT = Number(process.env.E2E_MOCK_PORT ?? 4610);
const chrome = process.env.CHROME_PATH ?? (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.results",
  snapshotPathTemplate: "{testDir}/{testFileDir}/__screenshots__/{arg}{ext}",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/.report" }]],
  expect: {
    toHaveScreenshot: {
      // Anti-aliasing can move a handful of pixels between runs; a wrong
      // colour, a missing glyph or a clipped ring moves far more than this.
      maxDiffPixelRatio: 0.002,
      threshold: 0.15,
      animations: "disabled",
      caret: "hide",
      scale: "css",
    },
  },
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    browserName: "chromium",
    launchOptions: chrome ? { executablePath: chrome } : {},
    timezoneId: "UTC",
    locale: "en-GB",
    colorScheme: "light",
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: [
    {
      command: `node .agents/skills/testing-scribe-ui/mock-trpc.js`,
      env: { MOCK_PORT: String(MOCK_PORT), RATING: "1" },
      port: MOCK_PORT,
      reuseExistingServer: !process.env.CI,
      stdout: "ignore",
    },
    {
      command: `node node_modules/next/dist/bin/next dev -p ${APP_PORT}`,
      env: {
        NEXT_PUBLIC_API_URL: `http://localhost:${MOCK_PORT}`,
        NEXT_TELEMETRY_DISABLED: "1",
        NEXT_DEV_FS_CACHE: "0",
        TZ: "UTC",
      },
      url: `http://localhost:${APP_PORT}/design`,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
      stdout: "ignore",
    },
  ],
});
