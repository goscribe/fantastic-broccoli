/**
 * The public grade calculator's sums (/grade-calculator): the IB Diploma's
 * points out of 45 with the failing conditions these inputs can show, and
 * "what do I need on what's left?" for any course. Pure functions with no
 * framework imports, so every rule is tested (grade-calc.test.ts).
 *
 * Nothing here invents a grade boundary: the IB rules are the published
 * Diploma Programme ones, and the target maths only uses the student's own
 * numbers. Nothing is sent anywhere; the inputs live in this browser.
 */
import type { CatalogBoard, CourseSummary } from "./api/courses";
import { coursesFromKeyword } from "./known-course";

// ---------- IB Diploma ----------

export type CoreGrade = "A" | "B" | "C" | "D" | "E";
export type IbLevel = "HL" | "SL";
export const CORE_GRADES: CoreGrade[] = ["A", "B", "C", "D", "E"];

/**
 * The IB Diploma core points matrix (TOK grade × Extended Essay grade), in
 * use since the May 2015 exams. `null` is the failing condition: an E in
 * either. The matrix is symmetric.
 *
 *            EE A  B  C  D  E
 *   TOK A       3  3  2  2  –
 *   TOK B       3  2  2  1  –
 *   TOK C       2  2  1  0  –
 *   TOK D       2  1  0  0  –
 *   TOK E       –  –  –  –  –
 */
export const CORE_MATRIX: Record<CoreGrade, Record<CoreGrade, number | null>> = {
  A: { A: 3, B: 3, C: 2, D: 2, E: null },
  B: { A: 3, B: 2, C: 2, D: 1, E: null },
  C: { A: 2, B: 2, C: 1, D: 0, E: null },
  D: { A: 2, B: 1, C: 0, D: 0, E: null },
  E: { A: null, B: null, C: null, D: null, E: null },
};

/** The core's bonus points (0–3), or null when an E in TOK or the EE fails the diploma. */
export function corePoints(tok: CoreGrade, ee: CoreGrade): number | null {
  return CORE_MATRIX[tok][ee];
}

export interface IbSubject {
  /** What the student typed ("IB Biology", "English A: Language and Literature"). */
  name: string;
  level: IbLevel;
  /** 1–7. */
  grade: number;
}

export interface IbInput {
  subjects: IbSubject[];
  tok: CoreGrade;
  ee: CoreGrade;
}

/** The failing conditions this calculator checks; each is one line of the IB's published list. */
export type IbFailure =
  | "under24" // fewer than 24 points in total
  | "coreE" // an E in TOK or the Extended Essay
  | "grade1" // a grade 1 in any subject
  | "three2s" // grade 2 three or more times
  | "four3s" // grade 3 or below four or more times
  | "hlUnder12" // fewer than 12 points at HL (the three highest count when four HL are taken)
  | "slUnder9" // fewer than 9 points at SL (3 SL subjects)
  | "slUnder5"; // fewer than 5 points at SL (2 SL subjects)

export interface IbResult {
  /** Sum of the six subject grades (max 42). */
  subjectPoints: number;
  /** 0–3, or 0 when an E fails the core. */
  core: number;
  /** Out of 45. */
  total: number;
  failures: IbFailure[];
  /** HL points counted for the HL rule (top three of four HL), or null when the HL/SL rules can't apply. */
  hlPoints: number | null;
  slPoints: number | null;
  /** The combination is a standard diploma one (six subjects, three or four at HL): the HL/SL rules were checked. */
  levelsChecked: boolean;
}

export const IB_MAX = 45;
export const IB_PASS = 24;

const clampGrade = (g: number) => Math.min(7, Math.max(1, Math.round(Number.isFinite(g) ? g : 1)));

/**
 * Points out of 45 and the failing conditions these inputs can show. Not
 * checkable here (so never claimed): CAS, an N in any component, academic
 * misconduct.
 */
export function ibResult(input: IbInput): IbResult {
  const subjects = input.subjects.map((s) => ({ ...s, grade: clampGrade(s.grade) }));
  const grades = subjects.map((s) => s.grade);
  const subjectPoints = grades.reduce((a, g) => a + g, 0);
  const coreRaw = corePoints(input.tok, input.ee);
  const core = coreRaw ?? 0;
  const total = subjectPoints + core;
  const failures: IbFailure[] = [];
  if (total < IB_PASS) failures.push("under24");
  if (coreRaw === null) failures.push("coreE");
  if (grades.some((g) => g === 1)) failures.push("grade1");
  if (grades.filter((g) => g === 2).length >= 3) failures.push("three2s");
  if (grades.filter((g) => g <= 3).length >= 4) failures.push("four3s");

  const hl = subjects.filter((s) => s.level === "HL").map((s) => s.grade).sort((a, b) => b - a);
  const sl = subjects.filter((s) => s.level === "SL").map((s) => s.grade);
  const levelsChecked = subjects.length === 6 && (hl.length === 3 || hl.length === 4);
  let hlPoints: number | null = null;
  let slPoints: number | null = null;
  if (levelsChecked) {
    hlPoints = hl.slice(0, 3).reduce((a, g) => a + g, 0);
    slPoints = sl.reduce((a, g) => a + g, 0);
    if (hlPoints < 12) failures.push("hlUnder12");
    if (sl.length === 3 && slPoints < 9) failures.push("slUnder9");
    if (sl.length === 2 && slPoints < 5) failures.push("slUnder5");
  }
  return { subjectPoints, core, total, failures, hlPoints, slPoints, levelsChecked };
}

