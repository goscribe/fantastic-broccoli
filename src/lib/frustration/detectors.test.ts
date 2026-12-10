import { afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import {
  DeadClickWatch,
  RageClickDetector,
  SignalThrottle,
  SlowWaitTracker,
  ariaCategory,
  backBounce,
  deadClickCandidate,
  hashMessage,
  isDeadClick,
  looksInteractive,
  measureOverflow,
  pageHorizontalOverflow,
  sampleRate,
  sanitizeErrorMessage,
  selectorHint,
  signalsEnabled,
  waitKind,
  worstOverflow,
  type OverflowBox,
} from "./detectors";
import { ARIA_CATEGORIES, FRUSTRATION_EVENTS } from "./types";

describe("rage clicks", () => {
  test("3 clicks within 1s inside 30px is a rage click, reported once", () => {
    const d = new RageClickDetector();
    assert.equal(d.add({ t: 0, x: 100, y: 100 }), null);
    assert.equal(d.add({ t: 300, x: 110, y: 95 }), null);
    assert.equal(d.add({ t: 600, x: 105, y: 120 }), 3);
    // The burst starts over.
    assert.equal(d.add({ t: 700, x: 100, y: 100 }), null);
  });

  test("clicks spread over more than 1s are not", () => {
    const d = new RageClickDetector();
    d.add({ t: 0, x: 0, y: 0 });
    d.add({ t: 600, x: 0, y: 0 });
    assert.equal(d.add({ t: 1_201, x: 0, y: 0 }), null);
    assert.equal(d.add({ t: 1_500, x: 0, y: 0 }), 3);
  });

  test("clicks far apart are not (fast tapping through a list)", () => {
    const d = new RageClickDetector();
    d.add({ t: 0, x: 0, y: 0 });
    d.add({ t: 100, x: 0, y: 80 });
    assert.equal(d.add({ t: 200, x: 0, y: 160 }), null);
    assert.equal(d.add({ t: 300, x: 31, y: 160 }), null);
    assert.equal(d.add({ t: 400, x: 10, y: 170 }), 3);
  });
});

describe("dead clicks", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  const button = { tag: "button" };
  const ctx = { hasSelection: false, modifier: false };

  test("only things that look interactive are watched", () => {
    assert.ok(looksInteractive(button));
    assert.ok(looksInteractive({ tag: "a", hasHref: true }));
    assert.ok(looksInteractive({ tag: "div", role: "button" }));
    assert.ok(looksInteractive({ tag: "div", cursor: "pointer" }));
    assert.equal(looksInteractive({ tag: "a", hasHref: false }), false);
    assert.equal(looksInteractive({ tag: "p", cursor: "auto" }), false);
  });

  test("disabled targets, text selection, inputs and new-tab links are excluded", () => {
    assert.ok(deadClickCandidate(button, ctx));
    assert.equal(deadClickCandidate({ tag: "button", disabled: true }, ctx), false);
    assert.equal(deadClickCandidate({ tag: "div", role: "button", ariaDisabled: true }, ctx), false);
    assert.equal(deadClickCandidate(button, { hasSelection: true, modifier: false }), false);
    assert.equal(deadClickCandidate(button, { hasSelection: false, modifier: true }), false);
    assert.equal(deadClickCandidate({ tag: "input", cursor: "pointer" }, ctx), false);
    assert.equal(deadClickCandidate({ tag: "label", cursor: "pointer" }, ctx), false);
    assert.equal(deadClickCandidate({ tag: "a", hasHref: true, opensElsewhere: true }, ctx), false);
    assert.equal(deadClickCandidate({ tag: "div", cursor: "pointer", contentEditable: true }, ctx), false);
  });

  test("dead only when no mutation, navigation or request followed", () => {
    assert.ok(isDeadClick({ mutated: false, navigated: false, requested: false }));
    assert.equal(isDeadClick({ mutated: true, navigated: false, requested: false }), false);
    assert.equal(isDeadClick({ mutated: false, navigated: true, requested: false }), false);
    assert.equal(isDeadClick({ mutated: false, navigated: false, requested: true }), false);
  });

  test("the watch reports after 1s of nothing", () => {
    const w = new DeadClickWatch();
    let dead = 0;
    let settled = 0;
    w.start(() => dead++, () => settled++);
    mock.timers.tick(999);
    assert.equal(dead, 0);
    assert.ok(w.pending);
    mock.timers.tick(1);
    assert.equal(dead, 1);
    assert.equal(settled, 1);
    assert.equal(w.pending, false);
  });

  test("a mutation, navigation or request inside the window clears it", () => {
    for (const note of ["noteMutation", "noteNavigation", "noteRequest"] as const) {
      const w = new DeadClickWatch();
      let dead = 0;
      w.start(() => dead++);
      mock.timers.tick(500);
      w[note]();
      mock.timers.tick(600);
      assert.equal(dead, 0, note);
    }
  });

  test("a response after the window doesn't count; a new click cancels the old watch", () => {
    const w = new DeadClickWatch();
    let dead = 0;
    w.start(() => dead++);
    mock.timers.tick(400);
    w.start(() => dead++);
    mock.timers.tick(1_000);
    assert.equal(dead, 1);
    w.noteMutation(); // too late, and harmless
    assert.equal(dead, 1);
  });
});

