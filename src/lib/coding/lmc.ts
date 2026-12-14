/**
 * Little Man Computer: the assembler, the machine (one micro-step at a
 * time, so the simulator can show the fetch-decode-execute cycle and the
 * buses), and the checks an exercise is graded by. Pure: no React, no
 * network, so the rules are tested, and the server (src/lib/lmc/lmc.ts) and
 * inference-backend (lmc_sim.py) hold the same machine.
 *
 * The AI never writes code that runs here. An exercise is a JSON spec
 * (`lmcSpec` validates it): the task, an optional starter program, the
 * checks (inputs → expected outputs), hints, a reference solution that
 * inference-backend ran against every check before serving it.
 *
 * The machine (Peter Higgins' LMC, the one exam boards use):
 *   1xx ADD  2xx SUB  3xx STA  5xx LDA  6xx BRA  7xx BRZ  8xx BRP
 *   901 INP  902 OUT  000 HLT  DAT (data)
 * The accumulator holds 0-999. SUB below zero wraps and sets the NEG flag;
 * ADD, LDA and INP clear it. BRZ branches when the accumulator is 0 and NEG
 * is clear; BRP when NEG is clear.
 */

export const MEMORY_SIZE = 100;

export const OPCODES = {
  ADD: 1,
  SUB: 2,
  STA: 3,
  LDA: 5,
  BRA: 6,
  BRZ: 7,
  BRP: 8,
} as const;

export type Mnemonic = keyof typeof OPCODES | "INP" | "OUT" | "HLT" | "DAT";
const MNEMONICS = new Set<string>([...Object.keys(OPCODES), "INP", "OUT", "HLT", "COB", "DAT"]);

export interface AssembleError {
  line: number;
  message: string;
}

export interface Program {
  memory: number[];
  /** Mailbox → label, for the memory grid. */
  labels: Record<number, string>;
  /** Mailbox → source line (1-based), to show which line is running. */
  lines: Record<number, number>;
  /** Mailbox → the mnemonic it was assembled from (INP, STA, DAT…), for the memory grid. */
  ops: Record<number, string>;
  errors: AssembleError[];
}

const clamp = (n: number) => ((Math.trunc(n) % 1000) + 1000) % 1000;

/**
 * Assembly to mailboxes. Each line is `[LABEL] MNEMONIC [OPERAND]`, with
 * `//` or `;` comments. Operands are labels or 0-99. Errors name the line
 * in plain words; the program is still returned (what could be placed).
 */
