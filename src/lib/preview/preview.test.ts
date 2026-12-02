import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import superjson from "superjson";
import { PREVIEW_STORAGE_KEY, SIGNUP_COURSE_STORAGE_KEY, makePreviewConfig, previewInitScript, previewPath, type PreviewConfig } from "./config";
import { createPreviewServer } from "./mock-server";
import { summarizePreviewLog } from "./log";
import { adminGate } from "../admin-gate";
import { SIGNUP_COURSE_KEY } from "../known-course";

const API = "https://api.example.test";
const ORIGIN = "https://app.example.test";

const config = (over: Partial<PreviewConfig> = {}): PreviewConfig =>
  ({ ...makePreviewConfig({ real: false, name: "Maya", region: "UK", board: null, knownCourse: null, step: "first", genSeconds: 5, hold: false }, "n1", 0), ...over });

const LIST = [
  { id: "aqa-gcse-biology", title: "AQA GCSE Biology", board: "GCSE", boardName: "AQA", subject: "Biology", qualification: "GCSE", unitCount: 1, topicCount: 1 },
];
const COURSE = { ...LIST[0], specRef: "", unitLabel: "Unit", version: 1, sourceNote: "", units: [{ id: "u1", code: "1", name: "Cells", topics: [{ id: "t1", code: "1.1", name: "Cell structure", objectives: [] }] }] };