describe("clipped content", () => {
  const box = (over: Partial<OverflowBox>): OverflowBox => ({
    overflowX: "hidden",
    overflowY: "hidden",
    scrollWidth: 400,
    clientWidth: 400,
    scrollHeight: 600,
    clientHeight: 600,
    hasElementChildren: true,
    ...over,
  });

  test("content cut by more than 24px in a hidden/clip box is measured", () => {
    assert.deepEqual(measureOverflow(box({ scrollHeight: 740 })), { x: 0, y: 140 });
    assert.deepEqual(measureOverflow(box({ overflowX: "clip", scrollWidth: 450 })), { x: 50, y: 0 });
    assert.deepEqual(measureOverflow(box({ scrollWidth: 430, scrollHeight: 700 })), { x: 30, y: 100 });
  });

  test("24px or less, or a box that scrolls, is not clipped", () => {
    assert.equal(measureOverflow(box({ scrollHeight: 624 })), null);
    assert.equal(measureOverflow(box({ overflowY: "auto", scrollHeight: 900 })), null);
    assert.equal(measureOverflow(box({ overflowY: "visible", scrollHeight: 900 })), null);
  });

  test("text truncated on purpose is not clipped", () => {
    assert.equal(measureOverflow(box({ textOverflow: "ellipsis", scrollWidth: 900 })), null);
    assert.equal(measureOverflow(box({ lineClamp: "2", scrollHeight: 900 })), null);
    assert.equal(measureOverflow(box({ whiteSpace: "nowrap", hasElementChildren: false, scrollWidth: 900 })), null);
    assert.deepEqual(measureOverflow(box({ lineClamp: "none", scrollHeight: 900 })), { x: 0, y: 300 });
  });

  test("hidden (zero-size) boxes are skipped", () => {
    assert.equal(measureOverflow(box({ clientHeight: 0, scrollHeight: 300 })), null);
  });

  test("page sideways scroll and the worst box", () => {
    assert.equal(pageHorizontalOverflow(390, 390), 0);
    assert.equal(pageHorizontalOverflow(396, 390), 0);
    assert.equal(pageHorizontalOverflow(430, 390), 40);
    assert.deepEqual(worstOverflow([{ id: 1, x: 0, y: 30 }, { id: 2, x: 50, y: 0 }, { id: 3, x: 10, y: 20 }]), { id: 2, x: 50, y: 0 });
    assert.equal(worstOverflow([]), null);
  });
});

describe("long waits and quick backs", () => {
  test("a wait still on screen after 20s is reported once", () => {
    const t = new SlowWaitTracker();
    assert.deepEqual(t.observe(["a"], 0), []);
    assert.deepEqual(t.observe(["a", "b"], 10_000), []);
    assert.deepEqual(t.observe(["a", "b"], 20_000), [{ key: "a", durationMs: 20_000 }]);
    assert.deepEqual(t.observe(["a", "b"], 40_000), [{ key: "b", durationMs: 30_000 }]);
    assert.deepEqual(t.observe(["a", "b"], 60_000), []);
  });

  test("a wait that leaves the screen starts over", () => {
    const t = new SlowWaitTracker();
    t.observe(["a"], 0);
    t.observe([], 15_000);
    assert.deepEqual(t.observe(["a"], 21_000), []);
    assert.deepEqual(t.observe(["a"], 41_000), [{ key: "a", durationMs: 20_000 }]);
  });

  test("wait kinds are a fixed list", () => {
    assert.equal(waitKind("session"), "session");
    assert.equal(waitKind(null), "busy");
    assert.equal(waitKind("anything else"), "busy");
  });

  test("back within 5s of arriving", () => {
    assert.equal(backBounce(1_000, 3_500, true), 2_500);
    assert.equal(backBounce(1_000, 6_000, true), null);
    assert.equal(backBounce(1_000, 2_000, false), null);
    assert.equal(backBounce(null, 2_000, true), null);
  });
});

