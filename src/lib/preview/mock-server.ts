/**
 * The preview frame's only way to the network (see config.ts). Every `fetch`
 * in an onboarding preview frame lands in `handle`.
 *
 * Mock mode (the default) answers everything itself:
 * - tRPC calls to the API get a mock answer: a brand-new student, a subject
 *   and a Quick 5 kept in memory, sample questions (samples.ts). Nothing is
 *   written anywhere and no model is called.
 * - Funnel and page-view events (`activity.track`, `activity.pageView`,
 *   `publicNotes.track`) are dropped.
 * - The one exception is the public catalogue (`course.list`, `course.get`):
 *   read from the API without cookies (anonymous, read-only, not logged), so
 *   the tiles are the real courses.
 * - Anything else off this origin (storage uploads, analytics) gets an empty
 *   200 and is never sent.
 *
 * Real mode ("Use real generation") sends requests to the API on the admin's
 * own account, except the funnel events (still dropped) and the reads that
 * make the account look brand new (the session's name, home.summary,
 * streak.get, course.mine), which are answered here. System Admin accounts are
 * already left out of every product metric on the server.
 *
 * Pure apart from the injected `realFetch`, so it is tested (preview.test.ts).
 */
import superjson from "superjson";
import type { CatalogBoard, Course, CourseSummary } from "../api/courses";
import { familyFor } from "../subject-family";
import { boardOrder } from "../courses";
import { BOARD_ORDER } from "../courses";
import { PREVIEW_SESSION_ID, PREVIEW_WORKSPACE_ID, REGION_ENV, type PreviewConfig } from "./config";
import { sampleQuestions, type SampleQuestion } from "./samples";

/** What happened to one request. */
export type PreviewRoute =
  /** Answered here; nothing left the browser. */
  | "mock"
  /** A funnel / page-view event, dropped. */
  | "dropped"
  /** The public catalogue, read anonymously. */
  | "catalogue"
  /** Real mode: sent to the API on the admin's account. */
  | "real"
  /** This app's own pages and assets. */
  | "same-origin"
  /** Off-origin (uploads, analytics) in mock mode: answered with an empty 200, never sent. */
  | "blocked";

export interface PreviewLogEntry {
  path: string;
  route: PreviewRoute;
  method: string;
}

/** Events that feed the funnel and metrics: never sent from a preview, in either mode. */
export const DROPPED_PATHS = new Set(["activity.track", "activity.pageView", "publicNotes.track"]);
/** Public, read-only catalogue reads that may go to the API (without cookies) in mock mode. */
export const CATALOGUE_PATHS = new Set(["course.list", "course.get"]);
/** Real mode: reads answered here so the admin's account looks like a brand-new student's. */
export const FRESH_STUDENT_PATHS = new Set(["auth.getSession", "home.summary", "streak.get", "course.mine"]);

export interface PreviewServerDeps {
  config: PreviewConfig;
  apiUrl: string;
  origin: string;
  realFetch: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onLog?: (entry: PreviewLogEntry) => void;
}

interface MockSession {
  id: string;
  workspaceId: string;
  title: string;
  courseTopic: string | null;
  createdAt: number;
  /** When the questions are written; null while held. */
  readyAt: number | null;
  questions: SampleQuestion[];
  answers: (number | null)[];
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  family: string;
}

interface MockWorkspace {
  id: string;
  title: string;
  courseId: string | null;
  createdAt: number;
  uploads: { id: string; name: string }[];
}

