import { test } from "node:test";
import assert from "node:assert/strict";
import {
  backspace,
  blanksLeft,
  codeQuestion,
  codeRunPayload,
  emptyTrace,
  indent,
  keyBarKeys,
  markPredict,
  markTrace,
  newline,
  normalizeCell,
  normalizeOutput,
  startingCode,
  traceAnswer,
  typeBracket,
} from "./code-question";
import { normalizeActivityContent } from "../api/activity-content";

const write = {
  kind: "write",
  language: "python",
  runnable: true,
  code: "def total(xs):\n    pass\n",
  solution: "def total(xs):\n    return sum(xs)\n",
  tests: [{ call: "total([1, 2])", expected: "3" }, { call: "total([])", expected: "0" }],
  explanation: "Add them up.",
};

test("a coding part is read with its kind, language and tests; unusable ones are dropped", () => {
  const q = codeQuestion(write)!;
  assert.equal(q.kind, "write");
  assert.equal(q.runnable, true);
  assert.equal(q.tests.length, 2);
  assert.equal(startingCode(q), write.code);
  assert.equal(codeQuestion({ ...write, kind: "essay" }), undefined);
  assert.equal(codeQuestion({ kind: "trace", language: "python", code: "x = 1", trace: { columns: [], rows: [] } }), undefined);
  // Only Python is run; Java and pseudocode never are, whatever the content says.
  assert.equal(codeQuestion({ ...write, language: "java" })!.runnable, false);
  assert.equal(codeQuestion({ ...write, language: "pseudocode" })!.runnable, false);
  assert.equal(codeQuestion({ ...write, tests: [] })!.runnable, false);
  // Predict and trace have nothing to edit.
  assert.equal(startingCode(codeQuestion({ kind: "predict", language: "python", code: "print(1)", expectedOutput: "1" })!), "");
});

test("a coding worksheet keeps its format only when every question can be shown; older content stays a worksheet", () => {
  const content = {
    type: "worksheet",
    format: "coding",
    language: "java",
    steps: [{ title: "Sum", intro: "```java\n...\n```", parts: [{ label: "a", type: "code", prompt: "Write it", code: { ...write, language: "java" }, answer: "x" }] }],
  };
  const c = normalizeActivityContent("worksheet", content) as { format?: string; language?: string; steps: { parts: { type: string; code?: unknown }[] }[] };
  assert.equal(c.format, "coding");
  assert.equal(c.language, "java");
  assert.equal(c.steps[0].parts[0].type, "code");
  const broken = { ...content, steps: [{ ...content.steps[0], parts: [{ label: "a", type: "code", prompt: "Write it", code: { kind: "nope" }, answer: "x" }] }] };
  const b = normalizeActivityContent("worksheet", broken) as { format?: string; steps: { parts: { type: string }[] }[] };
  assert.equal(b.format, undefined);
  assert.equal(b.steps[0].parts[0].type, "text");
});

test("output and trace cells compare like the server's marker", () => {
  assert.equal(normalizeOutput("a  \r\nb\n\n"), "a\nb");
  assert.deepEqual(markPredict("1\n2\n", "1\n2"), { correct: true, lines: [true, true] });
  assert.deepEqual(markPredict("1\n3", "1\n2"), { correct: false, lines: [true, false] });
  assert.equal(markPredict("1\n2\n3", "1\n2").correct, false);
  assert.equal(normalizeCell(' "abc" '), "abc");
  assert.equal(normalizeCell("True"), "true");
  assert.equal(normalizeCell("-"), "");
  const trace = { columns: ["i", "total"], rows: [["0", "0"], ["1", ""]] };
  const r = markTrace([["0", "0"], ["1", "5"]], trace);
  assert.deepEqual(r.cells, [["right", "right"], ["right", "wrong"]]);
  assert.deepEqual(r.columns, [true, false]);
  assert.equal(r.correct, false);
  assert.deepEqual(emptyTrace(trace), [["", ""], ["", ""]]);
  assert.equal(traceAnswer([["1"]]), '{"rows":[["1"]]}');
});

test("Enter keeps the indent and adds one after a colon or brace", () => {
  const v = "def f(x):";
  assert.deepEqual(newline(v, v.length, v.length), { value: "def f(x):\n    ", caret: v.length + 5 });
  const body = "    x = 1";
  assert.equal(newline(body, body.length, body.length).value, "    x = 1\n    ");
  const java = "void f() {}";
  const e = newline(java, 10, 10);
  assert.equal(e.value, "void f() {\n    \n}");
  assert.equal(e.caret, 15);
  assert.equal(newline("IF x > 1 THEN", 13, 13).value, "IF x > 1 THEN\n    ");
});

test("Tab indents, Shift+Tab dedents, Backspace removes a whole indent step", () => {
  assert.deepEqual(indent("x", 0, 0), { value: "    x", caret: 4 });
  const two = "a\nb";
  const both = indent(two, 0, 3);
  assert.equal(both.value, "    a\n    b");
  assert.equal(indent("    a\n    b", 0, 11, true).value, "a\nb");
  assert.deepEqual(indent("    a", 5, 5, true), { value: "a", caret: 1 });
  assert.deepEqual(backspace("        ", 8, 8), { value: "    ", caret: 4 });
  assert.equal(backspace("x", 1, 1), null);
});

test("brackets and quotes pair, wrap a selection, and step over a closer", () => {
  assert.deepEqual(typeBracket("f", 1, 1, "("), { value: "f()", caret: 2 });
  assert.deepEqual(typeBracket("f()", 2, 2, ")"), { value: "f()", caret: 3 });
  assert.deepEqual(typeBracket("ab", 0, 2, "["), { value: "[ab]", selectionStart: 1, caret: 3 });
  assert.deepEqual(typeBracket("don", 3, 3, "'"), { value: "don'", caret: 4 });
  assert.deepEqual(backspace("()", 1, 1), { value: "", caret: 0 });
  assert.deepEqual(typeBracket("x", 1, 1, ";"), { value: "x;", caret: 2 });
});

test("the key bar has what each language needs", () => {
  assert.ok(keyBarKeys("java").includes("{") && keyBarKeys("java").includes(";"));
  assert.ok(keyBarKeys("python").includes(":"));
  assert.ok(keyBarKeys("pseudocode").includes("←"));
});

test("gaps are counted and a run is clipped before it is sent", () => {
  assert.equal(blanksLeft("x = ____\ny = ____"), 2);
  const long = "x".repeat(600);
  const p = codeRunPayload([{ passed: false, got: long, error: "E" }]);
  assert.equal(p.results[0].got!.length, 481);
  assert.equal(p.results[0].error, "E");
  assert.equal(codeRunPayload(Array.from({ length: 20 }, () => ({ passed: true }))).results.length, 12);
});
