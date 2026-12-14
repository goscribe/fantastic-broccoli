/**
 * Running a student's Python in their own browser (coding practice).
 *
 * The code is the student's own, but it is still treated as untrusted (it
 * could be pasted from anywhere), and it never runs on Scribe's servers. It
 * runs
 *
 * - in Pyodide (CPython compiled to WebAssembly), pinned to one exact npm
 *   version on jsDelivr;
 * - inside a Web Worker, so an infinite loop never freezes the page: each run
 *   has a time limit and the worker is thrown away (terminated) when it is hit;
 * - and the worker inside an iframe with `sandbox="allow-scripts"` only: an
 *   opaque origin with no access to scribe.study cookies, storage, the page
 *   or the API; no forms, popups, navigation or modals;
 * - under the Content-Security-Policy below: scripts only inline and from the
 *   pinned Pyodide folder, network only to that folder (to load Python
 *   itself), workers only from blob:, nothing else;
 * - talking to the page through a few message shapes (`ready`, `result`,
 *   `error`) that the parent checks for source and shape and never runs.
 *
 * Results only ever change the student's own practice marks (the server
 * re-checks that a run covers exactly the question's tests). Java and
 * pseudocode are not run anywhere: the server's marker reasons about them.
 */

export const PYODIDE_VERSION = "0.27.8";
/** The npm package as jsDelivr serves it (pyodide.js, pyodide.asm.*, python_stdlib.zip, pyodide-lock.json). */
export const PYODIDE_BASE = `https://cdn.jsdelivr.net/npm/pyodide@${PYODIDE_VERSION}/`;

export const PYTHON_SANDBOX = "allow-scripts";

export const PYTHON_CSP =
  "default-src 'none'; " +
  `script-src 'unsafe-inline' 'wasm-unsafe-eval' ${PYODIDE_BASE}; ` +
  `connect-src ${PYODIDE_BASE}; worker-src blob:; ` +
  "style-src 'none'; img-src 'none'; font-src 'none'; form-action 'none'; frame-src 'none'; " +
  "child-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'";

/** Longest one run may take (all of a question's tests) before the worker is stopped. */
export const RUN_TIMEOUT_MS = 5000;
/** Longest loading Python may take on a slow phone before runs are given up on (marked by reasoning instead). */
export const LOAD_TIMEOUT_MS = 45_000;
/** Code larger than this is not run. */
export const MAX_SOURCE_CHARS = 20_000;
/** What a result may carry back (printed output, values, errors). */
export const MAX_TEXT = 2000;
export const MAX_TESTS = 12;

/**
 * The Python side: runs the source once per test in a fresh namespace with
 * the test's stdin, then either evaluates the test's call and compares the
 * value with the expected literal, or compares the printed output. The same
 * rules as inference-backend coding_validator.py (values_equal,
 * normalize_output), so a reference solution that passed there passes here.
 */
