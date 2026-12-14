/**
 * Coding questions in a session: reading the stored `code` object, the
 * editor's typing helpers, and the same exact-match rules the server uses for
 * predict-the-output and trace tables (server src/lib/coding/marking.ts), so
 * a check still works offline.
 */

import type { CodeKind, CodeLanguage, CodeQuestion, CodeTest } from "@/types";

const KINDS: CodeKind[] = ["write", "predict", "fix", "complete", "trace"];
const str = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The gap a complete-the-code question leaves for the student. */
export const BLANK = "____";

/** A part's `code` object, or undefined when it is not a usable coding question. */
export function codeQuestion(raw: unknown): CodeQuestion | undefined {
  const c = obj(raw);
  const kind = KINDS.find((k) => k === c.kind);
  if (!kind) return undefined;
  const language: CodeLanguage = c.language === "java" || c.language === "pseudocode" ? c.language : "python";
  const tests: CodeTest[] = (Array.isArray(c.tests) ? c.tests : [])
    .map(obj)
    .map((t) => ({
      ...(str(t.call) ? { call: str(t.call) } : {}),
      ...(typeof t.expected === "string" ? { expected: t.expected } : {}),
      ...(typeof t.stdin === "string" ? { stdin: t.stdin } : {}),
      ...(typeof t.stdout === "string" ? { stdout: t.stdout } : {}),
    }))
    .filter((t) => t.call || t.stdout !== undefined);
  const trace = obj(c.trace);
  const columns = Array.isArray(trace.columns) ? trace.columns.map((x) => String(x ?? "")) : [];
  const rows = Array.isArray(trace.rows) ? trace.rows.filter(Array.isArray).map((r) => (r as unknown[]).map((x) => String(x ?? ""))) : [];
  if (kind === "trace" && (columns.length === 0 || rows.length === 0)) return undefined;
  if (kind === "predict" && !str(c.expectedOutput) && !str(c.code)) return undefined;
  if (!str(c.code) && kind !== "write") return undefined;
  return {
    kind,
    language,
    ...(str(c.style) ? { style: str(c.style) } : {}),
    runnable: c.runnable === true && language === "python" && (kind === "write" || kind === "fix" || kind === "complete") && tests.length > 0,
    code: str(c.code),
    solution: str(c.solution),
    ...(str(c.entry) ? { entry: str(c.entry) } : {}),
    tests,
    ...(kind === "predict" ? { expectedOutput: str(c.expectedOutput) } : {}),
    ...(str(c.stdin) ? { stdin: str(c.stdin) } : {}),
    ...(kind === "trace" ? { trace: { columns, rows } } : {}),
    explanation: str(c.explanation),
    ...(str(c.hint) ? { hint: str(c.hint) } : {}),
  };
}

/** What the student starts editing: the starter, the buggy code, or the code with its gaps. */
export function startingCode(q: CodeQuestion): string {
  return q.kind === "write" || q.kind === "fix" || q.kind === "complete" ? q.code : "";
}

/** The answer box is a code editor (the student writes code). */
export function writesCode(kind: CodeKind): boolean {
  return kind === "write" || kind === "fix" || kind === "complete";
}

/** Gaps still left in a complete-the-code answer. */
export function blanksLeft(source: string): number {
  return source.split(BLANK).length - 1;
}

// ---- Output and trace tables (the server's rules) ----

export function normalizeOutput(text: string): string {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\s+$/, ""));
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.join("\n");
}

export function normalizeCell(value: string): string {
  let t = String(value ?? "").trim();
  if (t.length >= 2 && t[0] === t[t.length - 1] && (t[0] === '"' || t[0] === "'")) t = t.slice(1, -1);
  const low = t.toLowerCase();
  if (low === "true" || low === "false") return low;
  if (["-", "—", "none", "null"].includes(low)) return "";
  return t.replace(/ /g, "");
}

export function markPredict(answer: string, expected: string): { correct: boolean; lines: boolean[] } {
  const want = normalizeOutput(expected).split("\n");
  const got = normalizeOutput(answer).split("\n");
  const lines = want.map((w, i) => (got[i] ?? "").trim() === w.trim());
  return { correct: lines.every(Boolean) && got.length === want.length, lines };
}

export type TraceCell = "right" | "wrong" | "empty";

export function markTrace(rows: string[][], trace: { columns: string[]; rows: string[][] }): { cells: TraceCell[][]; columns: boolean[]; correct: boolean } {
  const cells = trace.rows.map((row, r) =>
    trace.columns.map((_, c): TraceCell => {
      const want = normalizeCell(row[c] ?? "");
      const have = normalizeCell(rows[r]?.[c] ?? "");
      if (!want) return have ? "wrong" : "empty";
      return have === want ? "right" : "wrong";
    }),
  );
  const columns = trace.columns.map((_, c) => cells.every((row) => row[c] !== "wrong"));
  return { cells, columns, correct: columns.every(Boolean) };
}

/** An empty table the student fills in, the size of the real one. */
export function emptyTrace(trace: { columns: string[]; rows: string[][] }): string[][] {
  return trace.rows.map(() => trace.columns.map(() => ""));
}

/** What a trace answer is sent as (the server reads `{ rows }`). */
export function traceAnswer(rows: string[][]): string {
  return JSON.stringify({ rows });
}

// ---- Editor typing helpers (pure: value + selection in, value + caret out) ----

export interface Edit {
  value: string;
  caret: number;
  /** Set when the edit selects a range (the caret goes to selectionEnd). */
  selectionStart?: number;
}

export const INDENT = "    ";
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" };
const CLOSERS = new Set([")", "]", "}"]);

