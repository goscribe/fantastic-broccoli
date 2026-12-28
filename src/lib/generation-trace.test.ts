import { test } from "node:test";
import assert from "node:assert/strict";
import { traceStepDetail, traceStepLabel, traceStepMeta, traceStepOutput, type TraceStep } from "./generation-trace";

const step = (over: Partial<TraceStep>): TraceStep => ({ at: 0, from: "backend", kind: "check", step: "x", ...over });

test("a step has plain words, and an unknown one is still readable", () => {
  assert.equal(traceStepLabel("activity_content"), "Wrote the questions or activity");
  assert.equal(traceStepLabel("figure_pass"), "Figure pass");
});

test("a model call says which model, how hard it thought and how long it took", () => {
  assert.equal(
    traceStepMeta(step({ model: "gpt-6-luna", effort: "low", ms: 10795, completionTokens: 1467, thinkingTokens: 50 })),
    "gpt-6-luna, low effort, 10.8 s, 1,467 tokens (50 thinking)",
  );
  assert.equal(traceStepMeta(step({})), "");
});

test("the detail leaves out what is shown apart and what is empty", () => {
  assert.equal(traceStepDetail(step({ model: "m", output: "o", thinking: "t" })), null);
  assert.deepEqual(traceStepDetail(step({ detail: '{"dropped":["Q1: blank"]}' })), { dropped: ["Q1: blank"] });
  assert.deepEqual(traceStepDetail(step({ duplicates: [], figureGate: [], questionGate: [1], activitiesKept: 1 })), { questionGate: [1], activitiesKept: 1 });
  assert.deepEqual(traceStepDetail(step({ checked: 5, findings: [] })), { checked: 5 });
});

test("a reply that was cut is shown as text", () => {
  assert.deepEqual(traceStepOutput(step({ output: '{"questions":[]}' })), { questions: [] });
  assert.equal(traceStepOutput(step({ output: '{"questions":[… [900 more characters]' })), '{"questions":[… [900 more characters]');
});