export const HARNESS = String.raw`
import sys, io, ast, math, json, traceback

def _norm_out(text):
    lines = [l.rstrip() for l in str(text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    while lines and not lines[-1]:
        lines.pop()
    return "\n".join(lines)

def _eq(got, want):
    if isinstance(got, bool) or isinstance(want, bool):
        return type(got) is type(want) and got == want
    if isinstance(got, (int, float)) and isinstance(want, (int, float)):
        return math.isclose(got, want, rel_tol=1e-9, abs_tol=1e-9)
    if isinstance(got, (list, tuple)) and isinstance(want, (list, tuple)):
        return len(got) == len(want) and all(_eq(a, b) for a, b in zip(got, want))
    return got == want

def _err(e):
    line = None
    for frame in traceback.extract_tb(e.__traceback__):
        if frame.filename == "<your code>":
            line = frame.lineno
    if isinstance(e, SyntaxError) and e.filename == "<your code>":
        line = e.lineno
    msg = e.msg if isinstance(e, SyntaxError) else str(e)
    text = type(e).__name__ + (": " + msg if msg else "")
    return text + (" (line %d)" % line if line else "")

class _Capped(io.StringIO):
    def write(self, s):
        if self.tell() < ${MAX_TEXT * 2}:
            return super().write(s)
        return len(s)

def _exec(source, stdin, name):
    out = _Capped()
    old = sys.stdin, sys.stdout, sys.stderr
    sys.stdin, sys.stdout, sys.stderr = io.StringIO(stdin or ""), out, out
    ns = {"__name__": name}
    try:
        exec(compile(source, "<your code>", "exec"), ns)
        return ns, out, None
    except BaseException as e:
        return ns, out, _err(e)
    finally:
        sys.stdin, sys.stdout, sys.stderr = old

def _clip(s):
    s = str(s)
    return s if len(s) <= ${MAX_TEXT} else s[:${MAX_TEXT}] + "…"

def scribe_run_tests(source, tests_json):
    results = []
    for t in json.loads(tests_json):
        stdin = t.get("stdin") or ""
        if t.get("stdout") is not None and (t.get("stdin") is not None or not t.get("call")):
            ns, out, error = _exec(source, stdin, "__main__")
            if error:
                results.append({"passed": False, "error": _clip(error), "got": _clip(_norm_out(out.getvalue()))})
                continue
            got = _norm_out(out.getvalue())
            results.append({"passed": got == _norm_out(t["stdout"]), "got": _clip(got)})
            continue
        ns, out, error = _exec(source, stdin, "__scribe__")
        if error:
            results.append({"passed": False, "error": _clip(error)})
            continue
        old = sys.stdin, sys.stdout
        sys.stdin, sys.stdout = io.StringIO(stdin), _Capped()
        try:
            value = eval(compile(t.get("call") or "None", "<test>", "eval"), ns)
            want = ast.literal_eval(t.get("expected") or "None")
            results.append({"passed": _eq(value, want), "got": _clip(repr(value))})
        except BaseException as e:
            results.append({"passed": False, "error": _clip(_err(e))})
        finally:
            sys.stdin, sys.stdout = old
    return json.dumps(results)

def scribe_run_program(source, stdin):
    ns, out, error = _exec(source, stdin, "__main__")
    return json.dumps({"output": _clip(_norm_out(out.getvalue())), **({"error": _clip(error)} if error else {})})
`;

/** The worker: loads Pyodide once, then runs jobs one at a time. */
export const WORKER_SOURCE =
  `importScripts(${JSON.stringify(PYODIDE_BASE + "pyodide.js")});` +
  `var ready=loadPyodide({indexURL:${JSON.stringify(PYODIDE_BASE)}}).then(function(py){py.runPython(${JSON.stringify(HARNESS)});postMessage({type:'ready'});return py});` +
  "ready.catch(function(e){postMessage({type:'error',message:String(e&&e.message||e).slice(0,300)})});" +
  "onmessage=function(ev){var j=ev.data;ready.then(function(py){var out;try{" +
  "if(j.tests){out=py.globals.get('scribe_run_tests')(j.source,JSON.stringify(j.tests))}" +
  "else{out=py.globals.get('scribe_run_program')(j.source,j.stdin||'')}" +
  "postMessage({type:'result',id:j.id,data:JSON.parse(out)})}catch(e){postMessage({type:'result',id:j.id,crash:String(e&&e.message||e).slice(0,300)})}})};";

/**
 * The frame: owns the worker, times each job, and on a timeout terminates the
 * worker (the only way to stop a `while True:`) and starts a fresh one.
 */
