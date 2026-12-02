/**
 * Starts the onboarding preview inside its frame (loaded by
 * src/instrumentation-client.ts only when the head script set
 * `window.__scribePreview`): installs the preview server as the frame's
 * fetch, sends the parent a line per request, and takes the step the admin
 * jumped to (a tap on the first tile, one of the own-notes buttons).
 */
import { apiUrl } from "../api/config";
import { PREVIEW_MESSAGE, type PreviewConfig } from "./config";
import { createPreviewServer, type PreviewLogEntry } from "./mock-server";

type Queued = [RequestInfo | URL, RequestInit | undefined, (r: Response) => void, (e: unknown) => void];

interface PreviewGlobal {
  config: PreviewConfig;
  realFetch: typeof fetch;
  queue: Queued[];
  handle: ((input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) | null;
}

const post = (data: Record<string, unknown>) => {
  try {
    window.parent.postMessage({ type: PREVIEW_MESSAGE, ...data }, window.location.origin);
  } catch {
    /* the parent is gone */
  }
};

/** Clicks the first match once it is on screen (the step the admin jumped to). */
function clickWhenShown(selector: string, timeoutMs = 20_000) {
  const started = Date.now();
  const tick = () => {
    // The first one on screen: some are drawn twice, one for a phone and one for a laptop, with one hidden.
    const el = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((x) => x.offsetParent !== null);
    if (el) {
      el.click();
      return;
    }
    if (Date.now() - started < timeoutMs) setTimeout(tick, 150);
  };
  setTimeout(tick, 300);
}

export function startPreviewRuntime() {
  const g = (window as unknown as { __scribePreview?: PreviewGlobal }).__scribePreview;
  if (!g || g.handle) return;
  const server = createPreviewServer({
    config: g.config,
    apiUrl,
    origin: window.location.origin,
    realFetch: g.realFetch,
    onLog: (entry: PreviewLogEntry) => {
      if (entry.route !== "same-origin") post({ event: "request", entry });
    },
  });
  g.handle = server.handle;
  for (const [input, init, resolve, reject] of g.queue.splice(0)) server.handle(input, init).then(resolve, reject);

  window.addEventListener("message", (e) => {
    if (e.origin !== window.location.origin || e.source !== window.parent) return;
    const data = e.data as { type?: string; cmd?: string } | null;
    if (data?.type === PREVIEW_MESSAGE && data.cmd === "release") server.release();
  });

  post({ event: "ready", path: window.location.pathname });
  const step = g.config.step;
  if (step === "tap") clickWhenShown("[data-course-tile] button");
  else if (step === "upload" || step === "paste" || step === "topic") clickWhenShown(`[data-own-notes="${step}"]`);
}

/** Tells the parent where the frame is (client-side navigations included). */
export function reportNavigation(url: string) {
  post({ event: "navigate", path: url });
}
