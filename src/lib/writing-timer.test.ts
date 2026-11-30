import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatClock, isTimeUp, lengthBand, newTimer, pauseTimer, remainingSeconds, restoreTimer, startTimer, timerPhase, timingOnSubmit } from "./writing-timer";

describe("writing timer", () => {
  it("waits for the student to start it", () => {
    const t = newTimer(10);
    assert.equal(timerPhase(t, 0), "ready");
    assert.equal(remainingSeconds(t, 999_999), 600);
    assert.equal(timingOnSubmit(t, 0), undefined);
  });

  it("counts down while running and holds while paused", () => {
    let t = startTimer(newTimer(10), 1_000);
    assert.equal(remainingSeconds(t, 61_000), 540);
    t = pauseTimer(t, 61_000);
    assert.equal(timerPhase(t, 500_000), "paused");
    assert.equal(remainingSeconds(t, 500_000), 540);
    t = startTimer(t, 500_000);
    assert.equal(remainingSeconds(t, 530_000), 510);
    assert.equal(timerPhase(t, 530_000), "running");
  });

  it("says time's up at zero, locks nothing and keeps counting", () => {
    let t = startTimer(newTimer(5), 0);
    assert.equal(isTimeUp(t, 299_000), false);
    assert.equal(isTimeUp(t, 300_000), true);
    assert.equal(timerPhase(t, 300_000), "up");
    assert.equal(remainingSeconds(t, 400_000), 0);
    // Still running: submitting later records that it overran.
    assert.deepEqual(timingOnSubmit(t, 330_000), { limitSeconds: 300, elapsedSeconds: 330, finishedOnTime: false });
    t = pauseTimer(t, 330_000);
    assert.equal(timerPhase(t, 400_000), "up");
  });

  it("records finishing on time", () => {
    const t = startTimer(newTimer(10), 0);
    assert.deepEqual(timingOnSubmit(t, 420_000), { limitSeconds: 600, elapsedSeconds: 420, finishedOnTime: true });
  });

  it("restores a saved timer as paused", () => {
    const saved = pauseTimer(startTimer(newTimer(8), 0), 120_000);
    const back = restoreTimer(JSON.parse(JSON.stringify({ ...saved, runningSince: 5 })), 8);
    assert.equal(timerPhase(back, 10_000_000), "paused");
    assert.equal(remainingSeconds(back, 10_000_000), 360);
    assert.equal(timerPhase(restoreTimer(null, 8), 0), "ready");
  });

  it("formats the clock and the length band", () => {
    assert.equal(formatClock(545), "9:05");
    assert.equal(formatClock(0), "0:00");
    assert.equal(lengthBand(40, 50, 120), "under");
    assert.equal(lengthBand(80, 50, 120), "in");
    assert.equal(lengthBand(130, 50, 120), "over");
    assert.equal(lengthBand(10), null);
  });
});
