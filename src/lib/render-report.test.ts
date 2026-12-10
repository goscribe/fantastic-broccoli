import test from "node:test";
import assert from "node:assert/strict";
import katex from "katex";
import { createRenderReporter } from "./render-report";

const partial = { surface: "markdown", kind: "latex", snippet: "\\frac{9\\times8\\times7\\times6}" };

test("a streaming reply cut mid-macro is never reported", () => {
  // The real case from ContentRenderReport: KaTeX rejects the half-arrived \frac.
  assert.throws(() => katex.renderToString(partial.snippet, { throwOnError: true }));
  const sent: unknown[] = [];
  const report = createRenderReporter((i) => sent.push(i));
  assert.equal(report(partial, { streaming: true }), false);
  assert.equal(report({ ...partial, snippet: "\\frac{9\\times8" }, { streaming: true }), false);
  assert.deepEqual(sent, []);
});

test("the final content renders: nothing to report", () => {
  const final = "\\frac{9\\times8\\times7\\times6}{4!}";
  assert.doesNotThrow(() => katex.renderToString(final, { throwOnError: true }));
});

test("final content that is really broken is reported once", () => {
  const sent: unknown[] = [];
  const report = createRenderReporter((i) => sent.push(i));
  const broken = { surface: "markdown", kind: "latex", snippet: "\\frac{1}" };
  assert.equal(report(broken, { streaming: true }), false);
  assert.equal(report(broken, { streaming: false }), true);
  assert.equal(report(broken), false, "deduplicated per page load");
  assert.equal(sent.length, 1);
});

test("different blocks are reported separately", () => {
  const sent: unknown[] = [];
  const report = createRenderReporter((i) => sent.push(i));
  report({ surface: "markdown", kind: "latex", snippet: "\\frac{1}" });
  report({ surface: "markdown", kind: "mermaid", snippet: "graph TD; A-->" });
  assert.equal(sent.length, 2);
});
