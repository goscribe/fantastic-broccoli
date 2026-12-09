import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CORE_GRADES,
  CORE_MATRIX,
  EXAMPLE_STATE,
  ceil1,
  corePoints,
  ibGap,
  ibResult,
  matchCourse,
  parseCalcState,
  targetResult,
  weakestSubject,
  type CalcCourse,
  type IbSubject,
} from "./grade-calc";

const six = (grades: number[], levels = "HHHSSS"): IbSubject[] => grades.map((grade, i) => ({ name: `S${i}`, level: levels[i] === "H" ? "HL" : "SL", grade }));

test("core matrix: the published table, symmetric, E always fails", () => {
  assert.equal(corePoints("A", "A"), 3);
  assert.equal(corePoints("A", "B"), 3);
  assert.equal(corePoints("A", "C"), 2);
  assert.equal(corePoints("A", "D"), 2);
  assert.equal(corePoints("B", "B"), 2);
  assert.equal(corePoints("B", "C"), 2);
  assert.equal(corePoints("B", "D"), 1);
  assert.equal(corePoints("C", "C"), 1);
  assert.equal(corePoints("C", "D"), 0);
  assert.equal(corePoints("D", "D"), 0);
  for (const a of CORE_GRADES) {
    for (const b of CORE_GRADES) assert.equal(CORE_MATRIX[a][b], CORE_MATRIX[b][a], `${a}/${b}`);
    assert.equal(corePoints(a, "E"), null);
    assert.equal(corePoints("E", a), null);
  }
});

test("ibResult: totals out of 45", () => {
  const max = ibResult({ subjects: six([7, 7, 7, 7, 7, 7]), tok: "A", ee: "A" });
  assert.equal(max.total, 45);
  assert.deepEqual(max.failures, []);
  const ex = ibResult(EXAMPLE_STATE.ib);
  assert.equal(ex.subjectPoints, 33);
  assert.equal(ex.core, 3);
  assert.equal(ex.total, 36);
  assert.deepEqual(ex.failures, []);
});

test("ibResult: under 24 fails; exactly 24 passes", () => {
  assert.deepEqual(ibResult({ subjects: six([4, 4, 4, 4, 4, 3]), tok: "C", ee: "D" }).failures, ["under24"]);
  const ok = ibResult({ subjects: six([4, 4, 4, 4, 4, 4]), tok: "C", ee: "D" });
  assert.equal(ok.total, 24);
  assert.deepEqual(ok.failures, []);
});

test("ibResult: an E in TOK or EE fails and gives no core points; D/D does not fail", () => {
  const e = ibResult({ subjects: six([6, 6, 6, 6, 6, 6]), tok: "E", ee: "A" });
  assert.equal(e.core, 0);
  assert.equal(e.total, 36);
  assert.deepEqual(e.failures, ["coreE"]);
  assert.deepEqual(ibResult({ subjects: six([6, 6, 6, 6, 6, 6]), tok: "A", ee: "E" }).failures, ["coreE"]);
  assert.deepEqual(ibResult({ subjects: six([6, 6, 6, 6, 6, 6]), tok: "D", ee: "D" }).failures, []);
});

test("ibResult: a grade 1 fails", () => {
  assert.ok(ibResult({ subjects: six([7, 7, 7, 7, 7, 1]), tok: "A", ee: "A" }).failures.includes("grade1"));
});

test("ibResult: three 2s fail, two don't; four grades of 3 or below fail, three don't", () => {
  const two2s = ibResult({ subjects: six([7, 7, 7, 7, 2, 2], "HHHSSS"), tok: "A", ee: "A" });
  assert.ok(!two2s.failures.includes("three2s"));
  const three2s = ibResult({ subjects: six([7, 7, 2, 7, 2, 2], "HHHSSS"), tok: "A", ee: "A" });
  assert.ok(three2s.failures.includes("three2s"));
  const three3s = ibResult({ subjects: six([7, 7, 7, 3, 3, 2]), tok: "A", ee: "A" });
  assert.ok(!three3s.failures.includes("four3s"));
  const four3s = ibResult({ subjects: six([7, 7, 3, 3, 3, 3]), tok: "A", ee: "A" });
  assert.ok(four3s.failures.includes("four3s"));
});