export const FRAME_RUNTIME =
  "(function(){var W=" + JSON.stringify(WORKER_SOURCE) + ";var url=URL.createObjectURL(new Blob([W],{type:'text/javascript'}));" +
  "var w=null,isReady=false,job=null,queue=[],timer=null;" +
  "function post(m){try{parent.postMessage(Object.assign({scribePy:1},m),'*')}catch(e){}}" +
  "function start(){isReady=false;w=new Worker(url);w.onmessage=function(ev){var m=ev.data||{};" +
  "if(m.type==='ready'){isReady=true;post({type:'ready'});next()}" +
  "else if(m.type==='error'){post({type:'error',message:m.message})}" +
  "else if(m.type==='result'&&job&&m.id===job.id){clearTimeout(timer);post({type:'result',id:job.id,data:m.data,crash:m.crash});job=null;next()}};" +
  "w.onerror=function(e){post({type:'error',message:String(e&&e.message||'worker error').slice(0,300)})}}" +
  "function next(){if(job||!isReady||!queue.length)return;job=queue.shift();w.postMessage(job);" +
  "timer=setTimeout(function(){var id=job&&job.id;job=null;w.terminate();post({type:'result',id:id,timeout:true});start()}," + RUN_TIMEOUT_MS + ")}" +
  "addEventListener('message',function(ev){if(ev.source!==parent)return;var d=ev.data;if(!d||d.scribePy!==1||d.type!=='run')return;" +
  "queue.push({id:d.id,source:String(d.source||''),stdin:d.stdin,tests:d.tests});next()});" +
  "start()})();";

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** The whole document for the runner iframe's srcdoc. */
export function buildPythonFrame(): string {
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(PYTHON_CSP)}">` +
    `<script>${FRAME_RUNTIME.replace(/<\/script/gi, "<\\/script")}</script></head><body></body></html>`
  );
}

export interface PyTest {
  call?: string;
  expected?: string;
  stdin?: string;
  stdout?: string;
}

export interface PyTestResult {
  passed: boolean;
  got?: string;
  error?: string;
}

export interface PyProgramResult {
  output: string;
  error?: string;
}

export type RunnerMessage =
  | { type: "ready" }
  | { type: "error"; message: string }
  | { type: "result"; id: number; timeout?: boolean; crash?: string; data?: unknown };

const clip = (v: unknown) => (typeof v === "string" ? (v.length > MAX_TEXT ? `${v.slice(0, MAX_TEXT)}…` : v) : undefined);

/** A message from the runner frame, or null. Only the frame's own window counts, and only known shapes. */
export function readRunnerMessage(event: { source: unknown; data: unknown }, frameWindow: unknown): RunnerMessage | null {
  if (!frameWindow || event.source !== frameWindow) return null;
  const d = event.data as Record<string, unknown> | null;
  if (!d || typeof d !== "object" || d.scribePy !== 1) return null;
  if (d.type === "ready") return { type: "ready" };
  if (d.type === "error") return { type: "error", message: clip(d.message) ?? "error" };
  if (d.type === "result" && typeof d.id === "number") {
    return {
      type: "result",
      id: d.id,
      ...(d.timeout === true ? { timeout: true } : {}),
      ...(typeof d.crash === "string" ? { crash: clip(d.crash) } : {}),
      ...(d.data !== undefined ? { data: d.data } : {}),
    };
  }
  return null;
}

/** The test results in a result message, one per test (a timeout or crash fails every test). */
export function testResultsFrom(msg: Extract<RunnerMessage, { type: "result" }>, count: number, timeoutText: string): PyTestResult[] {
  if (msg.timeout) return Array.from({ length: count }, () => ({ passed: false, error: timeoutText }));
  if (msg.crash || !Array.isArray(msg.data)) return Array.from({ length: count }, () => ({ passed: false, error: msg.crash ?? "error" }));
  const rows = msg.data as unknown[];
  return Array.from({ length: count }, (_, i) => {
    const r = (rows[i] ?? {}) as Record<string, unknown>;
    const got = clip(r.got);
    const error = clip(r.error);
    return { passed: r.passed === true, ...(got !== undefined ? { got } : {}), ...(error ? { error } : {}) };
  });
}

/** A plain run's printed output and error, if any. */
export function programResultFrom(msg: Extract<RunnerMessage, { type: "result" }>, timeoutText: string): PyProgramResult {
  if (msg.timeout) return { output: "", error: timeoutText };
  if (msg.crash) return { output: "", error: msg.crash };
  const d = (msg.data ?? {}) as Record<string, unknown>;
  const error = clip(d.error);
  return { output: clip(d.output) ?? "", ...(error ? { error } : {}) };
}

/** Whether this source may be run at all (size cap, something there). */
export function runnableSource(source: string): boolean {
  return typeof source === "string" && source.trim().length > 0 && source.length <= MAX_SOURCE_CHARS;
}