/** A fake network that records every request the preview server lets out. */
function network() {
  const sent: { url: string; method: string; credentials?: RequestCredentials }[] = [];
  const realFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    sent.push({ url, method: (init?.method ?? "GET").toUpperCase(), credentials: init?.credentials });
    const path = new URL(url).pathname.replace(/^\/trpc\//, "");
    const value = path === "course.list" ? LIST : path === "course.get" ? COURSE : path === "auth.getSession" ? { user: { id: "admin", name: "Founder", role: { name: "System Admin" } } } : { ok: true };
    return new Response(JSON.stringify({ result: { data: superjson.serialize(value) } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { sent, realFetch };
}

const call = async (handle: (i: RequestInfo | URL, init?: RequestInit) => Promise<Response>, path: string, kind: "query" | "mutation", input?: unknown) => {
  const serialized = JSON.stringify(superjson.serialize(input));
  const res =
    kind === "query"
      ? await handle(`${API}/trpc/${path}?input=${encodeURIComponent(serialized)}`, { credentials: "include" })
      : await handle(`${API}/trpc/${path}`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: serialized });
  const body = (await res.json()) as { result?: { data: unknown }; error?: unknown };
  return body.result ? superjson.deserialize(body.result.data as Parameters<typeof superjson.deserialize>[0]) : { error: body.error };
};

test("mock mode: a whole first run sends no write, no event and nothing with the admin's cookies", async () => {
  const { sent, realFetch } = network();
  const log: string[] = [];
  let clock = 1_000_000;
  const server = createPreviewServer({ config: config(), apiUrl: API, origin: ORIGIN, realFetch, now: () => clock, sleep: async () => {}, onLog: (e) => log.push(`${e.route} ${e.path}`) });
  const h = server.handle;

  const session = (await call(h, "auth.getSession", "query")) as { user: { name: string; role: unknown } };
  assert.equal(session.user.name, "Maya");
  assert.equal(session.user.role, null);
  assert.deepEqual(((await call(h, "home.summary", "query")) as { action: { kind: string } }).action, { kind: "first_run" });
  await call(h, "activity.track", "mutation", { event: "first_run.viewed", props: {} });
  await call(h, "activity.pageView", "mutation", { path: "/" });
  assert.equal(((await call(h, "course.list", "query")) as unknown[]).length, 1);
  const started = (await call(h, "course.startTopic", "mutation", { courseId: "aqa-gcse-biology", topicId: "t1" })) as { workspaceId: string; sessionId: string };
  assert.match(started.sessionId, /^preview-/);
  // Writing: the wait screen.
  const waiting = (await call(h, "studySession.get", "query", { sessionId: started.sessionId })) as { generating: boolean; title: string };
  assert.equal(waiting.generating, true);
  assert.equal(waiting.title, "Cell structure");
  clock += 6_000;
  const ready = (await call(h, "studySession.get", "query", { sessionId: started.sessionId })) as { generating: boolean; activities: { id: string; content: { questions: unknown[] } }[] };
  assert.equal(ready.generating, false);
  assert.equal(ready.activities[0].content.questions.length, 5);
  const activityId = ready.activities[0].id;
  await call(h, "studySession.saveActivityDraft", "mutation", { activityId, draft: { answersByQ: [1, 2, 0, 0, 2] } });
  await call(h, "studySession.updateActivityStatus", "mutation", { activityId, status: "COMPLETED" });
  const stats = (await call(h, "studySession.getStats", "query", { sessionId: started.sessionId })) as { answered: number; correct: number };
  assert.deepEqual([stats.answered, stats.correct], [5, 5]);
  // Own notes: a subject, an upload to storage, a paste, a session, and something unknown.
  const ws = (await call(h, "workspace.create", "mutation", { name: "My notes" })) as { id: string };
  const urls = (await call(h, "workspace.uploadFiles", "mutation", { id: ws.id, files: [{ filename: "a.pdf", contentType: "application/pdf", size: 1 }] })) as { uploadUrl: string }[];
  const put = await h(urls[0].uploadUrl, { method: "PUT", body: "x" });
  assert.equal(put.status, 200);
  await call(h, "workspace.uploadAndAnalyzeMediaConcurrent", "mutation", { workspaceId: ws.id, files: [] });
  await call(h, "workspace.addPastedText", "mutation", { workspaceId: ws.id, text: "x".repeat(200) });
  await call(h, "studySession.pregenerate", "mutation", { workspaceId: ws.id, title: "My notes" });
  await call(h, "studySession.create", "mutation", { workspaceId: ws.id, title: "My notes" });
  await call(h, "some.futureWrite", "mutation", { anything: true });
  // Analytics off-origin, and a batched request mixing a catalogue read with an event.
  await h("https://www.google-analytics.com/g/collect?x=1", { method: "POST", body: "x" });
  const batch = await h(`${API}/trpc/course.get,activity.track?batch=1`, { method: "POST", body: JSON.stringify({ 0: superjson.serialize({ courseId: "aqa-gcse-biology" }), 1: superjson.serialize({ event: "quick5.started" }) }) });
  assert.equal(batch.status, 200);

  // The only requests that left: anonymous GETs of the public catalogue.
  assert.ok(sent.length > 0);
  for (const r of sent) {
    assert.equal(r.method, "GET", r.url);
    assert.equal(r.credentials, "omit", r.url);
    assert.match(new URL(r.url).pathname, /^\/trpc\/course\.(list|get)$/, r.url);
  }
  assert.ok(log.includes("dropped activity.track"));
  assert.ok(log.includes("dropped activity.pageView"));
  assert.ok(log.includes("blocked www.google-analytics.com"));
  assert.equal(summarizePreviewLog(log.map((l) => ({ route: l.split(" ")[0] as never, path: l.split(" ")[1], method: "GET" }))).real, 0);
});

test("mock mode: the steps that open a session are seeded in that state", async () => {
  const { sent, realFetch } = network();
  for (const step of ["wait", "question", "end"] as const) {
    const server = createPreviewServer({ config: config({ step }), apiUrl: API, origin: ORIGIN, realFetch, sleep: async () => {} });
    assert.equal(previewPath(step), "/workspace/preview-subject/session/preview-session");
    const s = (await call(server.handle, "studySession.get", "query", { sessionId: "preview-session" })) as { generating: boolean; status: string };
    assert.equal(s.generating, step === "wait");
    assert.equal(s.status, step === "end" ? "COMPLETED" : "PENDING");
  }
  assert.ok(sent.every((r) => r.credentials === "omit" && r.method === "GET"));
});

test("mock mode: 'stay on each wait' holds the claim until Continue", async () => {
  const { realFetch } = network();
  const server = createPreviewServer({ config: config({ hold: true }), apiUrl: API, origin: ORIGIN, realFetch, sleep: async () => {} });
  let done = false;
  const claim = call(server.handle, "course.startTopic", "mutation", { courseId: "aqa-gcse-biology", topicId: "t1" }).then(() => (done = true));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(done, false);
  server.release();
  await claim;
  assert.equal(done, true);
});

test("real mode: writes go to the admin's account, funnel events never do, and the account looks brand new", async () => {
  const { sent, realFetch } = network();
  const server = createPreviewServer({ config: config({ real: true, name: "Sam" }), apiUrl: API, origin: ORIGIN, realFetch, sleep: async () => {} });
  await call(server.handle, "activity.track", "mutation", { event: "first_run.viewed" });
  await call(server.handle, "activity.pageView", "mutation", { path: "/" });
  assert.equal(sent.length, 0);
  const me = (await call(server.handle, "auth.getSession", "query")) as { user: { name: string; role: unknown } };
  assert.equal(me.user.name, "Sam");
  assert.equal(me.user.role, null);
  assert.deepEqual(((await call(server.handle, "home.summary", "query")) as { subjects: unknown[] }).subjects, []);
  await call(server.handle, "course.startTopic", "mutation", { courseId: "aqa-gcse-biology", topicId: "t1" });
  const start = sent.find((r) => r.url.endsWith("/trpc/course.startTopic"));
  assert.ok(start);
  assert.equal(start.method, "POST");
  assert.equal(start.credentials, "include");
  assert.ok(!sent.some((r) => /activity\.(track|pageView)|home\.summary/.test(r.url)));
});

/** Runs the head script in a fake browser window. */
function boot({ framed = true, parentPath = "/admin/onboarding", parentOrigin = ORIGIN, stored = JSON.stringify(config()) as string | null } = {}) {
  const realStore = new Map<string, string>(stored ? [[PREVIEW_STORAGE_KEY, stored]] : []);
  const realLocal = { getItem: (k: string) => (k === "theme" ? "dark" : null), setItem: () => { throw new Error("touched the real localStorage"); } };
  const fetched: string[] = [];
  const win: Record<string, unknown> = {};
  const parent = { location: { origin: parentOrigin, pathname: parentPath } };
  Object.assign(win, {
    location: { origin: ORIGIN, host: "app.example.test", href: `${ORIGIN}/` },
    sessionStorage: { getItem: (k: string) => realStore.get(k) ?? null, setItem: (k: string, v: string) => realStore.set(k, v) },
    localStorage: realLocal,
    fetch: (u: string) => {
      fetched.push(String(u));
      return Promise.resolve("real");
    },
    navigator: { sendBeacon: () => { fetched.push("beacon"); return true; } },
    document: { documentElement: { attrs: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attrs[k] = v; } } },
    URL,
    Object,
    JSON,
    String,
    Promise,
    Error,
  });
  win.window = win;
  win.self = win;
  win.top = framed ? parent : win;
  win.parent = framed ? parent : win;
  runInNewContext(previewInitScript, win);
  return { win, fetched };
}

test("the head script turns preview on only inside a frame of /admin/onboarding", () => {
  assert.equal(boot({ framed: false }).win.__scribePreview, undefined);
  assert.equal(boot({ parentPath: "/admin/users" }).win.__scribePreview, undefined);
  assert.equal(boot({ parentPath: "/" }).win.__scribePreview, undefined);
  const { win } = boot();
  assert.ok(win.__scribePreview);
});

test("in the preview frame, fetch waits for the preview server and storage is the frame's own", async () => {
  const { win, fetched } = boot();
  const local = win.localStorage as Storage;
  local.setItem(SIGNUP_COURSE_STORAGE_KEY, "x"); // would throw on the real one
  assert.equal(local.getItem("theme"), null); // the admin's own flags are not read
  const pending = (win.fetch as typeof fetch)(`${API}/trpc/activity.track`, { method: "POST" });
  (win.navigator as Navigator).sendBeacon("https://x.test", "y");
  assert.deepEqual(fetched, []);
  const g = win.__scribePreview as { queue: unknown[] };
  assert.equal(g.queue.length, 1);
  assert.ok(pending instanceof Promise);
  assert.equal(win["ga-disable-AW-18375140054"], true);
});

test("a frame of the preview page whose config is missing or broken fails closed", async () => {
  for (const stored of [null, "{not json", JSON.stringify({ v: 2 })]) {
    const { win, fetched } = boot({ stored });
    assert.equal(win.__scribePreview, undefined);
    await assert.rejects((win.fetch as typeof fetch)(`${API}/trpc/course.startTopic`, { method: "POST" }));
    assert.deepEqual(fetched, []);
  }
});

test("the known course is seeded under the key lib/known-course reads", () => {
  assert.equal(SIGNUP_COURSE_STORAGE_KEY, SIGNUP_COURSE_KEY);
  const c = makePreviewConfig({ real: false, name: "  ", region: "US", board: null, knownCourse: "ap-biology", step: "first", genSeconds: 1000, hold: false }, "n", 5);
  assert.equal(c.name, "Maya");
  assert.equal(c.genSeconds, 120);
  assert.deepEqual(JSON.parse(c.local![SIGNUP_COURSE_KEY]), { courseId: "ap-biology", at: 5 });
});

test("admin-only: /admin pages render for System Admins only, and the preview page is one of them", () => {
  assert.equal(adminGate(undefined, true), "loading");
  assert.equal(adminGate(null, false), "denied");
  assert.equal(adminGate({ isAdmin: false }, false), "denied");
  assert.equal(adminGate({}, false), "denied");
  assert.equal(adminGate({ isAdmin: true }, false), "allowed");
  const root = new URL("../../", import.meta.url).pathname;
  // Under src/app/admin, so the admin layout's AdminShell guards it; listed in the admin navigation.
  assert.ok(existsSync(`${root}app/admin/onboarding/page.tsx`));
  assert.match(readFileSync(`${root}app/admin/layout.tsx`, "utf8"), /<AdminShell>/);
  assert.match(readFileSync(`${root}components/admin/admin-shell.tsx`, "utf8"), /href: "\/admin\/onboarding"/);
  // The frame is told it may run only by that page.
  assert.match(previewInitScript, /"\/admin\/onboarding"/);
});
