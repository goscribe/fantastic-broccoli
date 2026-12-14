"use client";

/**
 * The page side of the Python sandbox (python-sandbox.ts): one hidden,
 * sandboxed iframe per page, made the first time a coding question needs it
 * (Python is several MB, so it starts loading as soon as a runnable question
 * is on screen, not before).
 */

import {
  LOAD_TIMEOUT_MS,
  PYTHON_SANDBOX,
  buildPythonFrame,
  programResultFrom,
  readRunnerMessage,
  runnableSource,
  testResultsFrom,
  type PyProgramResult,
  type PyTest,
  type PyTestResult,
  type RunnerMessage,
} from "@/lib/coding/python-sandbox";

type Pending = (msg: Extract<RunnerMessage, { type: "result" }>) => void;

export type RunnerState = "idle" | "loading" | "ready" | "unavailable";

class PythonRunner {
  private frame: HTMLIFrameElement | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private readyWaiters: Array<(ok: boolean) => void> = [];
  state: RunnerState = "idle";
  private listeners = new Set<(s: RunnerState) => void>();

  subscribe(fn: (s: RunnerState) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private setState(s: RunnerState) {
    this.state = s;
    for (const fn of this.listeners) fn(s);
    if (s === "ready" || s === "unavailable") {
      const waiters = this.readyWaiters.splice(0);
      for (const w of waiters) w(s === "ready");
    }
  }

  /** Starts loading Python (idempotent). */
  warm() {
    if (this.frame || typeof document === "undefined") return;
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", PYTHON_SANDBOX);
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.title = "Python";
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden;pointer-events:none;left:-9999px;top:0";
    frame.srcdoc = buildPythonFrame();
    this.frame = frame;
    this.setState("loading");
    window.addEventListener("message", this.onMessage);
    document.body.appendChild(frame);
    window.setTimeout(() => {
      if (this.state === "loading") this.setState("unavailable");
    }, LOAD_TIMEOUT_MS);
  }

  private onMessage = (event: MessageEvent) => {
    const msg = readRunnerMessage(event, this.frame?.contentWindow);
    if (!msg) return;
    if (msg.type === "ready") this.setState("ready");
    else if (msg.type === "error") {
      if (this.state === "loading") this.setState("unavailable");
    } else {
      const done = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      done?.(msg);
    }
  };

  private whenReady(): Promise<boolean> {
    this.warm();
    if (this.state === "ready") return Promise.resolve(true);
    if (this.state === "unavailable") return Promise.resolve(false);
    return new Promise((resolve) => this.readyWaiters.push(resolve));
  }

  private async send(body: { source: string; stdin?: string; tests?: PyTest[] }) {
    if (!(await this.whenReady()) || !this.frame?.contentWindow) return null;
    const id = this.nextId++;
    return new Promise<Extract<RunnerMessage, { type: "result" }>>((resolve) => {
      this.pending.set(id, resolve);
      this.frame!.contentWindow!.postMessage({ scribePy: 1, type: "run", id, ...body }, "*");
    });
  }

  /** The tests' results, or null when Python could not be loaded (the server marks by reasoning then). */
  async runTests(source: string, tests: PyTest[], timeoutText: string): Promise<PyTestResult[] | null> {
    if (!runnableSource(source)) return tests.map(() => ({ passed: false, error: "" }));
    const msg = await this.send({ source, tests });
    return msg ? testResultsFrom(msg, tests.length, timeoutText) : null;
  }

  /** Runs the program once and returns what it printed. */
  async runProgram(source: string, stdin: string, timeoutText: string): Promise<PyProgramResult | null> {
    if (!runnableSource(source)) return { output: "" };
    const msg = await this.send({ source, stdin });
    return msg ? programResultFrom(msg, timeoutText) : null;
  }
}

let shared: PythonRunner | null = null;

export function pythonRunner(): PythonRunner {
  if (!shared) shared = new PythonRunner();
  return shared;
}
