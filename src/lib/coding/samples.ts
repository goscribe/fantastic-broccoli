import type { CodeQuestion, PartMarking, WorksheetContent } from "@/types";
import type { PyTestResult } from "./python-sandbox";

/**
 * Sample coding questions, as inference-backend coding_questions.py writes
 * them, for the design preview (/design/coding). Every reference solution
 * here passes its own tests.
 */

export const WRITE_PY: CodeQuestion = {
  kind: "write",
  language: "python",
  runnable: true,
  code: "def count_evens(nums):\n    # return how many numbers in nums are even\n    pass\n",
  solution: "def count_evens(nums):\n    count = 0\n    for n in nums:\n        if n % 2 == 0:\n            count += 1\n    return count\n",
  entry: "count_evens",
  tests: [
    { call: "count_evens([1, 2, 3, 4])", expected: "2" },
    { call: "count_evens([])", expected: "0" },
    { call: "count_evens([-2, 7, 0])", expected: "2" },
  ],
  explanation: "Go through the list once and add one to a counter each time n % 2 == 0. Zero and negative even numbers count too.",
  hint: "Start a counter at 0 and loop over nums.",
};

export const PREDICT_PY: CodeQuestion = {
  kind: "predict",
  language: "python",
  runnable: false,
  code: 'total = 0\nfor i in range(1, 4):\n    total += i * 2\n    print(i, total)\nprint("done")\n',
  solution: "",
  tests: [],
  expectedOutput: "1 2\n2 6\n3 12\ndone",
  explanation: "range(1, 4) gives 1, 2, 3 (it stops before 4). total grows by 2, 4, then 6, and print puts a space between i and total.",
};

export const FIX_PY: CodeQuestion = {
  kind: "fix",
  language: "python",
  runnable: true,
  code: "def average(marks):\n    total = 0\n    for m in marks:\n        total += m\n    return total / len(marks) - 1\n",
  solution: "def average(marks):\n    total = 0\n    for m in marks:\n        total += m\n    return total / len(marks)\n",
  entry: "average",
  tests: [
    { call: "average([4, 6])", expected: "5.0" },
    { call: "average([10])", expected: "10.0" },
  ],
  explanation: "The last line subtracted 1 from the mean. The mean is just total / len(marks).",
};

export const COMPLETE_PY: CodeQuestion = {
  kind: "complete",
  language: "python",
  runnable: true,
  code: "def largest(nums):\n    best = nums[0]\n    for n in nums:\n        if ____:\n            best = n\n    return best\n",
  solution: "def largest(nums):\n    best = nums[0]\n    for n in nums:\n        if n > best:\n            best = n\n    return best\n",
  entry: "largest",
  tests: [
    { call: "largest([3, 9, 2])", expected: "9" },
    { call: "largest([-5, -1, -7])", expected: "-1" },
  ],
  explanation: "best only changes when n is bigger than the best so far: n > best.",
};

export const TRACE_PSEUDO: CodeQuestion = {
  kind: "trace",
  language: "pseudocode",
  style: "aqa",
  runnable: false,
  code: "x ← 3\ny ← 1\nWHILE x > 0\n    y ← y * x\n    x ← x - 1\nENDWHILE\nOUTPUT y\n",
  solution: "",
  tests: [],
  trace: {
    columns: ["x", "y", "OUTPUT"],
    rows: [
      ["3", "1", ""],
      ["2", "3", ""],
      ["1", "6", ""],
      ["0", "6", "6"],
    ],
  },
  explanation: "Each pass multiplies y by x and then takes one off x, so y becomes 3, then 6, then 6 × 1. The loop stops when x is 0 and 6 is output.",
};

export const WRITE_JAVA: CodeQuestion = {
  kind: "write",
  language: "java",
  runnable: false,
  code: "public static int sumDigits(int n) {\n    // return the sum of the digits of n (n >= 0)\n}\n",
  solution: "public static int sumDigits(int n) {\n    int sum = 0;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    return sum;\n}\n",
  entry: "sumDigits",
  tests: [
    { call: "sumDigits(123)", expected: "6" },
    { call: "sumDigits(0)", expected: "0" },
    { call: "sumDigits(9045)", expected: "18" },
  ],
  explanation: "n % 10 is the last digit and n / 10 (integer division) drops it; repeat until n is 0.",
};

