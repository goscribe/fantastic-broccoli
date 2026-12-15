import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeActivityContent } from "./activity-content";
import type { ReadingContent } from "@/types";

test("readings keep the source-first fields", () => {
  const out = normalizeActivityContent("reading", {
    text: "## Diffusion\n\n**Diffusion** is passive.",
    mode: "source",
    source: { kind: "notes", label: "From your notes: bio.pdf, p. 3", documents: ["bio.pdf"], pages: [3, "x"] },
    keyPoints: ["Diffusion needs no energy from respiration", ""],
    blocks: [{ type: "check", origin: "scribe", question: "Q?" }, "junk"],
  }) as ReadingContent;
  assert.equal(out.mode, "source");
  assert.deepEqual(out.source, { kind: "notes", label: "From your notes: bio.pdf, p. 3", documents: ["bio.pdf"], pages: [3] });
  assert.deepEqual(out.keyPoints, ["Diffusion needs no energy from respiration"]);
  assert.equal(out.blocks?.length, 1);
  const plain = normalizeActivityContent("reading", { text: "Hello" }) as ReadingContent;
  assert.equal(plain.mode, undefined);
  assert.equal(plain.source, undefined);
});

test("long-answer worksheets keep their format, essay part, command term and levels", () => {
  const out = normalizeActivityContent("worksheet", {
    format: "long_answer",
    steps: [{ title: "Chemiosmosis", parts: [{ label: "a", prompt: "Explain chemiosmosis. [6]", type: "essay", commandTerm: "Explain", answer: "Model.", marks: 6, markScheme: { points: [{ point: 6, requirements: "x" }], totalPoints: 6, levels: [{ level: 1, minMarks: 1, maxMarks: 6, descriptor: "d" }, { level: 2 }] } }] }],
  }) as import("@/types").WorksheetContent;
  assert.equal(out.format, "long_answer");
  const part = out.steps[0].parts[0];
  assert.equal(part.type, "essay");
  assert.equal(part.commandTerm, "Explain");
  assert.equal(part.markScheme?.levels?.length, 1);
  const plain = normalizeActivityContent("worksheet", { steps: [{ title: "t", parts: [{ prompt: "p", type: "text", answer: "a" }] }] }) as import("@/types").WorksheetContent;
  assert.equal(plain.format, undefined);
  assert.equal("levels" in (plain.steps[0].parts[0].markScheme ?? {}), false);
});

test("a worksheet question keeps its diagrams (the stem says 'the diagram shows…')", () => {
  const out = normalizeActivityContent("worksheet", {
    steps: [{
      title: "Stellar life-cycle paths",
      intro: "The labelled branching diagram shows two stellar life-cycle paths.",
      figures: [
        { id: "paths", type: "html", title: "Stellar life-cycle paths", html: "<svg viewBox='0 0 10 10'></svg>" },
        { id: "g", type: "graph", title: "y = x", xLabel: "x", yLabel: "y", expressions: [{ latex: "y=x" }] },
        { id: "empty", type: "html", title: "", html: "" },
        "junk",
      ],
      parts: [{ label: "a", prompt: "State the final stage of a Sun-like star.", type: "text", answer: "White dwarf" }],
    }],
  }) as import("@/types").WorksheetContent;
  assert.deepEqual(out.steps[0].figures?.map((f) => f.id), ["paths", "g"]);
  assert.equal(out.steps[0].figures?.[0].type, "html");
  const none = normalizeActivityContent("worksheet", { steps: [{ title: "t", figures: [], parts: [] }] }) as import("@/types").WorksheetContent;
  assert.equal("figures" in none.steps[0], false);
});

test("a multiple-choice question keeps its diagrams (the stem says 'the graph shows…')", () => {
  const out = normalizeActivityContent("mcq", {
    questions: [
      {
        question: "The graph shows the velocity of a car. [[figure:v]] What is its acceleration?",
        options: ["1 m/s²", "2 m/s²", "3 m/s²", "4 m/s²"],
        correctIndex: 1,
        explanation: "Gradient = 2.",
        figures: [
          { id: "v", type: "html", title: "Velocity against time", html: "<svg viewBox='0 0 320 200'></svg>" },
          { id: "empty", type: "html", title: "", html: "" },
          "junk",
        ],
      },
      { question: "What is 2 + 2?", options: ["3", "4"], correctIndex: 1, explanation: "", figures: [] },
    ],
  }) as import("@/types").McqContent;
  assert.deepEqual(out.questions[0].figures?.map((f) => f.id), ["v"]);
  assert.equal(out.questions[0].figures?.[0].type, "html");
  assert.equal("figures" in out.questions[1], false);
});

test("a practice paper keeps its cover, sections, sources and multiple-choice options", () => {
  const out = normalizeActivityContent("worksheet", {
    paper: { id: "ib-hist-p1", board: "IB", name: "Paper 1", minutes: 60, calculator: null, instructions: ["Answer all questions."], sections: [{ name: "Section A", instructions: "Sources" }, {}], totalMarks: 24 },
    steps: [{
      title: "Question 1",
      section: "Section A",
      sources: [{ label: "Source A", attribution: "A historian, 1998", text: "The treaty was harsh." }, { label: "Source B", text: " " }],
      parts: [
        { label: "a", prompt: "Which is correct?", type: "mcq", options: ["One", "Two", "Three", "Four"], answer: "B", marks: 1 },
        { label: "b", prompt: "No options.", type: "mcq", options: [], answer: "A" },
      ],
    }],
  }) as import("@/types").WorksheetContent;
  assert.equal(out.paper?.name, "Paper 1");
  assert.equal(out.paper?.minutes, 60);
  assert.deepEqual(out.paper?.sections, [{ name: "Section A", instructions: "Sources" }]);
  const step = out.steps[0];
  assert.equal(step.section, "Section A");
  assert.deepEqual(step.sources, [{ label: "Source A", attribution: "A historian, 1998", text: "The treaty was harsh." }]);
  assert.equal(step.parts[0].type, "mcq");
  assert.deepEqual(step.parts[0].options, ["One", "Two", "Three", "Four"]);
  // Without options it cannot be shown as multiple choice: a written question.
  assert.equal(step.parts[1].type, "text");
  const plain = normalizeActivityContent("worksheet", { steps: [{ title: "t", parts: [] }] }) as import("@/types").WorksheetContent;
  assert.equal(plain.paper, undefined);
});