/** Types `text` over the selection. */
export function insertText(value: string, start: number, end: number, text: string): Edit {
  return { value: value.slice(0, start) + text + value.slice(end), caret: start + text.length };
}

/** The indentation of the line the caret is on. */
function lineIndent(value: string, at: number): string {
  const lineStart = value.lastIndexOf("\n", at - 1) + 1;
  return /^[ \t]*/.exec(value.slice(lineStart))![0];
}

/**
 * Enter: keep the line's indentation, and indent one more level after a line
 * ending in `:` (Python, pseudocode) or `{` (Java). Between `{` and `}` the
 * closing brace goes on its own line.
 */
export function newline(value: string, start: number, end: number): Edit {
  const indent = lineIndent(value, start);
  const before = value.slice(0, start).replace(/[ \t]+$/, "");
  const opens = /[:{([]$/.test(before) || /\b(?:then|do|else|repeat)$/i.test(before);
  const inner = opens ? indent + INDENT : indent;
  if (before.endsWith("{") && value[end] === "}") {
    const text = `\n${inner}\n${indent}`;
    return { value: value.slice(0, start) + text + value.slice(end), caret: start + 1 + inner.length };
  }
  return insertText(value, start, end, `\n${inner}`);
}

/** Tab: four spaces, or indent every selected line. Shift+Tab: dedent. */
export function indent(value: string, start: number, end: number, outdent = false): Edit {
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  if (start === end && !outdent) return insertText(value, start, end, INDENT);
  const lineEnd = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  let firstShift = 0;
  const changed = lines.map((l, i) => {
    if (!outdent) {
      if (i === 0) firstShift = INDENT.length;
      return INDENT + l;
    }
    const strip = /^ {1,4}|^\t/.exec(l)?.[0].length ?? 0;
    if (i === 0) firstShift = -strip;
    return l.slice(strip);
  });
  const next = changed.join("\n");
  const newValue = value.slice(0, lineStart) + next + value.slice(lineEnd);
  if (start === end) {
    const caret = Math.max(lineStart, start + firstShift);
    return { value: newValue, caret };
  }
  return { value: newValue, selectionStart: lineStart, caret: lineStart + next.length };
}

/**
 * A bracket or quote: wraps a selection, or types the pair with the caret
 * between. Typing a closer that is already next to the caret steps over it.
 */
export function typeBracket(value: string, start: number, end: number, ch: string): Edit {
  if (CLOSERS.has(ch) && start === end && value[start] === ch) return { value, caret: start + 1 };
  const close = PAIRS[ch];
  if (!close) return insertText(value, start, end, ch);
  if ((ch === '"' || ch === "'") && start === end && value[start] === ch) return { value, caret: start + 1 };
  if (start !== end) {
    const inner = value.slice(start, end);
    return { value: value.slice(0, start) + ch + inner + close + value.slice(end), selectionStart: start + 1, caret: start + 1 + inner.length };
  }
  // A quote right after a letter is an apostrophe ("don't"): no pair.
  if ((ch === "'" || ch === '"') && /\w$/.test(value.slice(0, start))) return insertText(value, start, end, ch);
  return { value: value.slice(0, start) + ch + close + value.slice(end), caret: start + 1 };
}

/** Backspace right after an opener with its closer next: delete both. In leading spaces: delete back to the last tab stop. */
export function backspace(value: string, start: number, end: number): Edit | null {
  if (start !== end || start === 0) return null;
  const prev = value[start - 1];
  if (PAIRS[prev] && value[start] === PAIRS[prev]) return { value: value.slice(0, start - 1) + value.slice(start + 1), caret: start - 1 };
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lead = value.slice(lineStart, start);
  if (lead.length >= 2 && /^ +$/.test(lead)) {
    const drop = lead.length % INDENT.length || INDENT.length;
    return { value: value.slice(0, start - drop) + value.slice(start), caret: start - drop };
  }
  return null;
}

/** The phone keyboard bar: what each key types (a phone keyboard hides these behind two taps). */
export function keyBarKeys(language: CodeLanguage): string[] {
  const common = ["(", ")", "[", "]", ":", "=", '"', "_", "<", ">", "+", "-", "*", "/", "%"];
  if (language === "java") return ["{", "}", "(", ")", ";", "[", "]", "=", '"', "<", ">", "+", "-", "*", "/", "%", "!", "&", "|"];
  if (language === "pseudocode") return ["(", ")", "[", "]", "←", "=", '"', "<", ">", "+", "-", "*", "/", "≠", "≤", "≥"];
  return common;
}

/** Line numbers for the gutter. */
export function lineCount(value: string): number {
  return value.split("\n").length;
}

// ---- What a run sends the server ----

/** studySession.markWorksheetAnswer `codeRun`: one result per test, clipped. */
export function codeRunPayload(results: { passed: boolean; got?: string; error?: string }[]) {
  const clip = (s?: string) => (s === undefined ? undefined : s.length > 480 ? `${s.slice(0, 480)}…` : s);
  return {
    results: results.slice(0, 12).map((r) => ({
      passed: r.passed,
      ...(r.got !== undefined ? { got: clip(r.got) } : {}),
      ...(r.error ? { error: clip(r.error) } : {}),
    })),
  };
}

/** How a test reads to a student: "add(2, 3) → 5" or "input 4 → prints 8". */
export function testLabel(t: CodeTest): string {
  if (t.call) return `${t.call} → ${t.expected ?? ""}`;
  const input = (t.stdin ?? "").replace(/\n/g, " ⏎ ").trim();
  const out = (t.stdout ?? "").replace(/\n/g, " ⏎ ");
  return input ? `${input} → ${out}` : out;
}