test("ibResult: HL needs 12 (best three of four), SL needs 9 (or 5 with two SL)", () => {
  const hl11 = ibResult({ subjects: six([5, 4, 2, 7, 7, 7]), tok: "A", ee: "A" });
  assert.equal(hl11.hlPoints, 11);
  assert.ok(hl11.failures.includes("hlUnder12"));
  const hl12 = ibResult({ subjects: six([6, 3, 3, 7, 7, 7]), tok: "A", ee: "A" });
  assert.ok(!hl12.failures.includes("hlUnder12"));
  // Four HL: the lowest HL is left out of the HL rule.
  const four = ibResult({ subjects: six([4, 4, 4, 2, 6, 6], "HHHHSS"), tok: "A", ee: "A" });
  assert.equal(four.hlPoints, 12);
  assert.ok(!four.failures.includes("hlUnder12"));
  const sl8 = ibResult({ subjects: six([7, 7, 7, 3, 3, 2]), tok: "A", ee: "A" });
  assert.equal(sl8.slPoints, 8);
  assert.ok(sl8.failures.includes("slUnder9"));
  const twoSl = ibResult({ subjects: six([7, 7, 7, 7, 2, 2], "HHHHSS"), tok: "A", ee: "A" });
  assert.ok(twoSl.failures.includes("slUnder5"));
  assert.ok(!twoSl.failures.includes("slUnder9"));
  const twoSlOk = ibResult({ subjects: six([7, 7, 7, 7, 3, 2], "HHHHSS"), tok: "A", ee: "A" });
  assert.ok(!twoSlOk.failures.includes("slUnder5"));
});

test("ibResult: a non-standard HL count skips the HL/SL rules instead of guessing", () => {
  const r = ibResult({ subjects: six([2, 2, 4, 4, 4, 4], "HHSSSS"), tok: "A", ee: "A" });
  assert.equal(r.levelsChecked, false);
  assert.equal(r.hlPoints, null);
  assert.ok(!r.failures.includes("hlUnder12"));
});

test("ibResult: out-of-range grades are clamped to 1–7", () => {
  assert.equal(ibResult({ subjects: six([9, 7, 7, 7, 7, 7]), tok: "A", ee: "A" }).total, 45);
  assert.ok(ibResult({ subjects: six([0, 7, 7, 7, 7, 7]), tok: "A", ee: "A" }).failures.includes("grade1"));
});

test("ibGap: points short, met, invalid", () => {
  assert.deepEqual(ibGap(36, 38), { kind: "short", points: 2 });
  assert.deepEqual(ibGap(38, 38), { kind: "met", over: 0 });
  assert.deepEqual(ibGap(40, 38), { kind: "met", over: 2 });
  assert.deepEqual(ibGap(36, 46), { kind: "invalid" });
  assert.deepEqual(ibGap(36, NaN), { kind: "invalid" });
});

test("weakestSubject: lowest grade, HL first on a tie, none when all 7s", () => {
  assert.equal(weakestSubject(EXAMPLE_STATE.ib.subjects), 1);
  assert.equal(weakestSubject(six([7, 7, 5, 5, 7, 7], "HHHSSS")), 2);
  assert.equal(weakestSubject(six([7, 7, 7, 5, 7, 7], "HHHSSS")), 3);
  assert.equal(weakestSubject(six([7, 7, 7, 5, 7, 7], "HHHSHS")), 3);
  assert.equal(weakestSubject(six([7, 7, 7, 5, 5, 7], "HHHSHS")), 4);
  assert.equal(weakestSubject(six([7, 7, 7, 7, 7, 7])), -1);
});

test("targetResult: the weighted-average arithmetic", () => {
  // 78% on 60%, 40% left, target 80: (8000 − 4680) / 40 = 83.
  const r = targetResult({ current: 78, doneWeight: 60, remainingWeight: 40, target: 80 });
  assert.equal(r.kind, "need");
  if (r.kind === "need") {
    assert.equal(r.needed, 83);
    assert.equal(r.max, 86.8);
    assert.equal(r.min, 46.8);
    assert.equal(r.totalWeight, 100);
  }
});

test("targetResult: needed is rounded up, never down", () => {
  // (70×100 − 65×70)/30 = 81.666… → 81.7
  const r = targetResult({ current: 65, doneWeight: 70, remainingWeight: 30, target: 70 });
  assert.equal(r.kind === "need" && r.needed, 81.7);
  assert.equal(ceil1(74), 74);
  assert.equal(ceil1(74.00000000001), 74);
  assert.equal(ceil1(74.01), 74.1);
});

test("targetResult: impossible and already secured", () => {
  const out = targetResult({ current: 60, doneWeight: 75, remainingWeight: 25, target: 80 });
  assert.equal(out.kind, "impossible");
  if (out.kind === "impossible") {
    assert.equal(out.needed, 140);
    assert.equal(out.max, 70);
  }
  const safe = targetResult({ current: 90, doneWeight: 80, remainingWeight: 20, target: 70 });
  assert.equal(safe.kind, "secured");
  if (safe.kind === "secured") assert.equal(safe.min, 72);
  // Exactly 100% needed is still possible.
  assert.equal(targetResult({ current: 50, doneWeight: 50, remainingWeight: 50, target: 75 }).kind, "need");
  // Exactly 0% needed is secured.
  assert.equal(targetResult({ current: 80, doneWeight: 50, remainingWeight: 50, target: 40 }).kind, "secured");
});