const step = (title: string, prompt: string, code: CodeQuestion, marks: number) => ({
  title,
  intro: "```\n" + code.code + "```",
  parts: [{ label: "a", type: "code" as const, prompt, marks, code, ...(code.hint ? { hint: code.hint } : {}) }],
});

export const SAMPLES: Record<string, { content: WorksheetContent; question: CodeQuestion }> = {
  write: { question: WRITE_PY, content: { type: "worksheet", format: "coding", language: "python", steps: [step("Count the even numbers", "Write `count_evens(nums)` so it returns how many numbers in the list `nums` are even.", WRITE_PY, 3)] } },
  predict: { question: PREDICT_PY, content: { type: "worksheet", format: "coding", language: "python", steps: [step("A running total", "Write exactly what this program prints.", PREDICT_PY, 2)] } },
  fix: { question: FIX_PY, content: { type: "worksheet", format: "coding", language: "python", steps: [step("The average is off", "`average([4, 6])` should be `5.0`, but this gives `4.0`. Find the bug and fix it.", FIX_PY, 2)] } },
  complete: { question: COMPLETE_PY, content: { type: "worksheet", format: "coding", language: "python", steps: [step("The largest number", "Fill in the gap so `largest(nums)` returns the biggest number in the list.", COMPLETE_PY, 2)] } },
  trace: { question: TRACE_PSEUDO, content: { type: "worksheet", format: "coding", language: "pseudocode", steps: [step("Trace the loop", "Complete the trace table for this algorithm.", TRACE_PSEUDO, 3)] } },
  java: { question: WRITE_JAVA, content: { type: "worksheet", format: "coding", language: "java", steps: [step("Sum of the digits", "Write the method `sumDigits(int n)` so it returns the sum of the digits of `n`.", WRITE_JAVA, 3)] } },
};

/** A wrong first attempt at each question (the "fail" state). */
export const WRONG: Record<string, string> = {
  write: "def count_evens(nums):\n    count = 0\n    for n in nums:\n        if n % 2 == 1:\n            count += 1\n    return count\n",
  predict: "1 2\n2 4\n3 6\ndone",
  fix: "def average(marks):\n    total = 0\n    for m in marks:\n        total += m\n    return total / len(marks) - 1\n",
  complete: "def largest(nums):\n    best = nums[0]\n    for n in nums:\n        if n < best:\n            best = n\n    return best\n",
  trace: JSON.stringify({ rows: [["3", "1", ""], ["2", "3", ""], ["1", "5", ""], ["0", "5", "5"]] }),
  java: "public static int sumDigits(int n) {\n    int sum = 0;\n    while (n > 10) {\n        sum += n % 10;\n        n /= 10;\n    }\n    return sum;\n}\n",
};

/** Right answers (the "pass" state). */
export const RIGHT: Record<string, string> = {
  write: WRITE_PY.solution,
  predict: PREDICT_PY.expectedOutput!,
  fix: FIX_PY.solution,
  complete: COMPLETE_PY.solution,
  trace: JSON.stringify({ rows: TRACE_PSEUDO.trace!.rows }),
  java: WRITE_JAVA.solution,
};

/** What the browser run gives for the wrong attempts. */
export const WRONG_RUNS: Record<string, PyTestResult[]> = {
  write: [
    { passed: true, got: "2" },
    { passed: true, got: "0" },
    { passed: false, got: "1" },
  ],
  fix: [
    { passed: false, got: "4.0" },
    { passed: false, got: "9.0" },
  ],
  complete: [
    { passed: false, got: "2" },
    { passed: false, got: "-7" },
  ],
};

/** The marker's feedback for the wrong attempts (what the server returns, in the student's language). */
export const WRONG_FEEDBACK: Record<string, string> = {
  write: "Line 4 checks `n % 2 == 1`, which is true for **odd** numbers, so you counted the odd ones. Use `n % 2 == 0`. Test 1 still passed by luck: [1, 2, 3, 4] has two odd and two even numbers.",
  predict: "You added `i` each time instead of `i * 2`, so your totals stopped at 6. The real totals are 2, 6 and 12.",
  fix: "The bug is still there: line 5 subtracts 1 after dividing. Remove `- 1` so it returns the mean.",
  complete: "`n < best` keeps the **smallest** number. To keep the largest, `best` should change when `n > best`.",
  trace: "The third pass goes wrong: y is 3 and x is 2, so y ← 3 × 2 = 6, not 5. Multiply, don't add.",
  java: "Test 3 fails: with `while (n > 10)` the loop stops when n is a single digit, so the first digit is never added (9045 gives 9, not 18; 123 gives 5). Use `while (n > 0)`.",
};

