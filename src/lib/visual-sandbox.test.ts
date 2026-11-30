import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAX_CODE_BYTES,
  PINNED_LIBS,
  READY_TIMEOUT_MS,
  VISUAL_CSP,
  VISUAL_SANDBOX,
  buildVisualDocument,
  nextVisualState,
  readVisualMessage,
  runnableCode,
  safeFallbackSvg,
} from "./visual-sandbox";
import { capLiveVisuals } from "./api/activity-content";
import type { ReadingFigure } from "../types";

test("the frame gets scripts and nothing else: no same origin, forms, popups, navigation or modals", () => {
  assert.equal(VISUAL_SANDBOX, "allow-scripts");
  for (const forbidden of ["allow-same-origin", "allow-forms", "allow-popups", "allow-top-navigation", "allow-modals"]) {
    assert.ok(!VISUAL_SANDBOX.includes(forbidden), forbidden);
  }
  const component = readFileSync(new URL("../components/interactive/sandboxed-visual.tsx", import.meta.url), "utf8");
  assert.match(component, /sandbox=\{VISUAL_SANDBOX\}/);
  assert.match(component, /srcDoc=\{doc\}/);
  const iframe = component.match(/<iframe[\s\S]*?\/>/)?.[0] ?? "";
  assert.ok(iframe && !/\bsrc=\{/.test(iframe) && !/allow-same-origin/.test(component));
});

test("the CSP allows no network, forms or frames, and scripts only inline or from the pinned URLs", () => {
  const directives = Object.fromEntries(VISUAL_CSP.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));
  assert.deepEqual(directives["default-src"], ["'none'"]);
  assert.deepEqual(directives["connect-src"], ["'none'"]);
  assert.deepEqual(directives["form-action"], ["'none'"]);
  assert.deepEqual(directives["frame-src"], ["'none'"]);
  assert.deepEqual(directives["style-src"], ["'unsafe-inline'"]);
  assert.deepEqual(directives["img-src"], ["data:", "blob:"]);
  assert.deepEqual(directives["script-src"], ["'unsafe-inline'", ...Object.values(PINNED_LIBS).map((l) => l.url)]);
  for (const l of Object.values(PINNED_LIBS)) {
    assert.match(l.url, /^https:\/\/cdn\.jsdelivr\.net\/npm\/[a-z0-9.-]+@\d+\.\d+\.\d+\//);
    assert.match(l.integrity, /^sha384-[A-Za-z0-9+/]{64}$/);
  }
});

test("the CSP and libraries match the inference backend's visual_code.py", () => {
  // Copied from goscribe/inference-backend app/services/StudyServices/visual_code.py (VISUAL_CSP).
  const backend =
    "default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js " +
    "https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js https://cdn.jsdelivr.net/npm/plotly.js-dist-min@2.35.2/plotly.min.js " +
    "https://cdn.jsdelivr.net/npm/katex@0.17.0/dist/katex.min.js; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; " +
    "connect-src 'none'; form-action 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; media-src 'none'; " +
    "object-src 'none'; base-uri 'none'";
  assert.equal(VISUAL_CSP, backend);
});

test("the document carries the CSP first, then only the libraries asked for, with SRI", () => {
  const doc = buildVisualDocument("<canvas aria-label='x'></canvas>", ["three", "jquery"]);
  assert.ok(doc.indexOf("Content-Security-Policy") < doc.indexOf("<script"));
  assert.equal((doc.match(/<script src=/g) ?? []).length, 1);
  assert.match(doc, /three@0\.160\.0[^"]*" integrity="sha384-/);
  assert.doesNotMatch(doc, /jquery/);
});

test("only this frame's well-formed messages count, and nothing in them runs", () => {
  const win = {};
  assert.deepEqual(readVisualMessage({ source: win, data: { scribeViz: 1, type: "ready", height: 5000 } }, win), { type: "ready", height: 720 });
  assert.equal(readVisualMessage({ source: {}, data: { scribeViz: 1, type: "ready", height: 300 } }, win), null);
  assert.equal(readVisualMessage({ source: win, data: { type: "ready", height: 300 } }, win), null);
  assert.equal(readVisualMessage({ source: win, data: { scribeViz: 1, type: "eval", code: "alert(1)" } }, win), null);
  assert.equal(readVisualMessage({ source: win, data: { scribeViz: 1, type: "resize", height: "300" } }, win), null);
  assert.deepEqual(readVisualMessage({ source: win, data: { scribeViz: 1, type: "error", message: "boom" } }, win), { type: "error", message: "boom" });
});

test("a frame that errors, never renders in time, or needs missing WebGL shows its fallback", () => {
  assert.ok(READY_TIMEOUT_MS <= 5000);
  let s = nextVisualState("idle", { kind: "visible" });
  assert.equal(s, "loading");
  assert.equal(nextVisualState(s, { kind: "timeout" }), "fallback");
  assert.equal(nextVisualState(s, { kind: "message", message: { type: "error", message: "x" } }), "fallback");
  s = nextVisualState(s, { kind: "message", message: { type: "ready", height: 300 } });
  assert.equal(s, "live");
  assert.equal(nextVisualState(s, { kind: "timeout" }), "live");
  assert.equal(nextVisualState(s, { kind: "message", message: { type: "error", message: "late" } }), "fallback");
  assert.equal(nextVisualState("idle", { kind: "no-webgl" }), "fallback");
  assert.equal(nextVisualState("fallback", { kind: "visible" }), "fallback");
});

test("fallback SVGs are inlined only when static, and oversized code never runs", () => {
  assert.ok(safeFallbackSvg('<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>'));
  assert.equal(safeFallbackSvg('<svg onload="alert(1)"></svg>'), null);
  assert.equal(safeFallbackSvg("<svg><script>alert(1)</script></svg>"), null);
  assert.equal(safeFallbackSvg('<svg><image href="https://x.io/a.png"/></svg>'), null);
  assert.equal(safeFallbackSvg("<img src=x onerror=alert(1)>"), null);
  assert.equal(runnableCode("x".repeat(MAX_CODE_BYTES + 1)), false);
  assert.equal(runnableCode("<canvas></canvas>"), true);
});

test("at most two live visuals per reading", () => {
  const v = (id: string): ReadingFigure => ({ id, type: "visual", kind: "3d", title: "", alt: "a", libs: [], code: "c", fallbackSvg: "<svg></svg>" });
  const out = capLiveVisuals([v("1"), v("2"), v("3")]);
  assert.deepEqual(out.map((f) => (f.type === "visual" ? !!f.staticOnly : null)), [false, false, true]);
});