test("targetResult: weights that don't add to 100 are the whole grade", () => {
  const r = targetResult({ current: 70, doneWeight: 30, remainingWeight: 30, target: 75 });
  assert.equal(r.kind === "need" && r.needed, 80);
  assert.equal(r.kind === "need" && r.totalWeight, 60);
});

test("targetResult: invalid inputs", () => {
  assert.deepEqual(targetResult({ current: 70, doneWeight: 100, remainingWeight: 0, target: 75 }), { kind: "invalid", reason: "noRemaining" });
  assert.deepEqual(targetResult({ current: 120, doneWeight: 50, remainingWeight: 50, target: 75 }), { kind: "invalid", reason: "range" });
  assert.deepEqual(targetResult({ current: NaN, doneWeight: 50, remainingWeight: 50, target: 75 }), { kind: "invalid", reason: "range" });
  assert.deepEqual(targetResult({ current: 70, doneWeight: -1, remainingWeight: 50, target: 75 }), { kind: "invalid", reason: "range" });
});

const C = (id: string, title: string, board: CalcCourse["board"], subject: string): CalcCourse => ({ id, title, board, subject });
const CATALOG: CalcCourse[] = [
  C("ib-biology", "IB Biology", "IB", "Biology"),
  C("ib-chemistry", "IB Chemistry", "IB", "Chemistry"),
  C("ib-math-aa", "IB Mathematics: Analysis and Approaches", "IB", "Mathematics"),
  C("ib-math-ai", "IB Mathematics: Applications and Interpretation", "IB", "Mathematics"),
  C("ap-biology", "AP Biology", "AP", "Biology"),
  C("ap-calculus-ab", "AP Calculus AB", "AP", "Mathematics"),
  C("ap-calculus-bc", "AP Calculus BC", "AP", "Mathematics"),
  C("aqa-alevel-biology", "AQA A-level Biology", "A_LEVEL", "Biology"),
];

test("matchCourse: exact titles, bare subject names on a board, one clear keyword match", () => {
  assert.equal(matchCourse("IB Biology", CATALOG)?.id, "ib-biology");
  assert.equal(matchCourse("ib biology", CATALOG)?.id, "ib-biology");
  assert.equal(matchCourse("Biology", CATALOG, "IB")?.id, "ib-biology");
  assert.equal(matchCourse("Biology HL", CATALOG, "IB")?.id, "ib-biology");
  assert.equal(matchCourse("ib chem", CATALOG, "IB")?.id, "ib-chemistry");
  assert.equal(matchCourse("AP Calculus AB", CATALOG)?.id, "ap-calculus-ab");
  assert.equal(matchCourse("aqa a level biology", CATALOG)?.id, "aqa-alevel-biology");
});

test("matchCourse: ambiguous or unknown names match nothing", () => {
  assert.equal(matchCourse("Biology", CATALOG), null); // IB, AP or A-level
  assert.equal(matchCourse("AP Calculus", CATALOG), null); // AB or BC
  assert.equal(matchCourse("Spanish B", CATALOG, "IB"), null);
  assert.equal(matchCourse("", CATALOG), null);
  assert.equal(matchCourse("HL", CATALOG, "IB"), null);
  assert.equal(matchCourse("IB Biology", [], "IB"), null);
});

test("parseCalcState: round trip, junk ignored, bad fields fall back to the example", () => {
  assert.deepEqual(parseCalcState(JSON.stringify(EXAMPLE_STATE)), EXAMPLE_STATE);
  assert.equal(parseCalcState(null), null);
  assert.equal(parseCalcState("{"), null);
  assert.equal(parseCalcState("null"), null);
  const odd = parseCalcState(JSON.stringify({ ib: { subjects: [1, 2], tok: "Z", target: 99 }, need: { current: 150, exam: "Paper 2" } }));
  assert.ok(odd);
  assert.deepEqual(odd.ib.subjects, EXAMPLE_STATE.ib.subjects);
  assert.equal(odd.ib.tok, EXAMPLE_STATE.ib.tok);
  assert.equal(odd.ib.target, EXAMPLE_STATE.ib.target);
  assert.equal(odd.need.current, EXAMPLE_STATE.need.current);
  assert.equal(odd.need.exam, "Paper 2");
  const rows = EXAMPLE_STATE.ib.subjects.map((s, i) => (i === 0 ? { name: "x".repeat(200), level: "XL", grade: 9 } : s));
  const clipped = parseCalcState(JSON.stringify({ ib: { ...EXAMPLE_STATE.ib, subjects: rows } }));
  assert.equal(clipped?.ib.subjects[0].name.length, 80);
  assert.equal(clipped?.ib.subjects[0].level, "HL");
  assert.equal(clipped?.ib.subjects[0].grade, 6);
});