/** The stand-in marking for a design preview, the same shape as the server's. */
export function sampleMarking(view: string, right: boolean): PartMarking {
  const q = SAMPLES[view].question;
  if (q.kind === "predict") {
    return { points: [{ requirements: "", point: 2, achievedPoints: right ? 2 : 0, feedback: right ? q.explanation : WRONG_FEEDBACK.predict }], achievedPoints: right ? 2 : 0, totalPoints: 2, correct: right, code: { gradedBy: "exact", lines: right ? [true, true, true, true] : [true, false, false, true], expectedOutput: q.expectedOutput } };
  }
  if (q.kind === "trace") {
    const cells = right
      ? q.trace!.rows.map((r) => r.map((c) => (c ? "right" : "empty")) as ("right" | "empty")[])
      : [["right", "right", "empty"], ["right", "right", "empty"], ["right", "wrong", "empty"], ["right", "wrong", "wrong"]] as ("right" | "wrong" | "empty")[][];
    return { points: q.trace!.columns.map((c, i) => ({ requirements: c, point: 1, achievedPoints: right || i === 0 ? 1 : 0, feedback: "" })), achievedPoints: right ? 3 : 1, totalPoints: 3, correct: right, summary: right ? q.explanation : WRONG_FEEDBACK.trace, code: { gradedBy: "exact", cells } };
  }
  const run = right ? q.tests.map(() => ({ passed: true })) : (WRONG_RUNS[view] ?? q.tests.map((_, i) => ({ passed: i < q.tests.length - 1 })));
  const passed = run.filter((r) => r.passed).length;
  return {
    points: q.tests.map((t, i) => ({ requirements: t.call ?? "", point: 1, achievedPoints: run[i]?.passed ? 1 : 0, feedback: "" })),
    achievedPoints: passed,
    totalPoints: q.tests.length,
    correct: passed === q.tests.length,
    summary: right ? "All tests pass. " + q.explanation : WRONG_FEEDBACK[view],
    code: q.runnable ? { gradedBy: "tests", tests: run.map((r) => ({ passed: r.passed })) } : { gradedBy: "reasoning" },
  };
}

/** An LMC exercise as inference-backend writes it: a JSON spec, never code. */
export const LMC_SAMPLE = {
  task: "Input two numbers and output the larger one.",
  starter: "        INP\n        STA A\n        INP\n        STA B\n// compare A and B, then OUT the larger\n        HLT\nA       DAT\nB       DAT\n",
  solution: "        INP\n        STA A\n        INP\n        STA B\n        SUB A\n        BRP BBIG\n        LDA A\n        OUT\n        HLT\nBBIG    LDA B\n        OUT\n        HLT\nA       DAT\nB       DAT\n",
  checks: [
    { inputs: [3, 8], outputs: [8] },
    { inputs: [9, 2], outputs: [9] },
    { inputs: [5, 5], outputs: [5] },
  ],
  hints: ["B − A is zero or positive exactly when B is the larger (or they are equal).", "SUB A, then BRP jumps when the result is not negative."],
  explanation: "Work out B − A. BRP branches when it is zero or positive, so B is output; otherwise the NEG flag is set, there is no branch, and A is output.",
  maxInstructions: 1000,
};

export const LMC_WRONG = "        INP\n        STA A\n        INP\n        STA B\n        SUB A\n        BRZ BBIG\n        LDA A\n        OUT\n        HLT\nBBIG    LDA B\n        OUT\n        HLT\nA       DAT\nB       DAT\n";

export const LMC_CONTENT: WorksheetContent = {
  type: "worksheet",
  format: "coding",
  language: "pseudocode",
  steps: [{ title: "The larger of two numbers", parts: [{ label: "a", type: "lmc", prompt: "Write an LMC program that inputs two numbers and outputs the larger one.", marks: 3, lmc: LMC_SAMPLE }] }],
};