export function assemble(source: string): Program {
  const errors: AssembleError[] = [];
  const rows: { line: number; label?: string; op: string; arg?: string }[] = [];
  source.split(/\r?\n/).forEach((raw, i) => {
    const text = raw.replace(/(\/\/|;|#).*$/, "").trim();
    if (!text) return;
    const parts = text.split(/[\s,]+/).filter(Boolean);
    let label: string | undefined;
    if (!MNEMONICS.has(parts[0].toUpperCase())) label = parts.shift();
    const op = (parts.shift() ?? "").toUpperCase();
    if (!op) return errors.push({ line: i + 1, message: `"${label}" needs an instruction after it` });
    if (!MNEMONICS.has(op)) return errors.push({ line: i + 1, message: `"${op}" is not an LMC instruction` });
    if (parts.length > 1) return errors.push({ line: i + 1, message: `Too many parts: "${text}"` });
    rows.push({ line: i + 1, ...(label ? { label } : {}), op: op === "COB" ? "HLT" : op, ...(parts[0] ? { arg: parts[0] } : {}) });
  });
  if (rows.length > MEMORY_SIZE) errors.push({ line: rows[MEMORY_SIZE].line, message: `The program does not fit in ${MEMORY_SIZE} mailboxes` });
  const labels: Record<number, string> = {};
  const addr: Record<string, number> = {};
  rows.slice(0, MEMORY_SIZE).forEach((r, a) => {
    if (!r.label) return;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(r.label)) errors.push({ line: r.line, message: `"${r.label}" is not a valid label` });
    else if (r.label.toUpperCase() in addr) errors.push({ line: r.line, message: `The label "${r.label}" is used twice` });
    else {
      addr[r.label.toUpperCase()] = a;
      labels[a] = r.label;
    }
  });
  const memory = new Array<number>(MEMORY_SIZE).fill(0);
  const lines: Record<number, number> = {};
  const ops: Record<number, string> = {};
  rows.slice(0, MEMORY_SIZE).forEach((r, a) => {
    lines[a] = r.line;
    ops[a] = r.op;
    const operand = (): number | null => {
      if (r.arg === undefined) return null;
      if (/^\d+$/.test(r.arg)) return Number(r.arg);
      const found = addr[r.arg.toUpperCase()];
      if (found === undefined) errors.push({ line: r.line, message: `No label called "${r.arg}"` });
      return found ?? 0;
    };
    if (r.op === "DAT") {
      const v = r.arg === undefined ? 0 : /^-?\d+$/.test(r.arg) ? Number(r.arg) : null;
      if (v === null || v < -999 || v > 999) errors.push({ line: r.line, message: "DAT takes a number from -999 to 999" });
      memory[a] = clamp(v ?? 0);
      return;
    }
    if (r.op === "INP" || r.op === "OUT" || r.op === "HLT") {
      if (r.arg !== undefined) errors.push({ line: r.line, message: `${r.op} takes no address` });
      memory[a] = r.op === "INP" ? 901 : r.op === "OUT" ? 902 : 0;
      return;
    }
    const target = operand();
    if (target === null) errors.push({ line: r.line, message: `${r.op} needs an address or label` });
    else if (target > 99) errors.push({ line: r.line, message: "Addresses go from 0 to 99" });
    memory[a] = OPCODES[r.op as keyof typeof OPCODES] * 100 + ((target ?? 0) % 100);
  });
  return { memory, labels, lines, ops, errors };
}

/** What an instruction word means, for the memory grid's labels and the IR. */
export function decode(word: number): { op: Mnemonic | "???"; address: number | null } {
  const w = clamp(word);
  if (w === 901) return { op: "INP", address: null };
  if (w === 902) return { op: "OUT", address: null };
  if (w === 0) return { op: "HLT", address: null };
  const code = Math.floor(w / 100);
  const op = (Object.keys(OPCODES) as (keyof typeof OPCODES)[]).find((k) => OPCODES[k] === code);
  return op ? { op, address: w % 100 } : { op: "???", address: null };
}

// ---- The machine, one micro-step at a time ----

/** Which bus carried what on the last micro-step (the simulator lights it). */
export type Bus = "address" | "data" | "control";

export type Phase = "fetch" | "decode" | "execute";

export interface Machine {
  memory: number[];
  pc: number;
  ir: number;
  mar: number;
  mdr: number;
  acc: number;
  neg: boolean;
  /** Inputs not read yet. */
  inputs: number[];
  outputs: number[];
  halted: boolean;
  /** Set when the machine stops on an error (out of input, unknown instruction). */
  error: string | null;
  /** The next micro-step. */
  phase: Phase;
  /** Micro-step within the phase. */
  micro: number;
  /** What the last micro-step did, in words, and the buses it used. */
  last: { text: string; buses: Bus[]; register?: string } | null;
  /** Whole instructions run. */
  instructions: number;
  /** The mailbox the current instruction was fetched from. */
  at: number;
}

export function boot(memory: number[], inputs: number[] = []): Machine {
  return {
    memory: [...memory],
    pc: 0,
    ir: 0,
    mar: 0,
    mdr: 0,
    acc: 0,
    neg: false,
    inputs: [...inputs],
    outputs: [],
    halted: false,
    error: null,
    phase: "fetch",
    micro: 0,
    last: null,
    instructions: 0,
    at: 0,
  };
}

/**
 * One micro-step of the fetch-decode-execute cycle:
 * fetch: MAR ← PC (address bus), MDR ← memory[MAR] (data bus), IR ← MDR and PC ← PC + 1;
 * decode: the control unit reads IR;
 * execute: per instruction (memory reads and writes go through MAR and MDR).
 */
export function microStep(m: Machine): Machine {
  if (m.halted) return m;
  const s: Machine = { ...m, memory: m.memory, outputs: m.outputs, inputs: m.inputs };
  const done = (text: string, buses: Bus[], register?: string): Machine => ({ ...s, last: { text, buses, ...(register ? { register } : {}) } });
  const nextInstruction = (x: Machine): Machine => ({ ...x, phase: "fetch", micro: 0, instructions: x.instructions + 1 });

  if (s.phase === "fetch") {
    if (s.micro === 0) return { ...done(`MAR ← PC (${s.pc})`, ["address"], "mar"), mar: s.pc, at: s.pc, micro: 1 };
    if (s.micro === 1) return { ...done(`MDR ← memory[${s.mar}] (${pad(s.memory[s.mar])})`, ["data", "control"], "mdr"), mdr: s.memory[s.mar], micro: 2 };
    return { ...done(`IR ← MDR (${pad(s.mdr)}), PC ← ${(s.pc + 1) % MEMORY_SIZE}`, [], "ir"), ir: s.mdr, pc: (s.pc + 1) % MEMORY_SIZE, phase: "decode", micro: 0 };
  }
  const { op, address } = decode(s.ir);
  if (s.phase === "decode") {
    if (op === "???") return { ...done(`${pad(s.ir)} is not an instruction`, ["control"]), halted: true, error: `Mailbox ${s.at} holds ${pad(s.ir)}, which is not an instruction` };
    return { ...done(`Decode: ${op}${address !== null ? ` ${address}` : ""}`, ["control"], "ir"), phase: "execute", micro: 0 };
  }
  // execute
  switch (op) {
    case "HLT":
      return nextInstruction({ ...done("HLT: stop", ["control"]), halted: true });
    case "INP": {
      if (!s.inputs.length) return { ...done("INP: no input left", ["control"]), halted: true, error: "The program asked for more input than the check gives" };
      const [v, ...rest] = s.inputs;
      return nextInstruction({ ...done(`ACC ← input (${v})`, ["data"], "acc"), acc: clamp(v), neg: false, inputs: rest });
    }
    case "OUT":
      return nextInstruction({ ...done(`output ← ACC (${s.neg ? s.acc - 1000 : s.acc})`, ["data"], "out"), outputs: [...s.outputs, s.neg ? s.acc - 1000 : s.acc] });
    case "BRA":
      return nextInstruction({ ...done(`PC ← ${address}`, ["control"], "pc"), pc: address! });
    case "BRZ": {
      const take = s.acc === 0 && !s.neg;
      return nextInstruction({ ...done(take ? `ACC is 0: PC ← ${address}` : "ACC is not 0: no branch", ["control"], take ? "pc" : undefined), ...(take ? { pc: address! } : {}) });
    }
    case "BRP": {
      const take = !s.neg;
      return nextInstruction({ ...done(take ? `ACC ≥ 0: PC ← ${address}` : "ACC is negative: no branch", ["control"], take ? "pc" : undefined), ...(take ? { pc: address! } : {}) });
    }
    default: {
      // ADD, SUB, LDA, STA: MAR ← address, then the memory read or write, then the ALU.
      if (s.micro === 0) return { ...done(`MAR ← ${address}`, ["address"], "mar"), mar: address!, micro: 1 };
      if (op === "STA") {
        const memory = [...s.memory];
        memory[s.mar] = s.acc;
        return nextInstruction({ ...done(`memory[${s.mar}] ← ACC (${pad(s.acc)})`, ["data", "control"], "mem"), mdr: s.acc, memory });
      }
      if (s.micro === 1) return { ...done(`MDR ← memory[${s.mar}] (${pad(s.memory[s.mar])})`, ["data", "control"], "mdr"), mdr: s.memory[s.mar], micro: 2 };
      if (op === "LDA") return nextInstruction({ ...done(`ACC ← MDR (${s.mdr})`, [], "acc"), acc: s.mdr, neg: false });
      if (op === "ADD") return nextInstruction({ ...done(`ACC ← ACC + MDR (${s.acc} + ${s.mdr})`, [], "alu"), acc: clamp(s.acc + s.mdr), neg: false });
      const raw = (s.neg ? s.acc - 1000 : s.acc) - s.mdr;
      return nextInstruction({ ...done(`ACC ← ACC − MDR (${s.neg ? s.acc - 1000 : s.acc} − ${s.mdr})`, [], "alu"), acc: clamp(raw), neg: raw < 0 });
    }
  }
}

/** Runs micro-steps to the end of the current instruction. */
export function instructionStep(m: Machine): Machine {
  let s = microStep(m);
  while (!s.halted && !(s.phase === "fetch" && s.micro === 0)) s = microStep(s);
  return s;
}

/** Runs to HLT, an error, or the instruction limit. */
export function run(m: Machine, maxInstructions = 5000): Machine {
  let s = m;
  while (!s.halted && s.instructions < maxInstructions) s = instructionStep(s);
  if (!s.halted) return { ...s, halted: true, error: `Still running after ${maxInstructions} instructions (a loop that never ends?)` };
  return s;
}

export const pad = (n: number) => String(clamp(n)).padStart(3, "0");

// ---- Exercises ----

export interface LmcCheck {
  inputs: number[];
  outputs: number[];
}

/** An LMC exercise as inference-backend writes it (validated before it is served, and again here). */
export interface LmcSpec {
  task: string;
  /** Assembly the student starts from (may be empty). */
  starter: string;
  checks: LmcCheck[];
  /** A working program (it passed every check before it was served). */
  solution: string;
  hints: string[];
  explanation: string;
  maxInstructions: number;
}

const ints = (v: unknown, lo: number, hi: number, max: number) =>
  Array.isArray(v) && v.length <= max && v.every((x) => Number.isInteger(x) && x >= lo && x <= hi) ? (v as number[]) : null;

/** A spec from stored content, or null when it does not match the schema (then the part is shown as text). */
export function lmcSpec(raw: unknown): LmcSpec | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : null);
  const task = str(r.task, 2000);
  const starter = r.starter === undefined ? "" : str(r.starter, 4000);
  const solution = str(r.solution, 4000);
  if (!task || starter === null || !solution || !Array.isArray(r.checks) || r.checks.length < 1 || r.checks.length > 8) return null;
  const checks: LmcCheck[] = [];
  for (const c of r.checks) {
    const o = c && typeof c === "object" ? (c as Record<string, unknown>) : {};
    const inputs = ints(o.inputs ?? [], 0, 999, 20);
    const outputs = ints(o.outputs, -999, 999, 20);
    if (!inputs || !outputs) return null;
    checks.push({ inputs, outputs });
  }
  const hints = Array.isArray(r.hints) ? r.hints.filter((h): h is string => typeof h === "string" && h.length <= 400).slice(0, 4) : [];
  const maxInstructions = Number.isInteger(r.maxInstructions) && (r.maxInstructions as number) >= 10 && (r.maxInstructions as number) <= 20000 ? (r.maxInstructions as number) : 5000;
  return { task, starter, checks, solution, hints, explanation: str(r.explanation, 2000) ?? "", maxInstructions };
}

export interface CheckResult {
  passed: boolean;
  inputs: number[];
  expected: number[];
  got: number[];
  error?: string;
}

/** Runs a program against every check. Assembly errors fail every check with the first error. */
export function gradeLmc(source: string, spec: Pick<LmcSpec, "checks" | "maxInstructions">): { results: CheckResult[]; errors: AssembleError[] } {
  const program = assemble(source);
  if (program.errors.length) {
    const e = program.errors[0];
    return { errors: program.errors, results: spec.checks.map((c) => ({ passed: false, inputs: c.inputs, expected: c.outputs, got: [], error: `Line ${e.line}: ${e.message}` })) };
  }
  const results = spec.checks.map((c) => {
    const end = run(boot(program.memory, c.inputs), spec.maxInstructions);
    const passed = !end.error && end.outputs.length === c.outputs.length && end.outputs.every((v, i) => v === c.outputs[i]);
    return { passed, inputs: c.inputs, expected: c.outputs, got: end.outputs, ...(end.error ? { error: end.error } : {}) };
  });
  return { results, errors: [] };
}