class PreviewError extends Error {
  readonly code: string;
  constructor(message: string, code = "NOT_FOUND") {
    super(message);
    this.code = code;
  }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The tRPC error envelope (superjson-serialized, as the server's transformer sends it). */
const errorEnvelope = (path: string, message: string, code: string) => ({
  error: superjson.serialize({ message, code: -32603, data: { code, httpStatus: code === "NOT_FOUND" ? 404 : 500, path } }),
});

function requestParts(input: RequestInfo | URL, init?: RequestInit): { url: string; method: string; body: Promise<string | null> } {
  if (typeof input === "string" || input instanceof URL) {
    const body = init?.body;
    return { url: String(input), method: (init?.method ?? "GET").toUpperCase(), body: Promise.resolve(typeof body === "string" ? body : null) };
  }
  const req = input as Request;
  return { url: req.url, method: (init?.method ?? req.method ?? "GET").toUpperCase(), body: req.method === "GET" ? Promise.resolve(null) : req.clone().text() };
}

export function createPreviewServer(deps: PreviewServerDeps) {
  const { config, apiUrl, origin, realFetch } = deps;
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = (path: string, route: PreviewRoute, method: string) => deps.onLog?.({ path, route, method });
  const trpcBase = `${apiUrl.replace(/\/$/, "")}/trpc/`;

  const workspaces = new Map<string, MockWorkspace>();
  const sessions = new Map<string, MockSession>();
  /** Holds released by "Continue" on the admin page. */
  let holds: (() => void)[] = [];
  let seq = 0;
  const newId = (kind: string) => `preview-${kind}-${++seq}`;

  // ---------- the public catalogue, read anonymously ----------
  const catalogue = new Map<string, Promise<unknown>>();
  const readCatalogue = (path: string, input: unknown): Promise<unknown> => {
    const key = `${path}:${JSON.stringify(input ?? null)}`;
    let hit = catalogue.get(key);
    if (!hit) {
      const qs = input === undefined || input === null ? "" : `?input=${encodeURIComponent(JSON.stringify(superjson.serialize(input)))}`;
      hit = realFetch(`${trpcBase}${path}${qs}`, { credentials: "omit" })
        .then((r) => r.json())
        .then((body: { result?: { data: unknown } }) => {
          if (!body.result) throw new PreviewError(`${path} failed`, "INTERNAL_SERVER_ERROR");
          return superjson.deserialize(body.result.data as Parameters<typeof superjson.deserialize>[0]);
        });
      hit.catch(() => catalogue.delete(key));
      catalogue.set(key, hit);
    }
    log(path, "catalogue", "GET");
    return hit;
  };
  const courseList = () => readCatalogue("course.list", undefined) as Promise<CourseSummary[]>;
  const course = (courseId: string) => readCatalogue("course.get", { courseId }) as Promise<Course>;

  /** The course a seeded step shows: the known course, else the first of the student's board. */
  const seedCourse = async (): Promise<Course | null> => {
    const list = await courseList().catch(() => [] as CourseSummary[]);
    const env = REGION_ENV[config.region];
    const order: CatalogBoard[] = config.board ? [config.board, ...BOARD_ORDER.filter((b) => b !== config.board)] : boardOrder(env.locale, env.timeZone);
    const pick = list.find((c) => c.id === config.knownCourse) ?? order.map((b) => list.find((c) => c.board === b)).find(Boolean);
    return pick ? course(pick.id).catch(() => null) : null;
  };

  const firstTopicOf = (c: Course) => c.units.flatMap((u) => u.topics).find((t) => !t.locked && !t.hlOnly) ?? c.units[0]?.topics[0];

  const genMs = () => config.genSeconds * 1000;
  const makeSession = (workspaceId: string, title: string, family: string, courseTopic: string | null, id = newId("session")): MockSession => {
    const s: MockSession = { id, workspaceId, title, courseTopic, createdAt: now(), readyAt: config.hold ? null : now() + genMs(), questions: sampleQuestions(familyFor(family)), answers: [null, null, null, null, null], status: "PENDING", family };
    sessions.set(id, s);
    return s;
  };
  const makeWorkspace = (title: string, courseId: string | null = null, id = newId("subject")): MockWorkspace => {
    const w: MockWorkspace = { id, title, courseId, createdAt: now(), uploads: [] };
    workspaces.set(id, w);
    return w;
  };

  /** The steps that open a session directly get one, in the state the step shows. */
  let seeding: Promise<void> | null = null;
  const seed = (): Promise<void> => {
    seeding ??= (async () => {
      if (sessions.has(PREVIEW_SESSION_ID)) return;
      const c = await seedCourse();
      const topic = c ? firstTopicOf(c) : undefined;
      const title = topic?.name ?? "Your first 5 questions";
      makeWorkspace(c?.title ?? "My subject", c?.id ?? null, PREVIEW_WORKSPACE_ID);
      const s = makeSession(PREVIEW_WORKSPACE_ID, title, c?.subject ?? c?.title ?? "", c && topic ? `${c.id}:${topic.id}` : null, PREVIEW_SESSION_ID);
      if (config.step === "question" || config.step === "end") s.readyAt = now() - 1;
      if (config.step === "end") {
        s.answers = s.questions.map((x, i) => (i < 4 ? x.correctIndex : (x.correctIndex + 1) % x.options.length));
        s.status = "COMPLETED";
      }
    })();
    return seeding;
  };

  /** Waits like the server would; held until "Continue" when the admin asked to stay on each wait. */
  const claimWait = async () => {
    if (config.hold) await new Promise<void>((r) => holds.push(r));
    else await sleep(1400);
  };

  const ready = (s: MockSession) => s.readyAt !== null && now() >= s.readyAt;

  const apiSession = (s: MockSession) => {
    const done = ready(s);
    const elapsed = now() - s.createdAt;
    const total = s.readyAt === null ? Infinity : Math.max(1, s.readyAt - s.createdAt);
    const frac = Math.min(0.99, elapsed / total);
    const stage = frac < 0.25 ? "gathering" : frac < 0.35 ? "outlining" : frac < 0.85 ? "generating" : "verifying";
    const at = new Date(s.createdAt);
    const answered = s.answers.filter((a) => a !== null).length;
    const activity = {
      id: `${s.id}-quick5`,
      sessionId: s.id,
      type: "MCQ",
      title: `Quick 5: ${s.title}`,
      description: null,
      content: { type: "mcq", questions: s.questions.map((x) => ({ ...x })) },
      order: 0,
      status: s.status === "COMPLETED" ? "COMPLETED" : answered > 0 ? "IN_PROGRESS" : "PENDING",
      estimatedMinutes: 3,
      timeSpentSeconds: s.status === "COMPLETED" ? 140 : null,
      meta: answered > 0 ? { draft: { answersByQ: s.answers } } : null,
      highlights: [],
      createdAt: at,
      updatedAt: new Date(now()),
    };
    return {
      id: s.id,
      workspaceId: s.workspaceId,
      userId: "preview-student",
      title: s.title,
      description: null,
      depth: "LIGHT",
      durationMinutes: 15,
      status: s.status,
      progress: s.status === "COMPLETED" ? 100 : 0,
      generating: !done,
      generationProgress: done
        ? null
        : { stage, completed: stage === "generating" ? 0 : undefined, total: stage === "generating" ? 1 : undefined, activities: stage === "gathering" ? [] : [{ title: activity.title, type: "mcq" }], finished: [], startedAt: at.toISOString(), updatedAt: new Date(now()).toISOString() },
      quickStart: true,
      confidenceBefore: null,
      courseTopic: s.courseTopic,
      paperFocus: null,
      mode: null,
      subject: s.family || null,
      examBoard: null,
      syllabus: null,
      topics: null,
      startDate: at,
      endDate: s.status === "COMPLETED" ? new Date(now()) : null,
      createdAt: at,
      updatedAt: new Date(now()),
      activities: done ? [activity] : [],
      comments: [],
    };
  };

  const apiWorkspace = (w: MockWorkspace) => ({
    id: w.id,
    title: w.title,
    folderId: null,
    icon: null,
    color: null,
    coverUrl: null,
    subjectFamily: familyFor(w.title),
    courseId: w.courseId,
    updatedAt: new Date(w.createdAt),
    createdAt: new Date(w.createdAt),
    uploads: [],
    owner: { id: "preview-student", name: config.name, email: "preview@example.invalid", image: null },
    members: [],
  });

  const getSession = async (id: string) => {
    if (id === PREVIEW_SESSION_ID) await seed();
    const s = sessions.get(id);
    if (!s) throw new PreviewError("Session not found");
    return s;
  };
  const getWorkspace = async (id: string) => {
    if (id === PREVIEW_WORKSPACE_ID) await seed();
    const w = workspaces.get(id);
    if (!w) throw new PreviewError("Subject not found");
    return w;
  };
  const sessionByActivity = (activityId: string) => [...sessions.values()].find((s) => `${s.id}-quick5` === activityId);

  const stats = (s: MockSession) => {
    const answered = s.answers.filter((a) => a !== null).length;
    const correct = s.answers.filter((a, i) => a !== null && a === s.questions[i].correctIndex).length;
    return { activitiesDone: s.status === "COMPLETED" ? 1 : 0, activitiesTotal: 1, answered, correct, accuracy: answered ? correct / answered : null, minutes: 3, points: 10 + correct * 2, mastery: [], weakest: null, mistakes: answered - correct };
  };

  const user = () => ({ id: "preview-student", name: config.name, email: "preview@example.invalid", emailVerified: true, image: null, role: null, preferredLanguage: "en", createdAt: new Date(now()) });

  /** One procedure in mock mode. Unknown queries answer null and unknown mutations `{ ok: true }`: nothing is ever written. */
  const mock = async (path: string, input: Record<string, unknown> | null, kind: "query" | "mutation"): Promise<unknown> => {
    const i = input ?? {};
    switch (path) {
      case "auth.getSession":
        return { user: user() };
      case "home.summary":
        return { version: 1, action: { kind: "first_run" }, subjects: [], due: { mistakes: 0, questions: 0, cards: 0, questionsWorkspaceId: null }, streak: null, nextExam: null };
      case "streak.get":
        return { current: 0, longest: 0, goalMin: 20, todayMinutes: 0, todayDone: false, todayGoalMet: false, freezes: 0, week: [] };
      case "rewards.get":
        return { balance: 0, earned: 0, spent: 0, freezes: 0, maxFreezes: 2, owned: [], theme: null, outfit: null, catalog: [] };
      case "payment.getPlanCaps":
        return { paid: false, caps: {}, used: {}, trialDays: 0, trialEndsAt: null, completedSessions: 0 };
      case "rating.getPrompt":
        return { due: false };
      case "course.mine":
        return [];
      case "workspace.getTree":
        return { folders: [], workspaces: [...workspaces.values()].map(apiWorkspace) };
      case "workspace.get":
        return apiWorkspace(await getWorkspace(String(i.id)));
      case "workspace.create":
        return apiWorkspace(makeWorkspace(String(i.name ?? "My subject")));
      case "workspace.uploadFiles": {
        const files = (i.files as { filename: string }[] | undefined) ?? [];
        return files.map((f) => ({ fileId: newId("file"), uploadUrl: `https://preview-upload.invalid/${encodeURIComponent(f.filename)}` }));
      }
      case "workspace.uploadAndAnalyzeMediaConcurrent":
      case "workspace.addPastedText":
        await sleep(400);
        return { ok: true };
      case "course.pregenerateTopic":
        return null;
      case "course.enroll": {
        const c = await course(String(i.courseId));
        return { workspaceId: makeWorkspace(c.title, c.id).id };
      }
      case "course.startTopic":
      case "course.startTopics": {
        const c = await course(String(i.courseId));
        const ids = path === "course.startTopic" ? [String(i.topicId)] : ((i.topicIds as string[]) ?? []);
        const topic = c.units.flatMap((u) => u.topics).find((t) => t.id === ids[0]);
        await claimWait();
        const w = makeWorkspace(c.title, c.id);
        const s = makeSession(w.id, topic?.name ?? c.title, c.subject || c.title, `${c.id}:${ids.join(",")}`);
        return { workspaceId: w.id, sessionId: s.id };
      }
      case "studySession.pregenerate":
        return { sessionId: newId("pregen"), reused: false };
      case "studySession.create": {
        await claimWait();
        const w = await getWorkspace(String(i.workspaceId));
        return apiSession(makeSession(w.id, String(i.title ?? w.title), w.title, null));
      }
      case "studySession.get":
        return apiSession(await getSession(String(i.sessionId ?? i.id)));
      case "studySession.list":
        return [...sessions.values()].filter((s) => s.workspaceId === i.workspaceId).map(apiSession);
      case "studySession.startCheck":
      case "course.startCheck":
        return { askConfidence: false, askTopicIds: [], papers: [], paperId: null, paperChosen: true };
      case "studySession.sessionConfidence":
        // A first session does not ask (that waits for the second); answered here only if a component asks anyway.
        return { ask: false, what: "" };
      case "studySession.getPrimer":
        return null;
      case "studySession.saveActivityDraft": {
        const s = sessionByActivity(String(i.activityId));
        const answers = (i.draft as { answersByQ?: (number | null)[] } | undefined)?.answersByQ;
        if (s && Array.isArray(answers)) s.answers = s.questions.map((_, k) => (typeof answers[k] === "number" ? answers[k] : null));
        return null;
      }
      case "studySession.updateActivityStatus": {
        const s = sessionByActivity(String(i.activityId));
        if (s && i.status === "COMPLETED") s.status = "COMPLETED";
        else if (s && i.status === "IN_PROGRESS" && s.status === "PENDING") s.status = "IN_PROGRESS";
        return null;
      }
      case "studySession.updateStatus": {
        const s = sessions.get(String(i.sessionId ?? i.id));
        if (s && typeof i.status === "string") s.status = i.status as MockSession["status"];
        return null;
      }
      case "studySession.getStats":
        return stats(await getSession(String(i.sessionId)));
      case "studySession.getDebrief":
        return { headline: "", summary: "", sections: [] };
      case "studySession.getWarmupQuiz": {
        const s = [...sessions.values()].find((x) => x.workspaceId === i.workspaceId);
        return (s?.questions ?? sampleQuestions("general")).slice(0, 3).map((x) => ({ question: x.question, options: x.options, correctIndex: x.correctIndex, explanation: x.explanation, topic: null, unseen: true }));
      }
      case "proficiency.precheck": {
        const s = [...sessions.values()].find((x) => x.workspaceId === i.workspaceId);
        if (!s) return [];
        return [{ topic: "preview", label: s.title, level: "unknown", ladder: s.questions.slice(0, 3).map((x, k) => ({ artifactId: "preview-bank", index: k, question: x.question, options: x.options, difficulty: k + 1 })) }];
      }
      case "proficiency.answerPrecheck": {
        const s = [...sessions.values()].find((x) => x.workspaceId === i.workspaceId);
        const x = s?.questions[Number(i.index)] ?? sampleQuestions("general")[0];
        return { correct: Number(i.selectedIndex) === x.correctIndex, correctIndex: x.correctIndex, explanation: x.explanation, topic: null };
      }
      case "proficiency.list":
      case "studySession.listBank":
      case "attachedNotes.offer":
      case "attachedNotes.list":
        return [];
      case "notifications.unreadCount":
        return 0;
      case "notifications.list":
        return [];
      case "reminders.get":
        return null;
      default:
        if (path.startsWith("notifications.")) return kind === "query" ? 0 : { ok: true };
        return kind === "query" ? null : { ok: true };
    }
  };

  /** Real mode: the reads that make the admin's account a brand-new student's. */
  const freshStudent = async (path: string, input: Record<string, unknown> | null): Promise<unknown> => {
    if (path === "auth.getSession") {
      const res = await realFetch(`${trpcBase}auth.getSession`, { credentials: "include" });
      const body = (await res.json()) as { result?: { data: unknown } };
      const value = body.result ? (superjson.deserialize(body.result.data as Parameters<typeof superjson.deserialize>[0]) as { user?: Record<string, unknown> } | null) : null;
      // The admin's own session, with the preview's name, and not an admin (no admin links in the frame).
      return value?.user ? { ...value, user: { ...value.user, name: config.name, role: null } } : value;
    }
    return mock(path, input, "query");
  };

  /** Sends one procedure to the API as its own request (keeps a batch's other members out of the real call). */
  const sendReal = async (path: string, input: unknown, kind: "query" | "mutation"): Promise<{ ok: boolean; body: unknown }> => {
    const serialized = superjson.serialize(input);
    const res =
      kind === "query"
        ? await realFetch(`${trpcBase}${path}?input=${encodeURIComponent(JSON.stringify(serialized))}`, { credentials: "include" })
        : await realFetch(`${trpcBase}${path}`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(serialized) });
    return { ok: res.ok, body: await res.json() };
  };

  const one = async (path: string, input: unknown, kind: "query" | "mutation", method: string): Promise<unknown> => {
    const plain = (input ?? null) as Record<string, unknown> | null;
    try {
      if (DROPPED_PATHS.has(path)) {
        log(path, "dropped", method);
        return { result: { data: superjson.serialize({ ok: true }) } };
      }
      if (config.real) {
        if (FRESH_STUDENT_PATHS.has(path)) {
          log(path, "mock", method);
          return { result: { data: superjson.serialize(await freshStudent(path, plain)) } };
        }
        log(path, "real", method);
        return (await sendReal(path, input, kind)).body;
      }
      if (CATALOGUE_PATHS.has(path)) return { result: { data: superjson.serialize(await readCatalogue(path, input)) } };
      log(path, "mock", method);
      return { result: { data: superjson.serialize(await mock(path, plain, kind)) } };
    } catch (err) {
      return errorEnvelope(path, err instanceof Error ? err.message : String(err), err instanceof PreviewError ? err.code : "INTERNAL_SERVER_ERROR");
    }
  };

  const decode = (raw: unknown): unknown => {
    if (raw === undefined || raw === null) return undefined;
    try {
      return superjson.deserialize(raw as Parameters<typeof superjson.deserialize>[0]);
    } catch {
      return raw;
    }
  };

  const handle = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const { url, method, body } = requestParts(input, init);
    let parsed: URL;
    try {
      parsed = new URL(url, origin);
    } catch {
      return json({ error: "bad url" }, 400);
    }
    if (parsed.origin === origin && !url.startsWith(apiUrl)) {
      log(parsed.pathname, "same-origin", method);
      return realFetch(input, init);
    }
    if (url.startsWith(trpcBase)) {
      const paths = decodeURIComponent(parsed.pathname.slice(new URL(trpcBase).pathname.length)).split(",");
      const batched = parsed.searchParams.get("batch") === "1";
      const kind: "query" | "mutation" = method === "GET" ? "query" : "mutation";
      let raw: unknown = null;
      if (kind === "query") {
        const q = parsed.searchParams.get("input");
        raw = q ? JSON.parse(q) : null;
      } else {
        const text = await body;
        raw = text ? JSON.parse(text) : null;
      }
      const inputs = paths.map((_, k) => decode(batched ? (raw as Record<string, unknown> | null)?.[String(k)] : raw));
      const out = await Promise.all(paths.map((p, k) => one(p, inputs[k], kind, method)));
      const failed = out.some((o) => !!(o as { error?: unknown }).error);
      return json(batched ? out : out[0], failed && !batched ? 500 : 200);
    }
    if (url.startsWith(apiUrl)) {
      // The API's other endpoints (Copilot's stream, answer figures): real mode only.
      if (config.real) {
        log(parsed.pathname, "real", method);
        return realFetch(input, init);
      }
      log(parsed.pathname, "mock", method);
      return json({ error: "Not available in the onboarding preview" }, 503);
    }
    // Off-origin: storage uploads, analytics, anything else.
    if (config.real) {
      log(parsed.host, "real", method);
      return realFetch(input, init);
    }
    log(parsed.host, "blocked", method);
    return new Response(null, { status: 200 });
  };

  return {
    handle,
    /** "Continue": lets every held wait go on (the claim, and the questions being written). */
    release() {
      const pending = holds;
      holds = [];
      for (const r of pending) r();
      for (const s of sessions.values()) if (s.readyAt === null) s.readyAt = now() + Math.min(genMs(), 4000);
    },
    /** For tests. */
    state: { workspaces, sessions },
  };
}

export type PreviewServer = ReturnType<typeof createPreviewServer>;
