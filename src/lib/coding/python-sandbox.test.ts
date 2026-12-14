import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HARNESS,
  PYODIDE_BASE,
  PYTHON_CSP,
  PYTHON_SANDBOX,
  RUN_TIMEOUT_MS,
  buildPythonFrame,
  programResultFrom,
  readRunnerMessage,
  runnableSource,
  testResultsFrom,
} from "./python-sandbox";

test("the runner frame gets scripts only: no same origin, forms, popups, navigation or modals", () => {
  assert.equal(PYTHON_SANDBOX, "allow-scripts");
  const runner = readFileSync(new URL("./python-runner.ts", import.meta.url), "utf8");
  assert.match(runner, /setAttribute\("sandbox", PYTHON_SANDBOX\)/);
  assert.match(runner, /srcdoc = buildPythonFrame\(\)/);
  assert.ok(!/allow-same-origin/.test(runner));
});

test("the CSP allows network and scripts only from the pinned Pyodide folder, workers only from blob:", () => {
  const d = Object.fromEntries(PYTHON_CSP.split("; ").map((x) => [x.split(" ")[0], x.split(" ").slice(1)]));
  assert.deepEqual(d["default-src"], ["'none'"]);
  assert.deepEqual(d["connect-src"], [PYODIDE_BASE]);
  assert.deepEqual(d["script-src"], ["'unsafe-inline'", "'wasm-unsafe-eval'", PYODIDE_BASE]);
  assert.deepEqual(d["worker-src"], ["blob:"]);
  assert.deepEqual(d["form-action"], ["'none'"]);
  assert.deepEqual(d["frame-src"], ["'none'"]);
  // No eval of JavaScript from Python (js.eval): 'unsafe-eval' is never allowed.
  assert.ok(!PYTHON_CSP.includes("'unsafe-eval'"));
  assert.match(PYODIDE_BASE, /^https:\/\/cdn\.jsdelivr\.net\/npm\/pyodide@\d+\.\d+\.\d+\/$/);
});

test("the frame document carries the CSP before any script and the time limit", () => {
  const doc = buildPythonFrame();
  assert.ok(doc.indexOf("Content-Security-Policy") < doc.indexOf("<script"));
  assert.ok(doc.includes(String(RUN_TIMEOUT_MS)));
  assert.equal((doc.match(/<\/script>/g) ?? []).length, 1);
});

test("the harness compares like inference-backend's validator", () => {
  for (const piece of ["math.isclose(got, want, rel_tol=1e-9, abs_tol=1e-9)", "type(got) is type(want)", "ast.literal_eval", 'compile(source, "<your code>", "exec")']) {
    assert.ok(HARNESS.includes(piece), piece);
  }
});

test("only the frame's own messages of known shapes are read", () => {
  const frame = {};
  assert.equal(readRunnerMessage({ source: {}, data: { scribePy: 1, type: "ready" } }, frame), null);
  assert.equal(readRunnerMessage({ source: frame, data: { type: "ready" } }, frame), null);
  assert.deepEqual(readRunnerMessage({ source: frame, data: { scribePy: 1, type: "ready" } }, frame), { type: "ready" });
  assert.equal(readRunnerMessage({ source: frame, data: { scribePy: 1, type: "eval", code: "x" } }, frame), null);
  const msg = readRunnerMessage({ source: frame, data: { scribePy: 1, type: "result", id: 2, data: [{ passed: true, got: "3" }, { passed: "yes", error: "x".repeat(5000) }] } }, frame);
  assert.ok(msg && msg.type === "result");
  const results = testResultsFrom(msg as never, 3, "slow");
  assert.equal(results[0].passed, true);
  assert.equal(results[1].passed, false);
  assert.ok(results[1].error!.length <= 2001);
  assert.deepEqual(results[2], { passed: false });
  assert.deepEqual(testResultsFrom({ type: "result", id: 1, timeout: true }, 2, "slow"), [{ passed: false, error: "slow" }, { passed: false, error: "slow" }]);
  assert.deepEqual(programResultFrom({ type: "result", id: 1, data: { output: "hi" } }, "slow"), { output: "hi" });
});

test("empty and oversized code is not run", () => {
  assert.equal(runnableSource("  "), false);
  assert.equal(runnableSource("print(1)"), true);
  assert.equal(runnableSource("x".repeat(30_000)), false);
});
