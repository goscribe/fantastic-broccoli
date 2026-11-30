/**
 * The sandbox for model-written visuals (3D and interactive figures in
 * readings). The code is UNTRUSTED: the student's own material can steer the
 * model that wrote it, so it runs
 *
 * - in an iframe with `sandbox="allow-scripts"` only: an opaque origin with
 *   no access to scribe.study cookies, storage, the page or the API; no
 *   forms, popups, top navigation or modals;
 * - from `srcdoc`, under the Content-Security-Policy below: no network at all
 *   (`connect-src 'none'`), scripts only inline plus the pinned library URLs
 *   (exact versions, Subresource Integrity), images only data:/blob:;
 * - talking to the page through three messages only (`ready`, `resize`,
 *   `error`), which the parent checks for source and shape and never runs.
 *
 * The inference backend (visual_code.py) lints the code and, where it can,
 * runs it headless before it is stored; it holds the same CSP and library
 * list (a test here pins them). Every visual carries a static SVG (and
 * sometimes PNG) fallback with alt text, shown on phones without WebGL, in
 * print, when the frame errors or does not render in time.
 */

export const PINNED_LIBS = {
  three: {
    url: "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js",
    integrity: "sha384-qOkzR5Ke/XkQxuGVJ9hpFEpDlcoLtWwVYhnJf06cLIZa2vaIptSqaubivErzmD5O",
  },
  d3: {
    url: "https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js",
    integrity: "sha384-CjloA8y00+1SDAUkjs099PVfnY2KmDC2BZnws9kh8D/lX1s46w6EPhpXdqMfjK6i",
  },
  plotly: {
    url: "https://cdn.jsdelivr.net/npm/plotly.js-dist-min@2.35.2/plotly.min.js",
    integrity: "sha384-cCVCZkAjYNxaYKbM8lsArLznDF/SvMFr1jcZrvOpSTCa0W40ZAdLzHCEulnUa5i7",
  },
  katex: {
    url: "https://cdn.jsdelivr.net/npm/katex@0.17.0/dist/katex.min.js",
    integrity: "sha384-AtrdNsnxl/75rvBneBVH7DtOvCxSVahR2zWqle1coBKd8DEmLoviqNeJSx64gNAs",
  },
} as const;

export type VisualLib = keyof typeof PINNED_LIBS;

export const VISUAL_SANDBOX = "allow-scripts";

export const VISUAL_CSP =
  "default-src 'none'; " +
  `script-src 'unsafe-inline' ${Object.values(PINNED_LIBS).map((l) => l.url).join(" ")}; ` +
  "style-src 'unsafe-inline'; img-src data: blob:; font-src data:; " +
  "connect-src 'none'; form-action 'none'; frame-src 'none'; child-src 'none'; " +
  "worker-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'";

/** Longest the frame may take to say it has rendered before its fallback is shown. */
export const READY_TIMEOUT_MS = 4000;
/** Model-written visuals shown live per reading; any more show their fallback. */
export const MAX_LIVE_VISUALS_PER_READING = 2;
/** Code larger than this is not run (the backend caps it at 30 KB). */
export const MAX_CODE_BYTES = 30_000;
export const MIN_HEIGHT = 120;
export const MAX_HEIGHT = 720;