/** One line per failing condition, in plain words. */
export const IB_FAILURE_TEXT: Record<IbFailure, string> = {
  under24: "Fewer than 24 points in total",
  coreE: "An E in Theory of Knowledge or the Extended Essay",
  grade1: "A grade 1 in a subject",
  three2s: "A grade 2 three or more times",
  four3s: "A grade 3 or below four or more times",
  hlUnder12: "Fewer than 12 points at HL",
  slUnder9: "Fewer than 9 points at SL",
  slUnder5: "Fewer than 5 points at SL (with two SL subjects)",
};

/**
 * The subject to practise first: the lowest grade (where a point is usually
 * cheapest to win), HL before SL on a tie, then the first listed. -1 when
 * every subject already has a 7.
 */
export function weakestSubject(subjects: IbSubject[]): number {
  let best = -1;
  for (let i = 0; i < subjects.length; i++) {
    const s = subjects[i];
    if (clampGrade(s.grade) >= 7) continue;
    if (best < 0) {
      best = i;
      continue;
    }
    const b = subjects[best];
    const g = clampGrade(s.grade);
    const bg = clampGrade(b.grade);
    if (g < bg || (g === bg && s.level === "HL" && b.level === "SL")) best = i;
  }
  return best;
}

/** "3 more points to reach 38", or that the target is already reached / out of range. */
export function ibGap(total: number, target: number): { kind: "short"; points: number } | { kind: "met"; over: number } | { kind: "invalid" } {
  if (!Number.isFinite(target) || target < 1 || target > IB_MAX) return { kind: "invalid" };
  const t = Math.round(target);
  return total >= t ? { kind: "met", over: total - t } : { kind: "short", points: t - total };
}

// ---------- "What do I need?" ----------

export interface TargetInput {
  /** Your average so far on the work already marked, in % (0–100). */
  current: number;
  /** How much of the final grade that work is worth, in % (0–100). */
  doneWeight: number;
  /** How much the remaining exam(s) are worth, in %. */
  remainingWeight: number;
  /** The overall % you want. */
  target: number;
}

export type TargetResult =
  | { kind: "invalid"; reason: "range" | "noRemaining" }
  /** The score needed on what's left, rounded up to 0.1 so it is never short. */
  | { kind: "need"; needed: number; max: number; min: number; totalWeight: number }
  /** Even 100% on what's left falls short: `max` is the best overall you can reach. */
  | { kind: "impossible"; needed: number; max: number; min: number; totalWeight: number }
  /** Even 0% on what's left keeps you at the target: `min` is the lowest overall you can end on. */
  | { kind: "secured"; max: number; min: number; totalWeight: number };

/** Rounds up to one decimal place (never rounds a requirement down), ignoring float dust like 74.00000000001. */
export function ceil1(x: number): number {
  return Math.ceil(Math.round(x * 1e6) / 1e5) / 10;
}
const round1 = (x: number) => Math.round(x * 10) / 10;

const inRange = (x: number, lo: number, hi: number) => Number.isFinite(x) && x >= lo && x <= hi;

/**
 * The score needed on the remaining exam(s): the final grade is the weighted
 * average of what's done and what's left,
 *
 *   final = (current × done + x × remaining) / (done + remaining)
 *
 * so x = (target × (done + remaining) − current × done) / remaining.
 * When the two weights don't add to 100 they are taken as the whole grade
 * (the page says so).
 */
export function targetResult(input: TargetInput): TargetResult {
  const { current, doneWeight: d, remainingWeight: r, target } = input;
  if (!inRange(current, 0, 100) || !inRange(d, 0, 100) || !inRange(r, 0, 100) || !inRange(target, 0, 100)) return { kind: "invalid", reason: "range" };
  if (r <= 0) return { kind: "invalid", reason: "noRemaining" };
  const total = d + r;
  const max = round1((current * d + 100 * r) / total);
  const min = round1((current * d) / total);
  const exact = (target * total - current * d) / r;
  if (exact <= 0) return { kind: "secured", max, min, totalWeight: total };
  const needed = ceil1(exact);
  if (needed > 100) return { kind: "impossible", needed, max, min, totalWeight: total };
  return { kind: "need", needed, max, min, totalWeight: total };
}

// ---------- catalogue courses ----------