describe("throttle", () => {
  test("one event per signal per route per 10s", () => {
    const th = new SignalThrottle();
    assert.ok(th.allow("frustration.dead_click", "/a", 0));
    assert.equal(th.allow("frustration.dead_click", "/a", 9_999), false);
    assert.ok(th.allow("frustration.rage_click", "/a", 5_000));
    assert.ok(th.allow("frustration.dead_click", "/b", 5_000));
    assert.ok(th.allow("frustration.dead_click", "/a", 10_000));
  });

  test("and a hard cap per page", () => {
    const th = new SignalThrottle(10_000, 3);
    assert.ok(th.allow("frustration.dead_click", "/a", 0));
    assert.ok(th.allow("frustration.dead_click", "/b", 0));
    assert.ok(th.allow("frustration.dead_click", "/c", 0));
    assert.equal(th.allow("frustration.dead_click", "/d", 0), false);
  });
});

describe("privacy", () => {
  test("error messages lose emails, URLs, quoted text and numbers, and stop at 120 characters", () => {
    const msg = sanitizeErrorMessage(
      `Cannot read properties of undefined (reading 'answer') for jane@school.org at https://scribe.study/workspace/ck123?x=9 id 4567`,
    );
    assert.equal(msg, "Cannot read properties of undefined (reading <q>) for <email> at <url> id #");
    assert.ok(sanitizeErrorMessage("x".repeat(500)).length <= 120);
    assert.equal(sanitizeErrorMessage(msg), msg);
  });

  test("the hash is stable 8-hex", () => {
    assert.match(hashMessage("TypeError: x is undefined"), /^[0-9a-f]{8}$/);
    assert.equal(hashMessage("a"), hashMessage("a"));
    assert.notEqual(hashMessage("a"), hashMessage("b"));
  });

  test("an aria-label becomes a fixed category", () => {
    assert.equal(ariaCategory(null), "none");
    assert.equal(ariaCategory("Close"), "close");
    assert.equal(ariaCategory("Back to workspace"), "back");
    assert.equal(ariaCategory("Open Biology with Mr Smith"), "open");
    assert.equal(ariaCategory("Jane's essay"), "other");
    for (const label of ["Next question", "Delete note", "Share link", "Play"]) assert.ok((ARIA_CATEGORIES as readonly string[]).includes(ariaCategory(label)));
  });

  test("selector hints hold tags, roles and test ids only", () => {
    assert.equal(
      selectorHint([
        { tag: "BUTTON", role: null, testid: null },
        { tag: "section", role: "region", testid: "plan" },
        { tag: "main" },
      ]),
      "main>section[role=region][data-testid=plan]>button",
    );
    // Odd values are dropped, never escaped into the hint.
    assert.equal(selectorHint([{ tag: "div", role: "button primary", testid: "has space" }]), "div[role=button]");
    assert.equal(selectorHint([{ tag: "<script>" }]), undefined);
    assert.equal(selectorHint([{ tag: "a" }, { tag: "b" }, { tag: "c" }, { tag: "d" }, { tag: "e" }]), "d>c>b>a");
  });

  test("the event names match the server's list", () => {
    assert.deepEqual([...FRUSTRATION_EVENTS].sort(), [
      "frustration.back_bounce",
      "frustration.dead_click",
      "frustration.js_error",
      "frustration.overflow_seen",
      "frustration.rage_click",
      "frustration.slow_wait",
    ]);
  });
});

describe("kill switch and sampling", () => {
  test("on by default, off with off/false/0/no", () => {
    assert.ok(signalsEnabled(undefined));
    assert.ok(signalsEnabled(""));
    assert.ok(signalsEnabled("on"));
    for (const v of ["off", "OFF", "false", "0", "no"]) assert.equal(signalsEnabled(v), false, v);
  });

  test("sample rates clamp to 0..1", () => {
    assert.equal(sampleRate(undefined, 0.25), 0.25);
    assert.equal(sampleRate("1", 0.25), 1);
    assert.equal(sampleRate("7", 0.25), 1);
    assert.equal(sampleRate("-1", 0.25), 0);
    assert.equal(sampleRate("abc", 0.25), 0.25);
  });
});