/** The in-frame runtime: ScribeViz.ready / resize / orbit (drag and touch rotate) and error reporting. */
export const FRAME_RUNTIME =
  "(function(){var sent=false;function post(m){try{window.parent.postMessage(Object.assign({scribeViz:1},m),'*')}catch(e){}}" +
  "function height(){return Math.ceil(document.documentElement.scrollHeight)}" +
  "window.ScribeViz={ready:function(){if(sent)return;sent=true;post({type:'ready',height:height()})}," +
  "resize:function(){post({type:'resize',height:height()})}," +
  "orbit:function(el,onRotate){var d=false,x=0,y=0;el.style.touchAction='none';" +
  "el.addEventListener('pointerdown',function(e){d=true;x=e.clientX;y=e.clientY;el.setPointerCapture(e.pointerId)});" +
  "el.addEventListener('pointermove',function(e){if(!d)return;onRotate((e.clientX-x)*0.01,(e.clientY-y)*0.01);x=e.clientX;y=e.clientY});" +
  "el.addEventListener('pointerup',function(){d=false});el.addEventListener('pointercancel',function(){d=false})}};" +
  "window.addEventListener('error',function(e){post({type:'error',message:String(e&&e.message||'error').slice(0,200)})});" +
  "if(typeof ResizeObserver!=='undefined')new ResizeObserver(function(){if(sent)window.ScribeViz.resize()}).observe(document.documentElement);})();";

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** The whole document for the iframe's srcdoc. Unknown libraries are left out. */
export function buildVisualDocument(code: string, libs: readonly string[] = []): string {
  const tags = libs
    .filter((l): l is VisualLib => Object.prototype.hasOwnProperty.call(PINNED_LIBS, l))
    .map((l) => `<script src="${PINNED_LIBS[l].url}" integrity="${PINNED_LIBS[l].integrity}" crossorigin="anonymous"></script>`)
    .join("");
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(VISUAL_CSP)}">` +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<style>html,body{margin:0;padding:0;background:#fff;color:#131118;font:14px system-ui,sans-serif}" +
    "canvas,svg{max-width:100%;display:block}</style>" +
    `<script>${FRAME_RUNTIME}</script>${tags}</head><body>${code}</body></html>`
  );
}

export type VisualMessage =
  | { type: "ready"; height: number }
  | { type: "resize"; height: number }
  | { type: "error"; message: string };

/**
 * A message from a visual's frame, or null. Only the frame's own window
 * counts (`source`), only the three known shapes are accepted, and nothing
 * in it is ever evaluated: heights are clamped numbers, messages are text.
 */
export function readVisualMessage(event: { source: unknown; data: unknown }, frameWindow: unknown): VisualMessage | null {
  if (!frameWindow || event.source !== frameWindow) return null;
  const d = event.data as Record<string, unknown> | null;
  if (!d || typeof d !== "object" || d.scribeViz !== 1 || typeof d.type !== "string") return null;
  if ((d.type === "ready" || d.type === "resize") && typeof d.height === "number" && Number.isFinite(d.height)) {
    return { type: d.type, height: Math.min(Math.max(Math.round(d.height), MIN_HEIGHT), MAX_HEIGHT) };
  }
  if (d.type === "error") return { type: "error", message: typeof d.message === "string" ? d.message.slice(0, 200) : "error" };
  return null;
}

/** Whether a static SVG fallback is safe to inline (no scripts, events, external references). */
export function safeFallbackSvg(svg: string | undefined | null): string | null {
  const s = (svg ?? "").trim();
  if (!s.startsWith("<svg") || s.length > 20_000) return null;
  if (/<\s*(?:script|foreignObject|iframe|image|use|a)\b|\bon\w+\s*=|javascript:|(?:https?:)?\/\/(?!www\.w3\.org)/i.test(s)) return null;
  return s;
}

export type VisualState = "idle" | "loading" | "live" | "fallback";

export type VisualEvent =
  | { kind: "visible" }
  | { kind: "message"; message: VisualMessage }
  | { kind: "timeout" }
  | { kind: "no-webgl" };

/** The frame's lifecycle: created when near the viewport, live once ready, fallback on error, timeout or no WebGL. */
export function nextVisualState(state: VisualState, event: VisualEvent): VisualState {
  if (state === "fallback") return "fallback";
  if (event.kind === "no-webgl") return "fallback";
  if (event.kind === "visible") return state === "idle" ? "loading" : state;
  if (event.kind === "timeout") return state === "loading" ? "fallback" : state;
  if (event.message.type === "error") return "fallback";
  if (event.message.type === "ready") return state === "loading" ? "live" : state;
  return state;
}

/** Whether the code may run at all (size cap). */
export function runnableCode(code: string): boolean {
  return typeof code === "string" && code.trim().length > 0 && new TextEncoder().encode(code).length <= MAX_CODE_BYTES;
}
