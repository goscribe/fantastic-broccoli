import { test } from "node:test";
import assert from "node:assert/strict";
import { afterFirstPaint, canConnectCalendar, examCountdown, IDLE_FALLBACK_MS, IDLE_TIMEOUT_MS, refreshPollInterval, type PaintScheduler } from "./deferred-load";

/** A browser clock driven by hand: frames, timeouts and idle callbacks run only when the test says so. */
function fakeBrowser(withIdle = true) {
  const log: string[] = [];
  const frames: Array<() => void> = [];
  const timeouts: Array<{ cb: () => void; ms: number; id: number }> = [];
  const idles: Array<{ cb: () => void; timeout?: number; id: number }> = [];
  let next = 1;
  const env: PaintScheduler = {
    requestAnimationFrame: (cb) => (frames.push(cb), next++),
    cancelAnimationFrame: () => frames.splice(0),
    setTimeout: (cb, ms) => {
      const id = next++;
      timeouts.push({ cb, ms, id });
      return id;
    },
    clearTimeout: (id) => {
      const i = timeouts.findIndex((t) => t.id === id);
      if (i >= 0) timeouts.splice(i, 1);
    },
    ...(withIdle
      ? {
          requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => {
            const id = next++;
            idles.push({ cb, timeout: opts?.timeout, id });
            return id;
          },
          cancelIdleCallback: () => idles.splice(0),
        }
      : {}),
  };
  return {
    env,
    log,
    paint: () => frames.splice(0).forEach((f) => f()),
    tick: () => timeouts.splice(0).forEach((t) => t.cb()),
    idle: () => idles.splice(0).forEach((i) => i.cb()),
    idles,
    timeouts,
  };
}

test("afterFirstPaint: nothing before the paint, nothing before idle, then once", () => {
  const b = fakeBrowser();
  let runs = 0;
  afterFirstPaint(() => runs++, b.env);
  assert.equal(runs, 0, "not on mount");
  b.tick();
  b.idle();
  assert.equal(runs, 0, "not before the first frame");
  b.paint();
  assert.equal(runs, 0, "not in the frame itself");
  b.tick();
  assert.equal(runs, 0, "waits for idle");
  assert.equal(b.idles[0]?.timeout, IDLE_TIMEOUT_MS);
  b.idle();
  assert.equal(runs, 1);
  b.paint();
  b.tick();
  b.idle();
  assert.equal(runs, 1, "only once");
});

test("afterFirstPaint: without requestIdleCallback, a short timeout after the paint", () => {
  const b = fakeBrowser(false);
  let runs = 0;
  afterFirstPaint(() => runs++, b.env);
  b.paint();
  b.tick();
  assert.equal(runs, 0);
  assert.equal(b.timeouts[0]?.ms, IDLE_FALLBACK_MS);
  b.tick();
  assert.equal(runs, 1);
});

test("afterFirstPaint: unmounting before it runs cancels it", () => {
  const b = fakeBrowser();
  let runs = 0;
  const cancel = afterFirstPaint(() => runs++, b.env);
  b.paint();
  b.tick();
  cancel();
  b.idle();
  b.tick();
  assert.equal(runs, 0);
});

test("refreshPollInterval: polls a few times while the plan is rebuilt, then stops", () => {
  assert.equal(refreshPollInterval(true, 1), 4000);
  assert.equal(refreshPollInterval(true, 3), 4000);
  assert.equal(refreshPollInterval(true, 4), false);
  assert.equal(refreshPollInterval(false, 1), false);
  assert.equal(refreshPollInterval(undefined, 1), false);
});

test("examCountdown: from home.summary's nextExam, none for a past or missing exam", () => {
  const t = (k: string) => ({ "ep.home.countdown": "{exam} in {n} days", "ep.home.countdownTomorrow": "{exam} is tomorrow" })[k] ?? k;
  assert.equal(examCountdown({ title: "Biology Paper 1", daysLeft: 5 }, t), "Biology Paper 1 in 5 days");
  assert.equal(examCountdown({ title: "Biology Paper 1", daysLeft: 1 }, t), "Biology Paper 1 is tomorrow");
  assert.equal(examCountdown({ title: "x", daysLeft: 0 }, t), null);
  assert.equal(examCountdown(null, t), null);
  assert.equal(examCountdown(undefined, t), null);
});

test("canConnectCalendar: only when the server offers it and nothing is connected", () => {
  assert.equal(canConnectCalendar({ connected: false, canConnect: true }), true);
  assert.equal(canConnectCalendar({ connected: false, canConnect: false }), false);
  // An older server that does not say: hidden (Google has not verified the app).
  assert.equal(canConnectCalendar({ connected: false }), false);
  assert.equal(canConnectCalendar({ connected: true, canConnect: true }), false);
  assert.equal(canConnectCalendar(undefined), false);
});