/** The slice of a catalogue course the calculator needs (sent to the browser). */
export type CalcCourse = Pick<CourseSummary, "id" | "title" | "board" | "subject">;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const BOARD_PREFIX: Record<CatalogBoard, RegExp> = {
  IB: /^ib /,
  AP: /^ap /,
  GCSE: /^(?:aqa |edexcel |ocr )?gcse /,
  A_LEVEL: /^(?:aqa |edexcel |ocr )?a level /,
};

/**
 * The catalogue course a typed subject name is, or null. Exact title first
 * ("IB Biology"), then the title without its board ("Biology" on the IB
 * calculator), then one unambiguous keyword match ("ib chem"). Several
 * matches name no course: better the usual first run than the wrong course.
 */
export function matchCourse(name: string, courses: CalcCourse[], board?: CatalogBoard): CalcCourse | null {
  const n = norm(name);
  if (!n) return null;
  const pool = board ? courses.filter((c) => c.board === board) : courses;
  const exact = pool.find((c) => norm(c.title) === n);
  if (exact) return exact;
  const bare = pool.filter((c) => norm(c.title).replace(BOARD_PREFIX[c.board], "") === n.replace(BOARD_PREFIX[c.board], ""));
  if (bare.length === 1) return bare[0];
  // Drop level words ("hl", "sl"): the IB rows keep the level separately.
  const words = n.replace(/\b(?:hl|sl)\b/g, " ").trim();
  if (!words) return null;
  const hits = coursesFromKeyword(words, pool as CourseSummary[]);
  return hits.length === 1 ? hits[0] : null;
}

// ---------- this browser ----------

/** localStorage: the visitor's calculator inputs, so a returning visitor sees their own numbers. */
export const GRADE_CALC_KEY = "scribe.gradeCalc.v1";

export interface CalcState {
  ib: IbInput & { target: number };
  need: TargetInput & { course: string; exam: string };
}

/** The numbers the page opens with: a realistic IB student two points short of a 38 offer. */
export const EXAMPLE_STATE: CalcState = {
  ib: {
    subjects: [
      { name: "IB Biology", level: "HL", grade: 6 },
      { name: "IB Chemistry", level: "HL", grade: 4 },
      { name: "IB Economics", level: "HL", grade: 6 },
      { name: "IB Mathematics: Analysis and Approaches", level: "SL", grade: 5 },
      { name: "English A: Language and Literature", level: "SL", grade: 6 },
      { name: "Spanish B", level: "SL", grade: 6 },
    ],
    tok: "B",
    ee: "A",
    target: 38,
  },
  need: { course: "AP Calculus AB", exam: "the final exam", current: 78, doneWeight: 60, remainingWeight: 40, target: 80 },
};

const num = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : fallback;
};
const text = (v: unknown, fallback: string) => (typeof v === "string" ? v.slice(0, 80) : fallback);
const core = (v: unknown, fallback: CoreGrade): CoreGrade => (CORE_GRADES.includes(v as CoreGrade) ? (v as CoreGrade) : fallback);

/** Saved inputs → a state the page can use; anything missing or broken falls back to the example. */
export function parseCalcState(raw: string | null | undefined): CalcState | null {
  if (!raw) return null;
  let p: { ib?: Partial<CalcState["ib"]>; need?: Partial<CalcState["need"]> } | null;
  try {
    p = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!p || typeof p !== "object") return null;
  const ex = EXAMPLE_STATE;
  const rows = Array.isArray(p.ib?.subjects) && p.ib.subjects.length === 6 ? p.ib.subjects : ex.ib.subjects;
  const subjects = rows.map((s, i) => {
    const e = ex.ib.subjects[i];
    const o = (s ?? {}) as Partial<IbSubject>;
    return { name: text(o.name, e.name), level: o.level === "HL" || o.level === "SL" ? o.level : e.level, grade: Math.round(num(o.grade, 1, 7, e.grade)) };
  });
  const n = p.need ?? {};
  return {
    ib: { subjects, tok: core(p.ib?.tok, ex.ib.tok), ee: core(p.ib?.ee, ex.ib.ee), target: Math.round(num(p.ib?.target, 1, IB_MAX, ex.ib.target)) },
    need: {
      course: text(n.course, ex.need.course),
      exam: text(n.exam, ex.need.exam),
      current: num(n.current, 0, 100, ex.need.current),
      doneWeight: num(n.doneWeight, 0, 100, ex.need.doneWeight),
      remainingWeight: num(n.remainingWeight, 0, 100, ex.need.remainingWeight),
      target: num(n.target, 0, 100, ex.need.target),
    },
  };
}

export function readCalcState(): CalcState | null {
  try {
    return parseCalcState(window.localStorage.getItem(GRADE_CALC_KEY));
  } catch {
    return null;
  }
}

export function saveCalcState(state: CalcState): void {
  try {
    window.localStorage.setItem(GRADE_CALC_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked: the page still works, it just forgets.
  }
}

export function clearCalcState(): void {
  try {
    window.localStorage.removeItem(GRADE_CALC_KEY);
  } catch {
    // nothing to clear
  }
}
