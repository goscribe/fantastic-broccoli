import { test } from "node:test";
import assert from "node:assert/strict";
import { assemble, boot, decode, gradeLmc, instructionStep, lmcSpec, microStep, run } from "./lmc";

const ADD_TWO = `        INP
        STA FIRST
        INP
        ADD FIRST
        OUT
        HLT
FIRST   DAT`;

const COUNTDOWN = `        INP
LOOP    OUT
        SUB ONE
        BRP LOOP
        HLT
ONE     DAT 1`;

test("assembles mnemonics, labels and DAT into mailboxes", () => {
  const p = assemble(ADD_TWO);
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.memory.slice(0, 7), [901, 306, 901, 106, 902, 0, 0]);
  assert.equal(p.labels[6], "FIRST");
  assert.equal(p.lines[3], 4);
  assert.deepEqual(decode(306), { op: "STA", address: 6 });
  assert.deepEqual(decode(400), { op: "???", address: null });
});

test("assembly errors name the line in plain words", () => {
  const p = assemble("INP\nSTA NOPE\nFOO 3\nOUT 5\nX DAT 1000");
  assert.ok(p.errors.some((e) => e.line === 2 && /No label called "NOPE"/.test(e.message)));
  assert.ok(p.errors.some((e) => e.line === 3 && /not an LMC instruction/.test(e.message)));
  assert.ok(p.errors.some((e) => e.line === 4 && /takes no address/.test(e.message)));
  assert.ok(p.errors.some((e) => e.line === 5 && /-999 to 999/.test(e.message)));
});

test("the fetch-decode-execute cycle goes through MAR, MDR and IR", () => {
  const m0 = boot(assemble(ADD_TWO).memory, [3, 4]);
  const m1 = microStep(m0);
  assert.equal(m1.mar, 0);
  assert.deepEqual(m1.last?.buses, ["address"]);
  const m2 = microStep(m1);
  assert.equal(m2.mdr, 901);
  const m3 = microStep(m2);
  assert.equal(m3.ir, 901);
  assert.equal(m3.pc, 1);
  assert.equal(m3.phase, "decode");
  const m4 = instructionStep(m0);
  assert.equal(m4.acc, 3);
  assert.equal(m4.instructions, 1);
  assert.equal(m4.phase, "fetch");
});

test("runs to HLT; SUB below zero sets NEG and BRP stops branching", () => {
  const end = run(boot(assemble(ADD_TWO).memory, [3, 4]));
  assert.deepEqual(end.outputs, [7]);
  assert.equal(end.error, null);
  const down = run(boot(assemble(COUNTDOWN).memory, [3]));
  assert.deepEqual(down.outputs, [3, 2, 1, 0]);
  const neg = run(boot(assemble("INP\nSUB TEN\nOUT\nBRZ END\nHLT\nEND HLT\nTEN DAT 10").memory, [4]));
  assert.deepEqual(neg.outputs, [-6]);
  assert.equal(neg.neg, true);
});

test("a loop that never ends and running out of input stop with a reason", () => {
  assert.match(run(boot(assemble("LOOP BRA LOOP").memory), 100).error!, /never ends/);
  assert.match(run(boot(assemble("INP\nINP\nHLT").memory, [1])).error!, /more input/);
});

test("grading runs every check; assembly errors fail them all", () => {
  const spec = { checks: [{ inputs: [3, 4], outputs: [7] }, { inputs: [0, 0], outputs: [0] }], maxInstructions: 1000 };
  assert.ok(gradeLmc(ADD_TWO, spec).results.every((r) => r.passed));
  const wrong = gradeLmc(ADD_TWO.replace("ADD FIRST", "SUB FIRST"), spec);
  assert.deepEqual(wrong.results.map((r) => r.passed), [false, true]);
  assert.deepEqual(wrong.results[0].got, [1]);
  const broken = gradeLmc("INP\nSTA X", spec);
  assert.equal(broken.results.every((r) => !r.passed && /Line 2/.test(r.error!)), true);
});

test("a spec is accepted only in the schema's shape", () => {
  const ok = { task: "Add two numbers", starter: "", checks: [{ inputs: [1, 2], outputs: [3] }], solution: ADD_TWO, hints: ["Store the first"], explanation: "" };
  assert.equal(lmcSpec(ok)?.maxInstructions, 5000);
  assert.equal(lmcSpec({ ...ok, checks: [] }), null);
  assert.equal(lmcSpec({ ...ok, checks: [{ inputs: [1000], outputs: [1] }] }), null);
  assert.equal(lmcSpec({ ...ok, checks: [{ inputs: [1], outputs: ["3"] }] }), null);
  assert.equal(lmcSpec({ ...ok, solution: "" }), null);
  assert.equal(lmcSpec({ ...ok, html: "<script>" })?.task, "Add two numbers");
  assert.equal(lmcSpec("INP"), null);
});
