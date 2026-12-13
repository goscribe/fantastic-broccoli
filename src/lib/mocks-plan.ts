/**
 * The January mocks campaign page (/mocks): its variants, the suggested mock
 * date, the plan a visitor builds before signing up (kept in this browser so
 * it survives signup, Google's round trip included), and which subjects can
 * be saved once they have an account. Pure functions plus guarded storage
 * readers, so the rules are tested (mocks-plan.test.ts).
 *
 * The plan itself is the server's exam planner (`campaign.previewPlan`,
 * goscribe/server services/campaign/plan-preview.ts). After signup the same
 * courses, dates and minutes become subjects (`course.enroll`), exams
 * (`planner.saveExam`) and the weekly minutes (`planner.setWeekdayMinutes`),
 * so the saved plan is the one they saw.
 */
import type { Attribution } from "./attribution";
import type { CatalogBoard } from "./api/courses";

/* ---------- Page variants: /mocks?board=ib, /mocks?board=alevel ---------- */

export type MocksBoard = "ib" | "alevel" | "all";

export const MOCKS_PATH = "/mocks";

export const MOCKS_BOARDS: Record<MocksBoard, { catalog: CatalogBoard | null; eyebrow: string; who: string }> = {
  ib: { catalog: "IB", eyebrow: "IB Diploma · January mocks", who: "IB" },
  alevel: { catalog: "A_LEVEL", eyebrow: "A-level · January mocks", who: "A-level" },
  all: { catalog: null, eyebrow: "January mocks", who: "" },
};

/** `?board=` → the variant; anything else (or nothing) is the general page. */
export function mocksBoardFrom(value: string | string[] | null | undefined): MocksBoard {
  const v = (Array.isArray(value) ? value[0] : value)?.trim().toLowerCase().replace(/[\s_-]/g, "");
  if (v === "ib" || v === "ibdp") return "ib";
  if (v === "alevel" || v === "alevels") return "alevel";
  return "all";
}

/* ---------- Dates ---------- */

/** Subjects one plan takes (the server's PREVIEW_MAX_EXAMS). */
export const MAX_MOCK_SUBJECTS = 6;
/** How far ahead a mock may be (the server's PREVIEW_MAX_DAYS_AHEAD). */
export const MAX_DAYS_AHEAD = 180;
/** Revision minutes a day the visitor can pick; the middle one is the default. */
export const MINUTE_CHOICES = [30, 45, 60, 90] as const;
export const DEFAULT_MINUTES = 45;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const addDays = (ymd: string, n: number): string => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * The date a mock field starts on, for the visitor to change: from November
 * to mid-January, the Monday of the second week of January (when most
 * schools sit January mocks); any other time, four weeks out. Always within
 * (today, today + MAX_DAYS_AHEAD].
 */
export function suggestedMockDate(today: string): string {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const target = month >= 11 ? year + 1 : month === 1 ? year : null;
  if (target !== null) {
    // First Monday on or after 8 January.
    let d = `${target}-01-08`;
    while (new Date(`${d}T00:00:00Z`).getUTCDay() !== 1) d = addDays(d, 1);
    if (daysBetween(today, d) >= 3) return d;
  }
  return addDays(today, 28);
}

export type DateProblem = "missing" | "past" | "far";

/** Why a mock date can't be planned, or null when it can. */
export function dateProblem(date: string | null | undefined, today: string): DateProblem | null {
  if (!date || !DAY.test(date)) return "missing";
  if (date <= today) return "past";
  if (daysBetween(today, date) > MAX_DAYS_AHEAD) return "far";
  return null;
}

export const DATE_PROBLEM_TEXT: Record<DateProblem, string> = {
  missing: "Add the date of this mock",
  past: "Pick a date after today",
  far: `Pick a date in the next ${MAX_DAYS_AHEAD} days`,
};

/** "Mon 11 Jan" (English: the page is). */
export function shortDay(ymd: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
  } catch {
    return ymd;
  }
}

/** "in 30 days", "tomorrow". */
export function countdown(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

/* ---------- The plan kept through signup ---------- */

export interface MockPick {
  courseId: string;
  /** The course's name ("IB Biology"), for the screens before the server names the exam. */
  title: string;
  /** The course's subject, for its family art. */
  subject: string;
  /** IB courses: SL or HL. */
  level?: "SL" | "HL";
  date: string;
}

export interface PendingMocksPlan {
  v: 1;
  /** When it was kept (ms). */
  at: number;
  board: MocksBoard;
  minutesPerDay: number;
  exams: MockPick[];
  /** How they went to sign up; "login" for an existing account, "signed_in" when they already were. */
  method?: "google" | "email" | "login" | "signed_in";
}

/** localStorage: the plan to save after signup. */
export const PENDING_MOCKS_KEY = "scribe.mocksPlan.v1";
/** Older than this, a kept plan is stale (the dates were for a different break). */
export const PENDING_TTL_MS = 14 * 24 * 3600 * 1000;

const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** A kept plan, validated; null when missing, malformed or stale. */
export function parsePendingPlan(raw: string | null | undefined, now: number): PendingMocksPlan | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<PendingMocksPlan> | null;
    if (!p || p.v !== 1 || !Array.isArray(p.exams)) return null;
    const at = Number(p.at);
    if (!Number.isFinite(at) || now - at > PENDING_TTL_MS || at - now > 60_000) return null;
    const seen = new Set<string>();
    const exams: MockPick[] = [];
    for (const e of p.exams.slice(0, MAX_MOCK_SUBJECTS)) {
      if (!e || typeof e.courseId !== "string" || !ID.test(e.courseId) || seen.has(e.courseId)) continue;
      if (typeof e.date !== "string" || !DAY.test(e.date)) continue;
      seen.add(e.courseId);
      exams.push({
        courseId: e.courseId,
        title: typeof e.title === "string" ? e.title.slice(0, 120) : e.courseId,
        subject: typeof e.subject === "string" ? e.subject.slice(0, 80) : "",
        ...(e.level === "SL" || e.level === "HL" ? { level: e.level } : {}),
        date: e.date,
      });
    }
    if (exams.length === 0) return null;
    const minutes = Number(p.minutesPerDay);
    const method = p.method && ["google", "email", "login", "signed_in"].includes(p.method) ? p.method : undefined;
    return {
      v: 1,
      at,
      board: p.board === "ib" || p.board === "alevel" ? p.board : "all",
      minutesPerDay: Number.isFinite(minutes) ? Math.max(15, Math.min(240, Math.round(minutes))) : DEFAULT_MINUTES,
      exams,
      ...(method ? { method } : {}),
    };
  } catch {
    return null;
  }
}

/** Earliest mock first: the order subjects are saved in (the free plan's one subject is the most urgent). */
export function saveOrder(exams: MockPick[]): MockPick[] {
  return [...exams].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/**
 * Which picks become subjects. A course the student already follows costs
 * nothing (enroll reuses it). New ones fit in the free plan's room
 * (`caps.workspaces - used.workspaces`); the first new one always goes in,
 * because the server adopts the signup day's empty subject for it rather
 * than refusing. No caps (a priced plan, or unknown): all of them.
 * Never asks for more than the cap allows, so saving never opens the wall.
 */
export function planSubjects(
  exams: MockPick[],
  opts: { caps: { workspaces: number } | null | undefined; used: { workspaces: number } | null | undefined; owned: string[] },
): { save: MockPick[]; skip: MockPick[] } {
  const ordered = saveOrder(exams);
  const cap = opts.caps && Number.isFinite(opts.caps.workspaces) ? opts.caps.workspaces : null;
  let room = cap === null ? Infinity : Math.max(1, cap - (opts.used?.workspaces ?? 0));
  const save: MockPick[] = [];
  const skip: MockPick[] = [];
  for (const e of ordered) {
    if (opts.owned.includes(e.courseId)) save.push(e);
    else if (room > 0) {
      save.push(e);
      room--;
    } else skip.push(e);
  }
  return { save, skip };
}

/* ---------- Funnel event props ---------- */

const SLUG = /^[a-z0-9][a-z0-9_.-]*$/;

/** A UTM value as the short slug the server accepts ("Instagram" → "instagram"); anything else is left out. */
export function utmSlug(value: string | null | undefined): string | undefined {
  const v = (value ?? "").trim().toLowerCase().replace(/\s+/g, "_").slice(0, 40);
  return v && SLUG.test(v) ? v : undefined;
}

/** The first-touch campaign (lib/attribution) as event props. */
export function utmProps(a: Pick<Attribution, "utmSource" | "utmMedium" | "utmCampaign"> | null | undefined) {
  const out: { utmSource?: string; utmMedium?: string; utmCampaign?: string } = {};
  const s = utmSlug(a?.utmSource);
  const m = utmSlug(a?.utmMedium);
  const c = utmSlug(a?.utmCampaign);
  if (s) out.utmSource = s;
  if (m) out.utmMedium = m;
  if (c) out.utmCampaign = c;
  return out;
}

/* ---------- The preview, for the page ---------- */

export interface PreviewTask {
  kind: "learn" | "practice" | "review" | "quick5" | "mock";
  courseId: string;
  label: string;
  paper: boolean;
  minutes: number;
}

export interface PreviewExam {
  courseId: string;
  level: string | null;
  title: string;
  date: string;
  daysLeft: number;
  studyDays: number;
  topics: number;
  covered: number;
}

export interface PlanPreview {
  today: string;
  minutesPerDay: number;
  exams: PreviewExam[];
  days: { date: string; tasks: PreviewTask[] }[];
}

/** What a task is called on the preview: the topic, or "Mock paper: IB Biology HL" / "Recap: …". */
export function previewTaskTitle(t: Pick<PreviewTask, "kind" | "label" | "paper">): string {
  if (t.kind === "mock") return `Mock paper: ${t.label}`;
  if (t.kind === "quick5" && t.paper) return `Last recap: ${t.label}`;
  return t.label;
}

export const KIND_LABEL: Record<PreviewTask["kind"], string> = {
  learn: "Learn",
  practice: "Practise",
  review: "Review",
  quick5: "Quick 5",
  mock: "Timed paper",
};

/** Every day from today to the last mock: each with its tasks and the mocks that fall on it. */
export function planTimeline(preview: PlanPreview): { date: string; tasks: PreviewTask[]; mocks: PreviewExam[] }[] {
  const byDay = new Map(preview.days.map((d) => [d.date, d.tasks]));
  const last = preview.exams.reduce((m, e) => (e.date > m ? e.date : m), preview.today);
  const out: { date: string; tasks: PreviewTask[]; mocks: PreviewExam[] }[] = [];
  for (let d = preview.today, i = 0; d <= last && i <= MAX_DAYS_AHEAD; d = addDays(d, 1), i++) {
    const tasks = byDay.get(d) ?? [];
    const mocks = preview.exams.filter((e) => e.date === d);
    if (tasks.length || mocks.length) out.push({ date: d, tasks, mocks });
  }
  return out;
}

/**
 * How much of a subject the plan reaches before its mock, for the countdown
 * card. The bar's width and its label come from the same two numbers, so they
 * always agree: 10 of 10 topics is a full bar. `covered` is what the plan will
 * teach by the mock, not what the student has done yet, and the label says so.
 */
export function planCoverage(e: Pick<PreviewExam, "topics" | "covered">): { percent: number; label: string } | null {
  const topics = Math.floor(e.topics);
  if (!Number.isFinite(topics) || topics <= 0) return null;
  const covered = Math.min(topics, Math.max(0, Math.floor(Number.isFinite(e.covered) ? e.covered : 0)));
  return { percent: Math.round((covered / topics) * 100), label: `Plan covers ${covered}/${topics} topics` };
}

/** Total minutes of revision the plan holds. */
export const planMinutes = (preview: PlanPreview): number =>
  preview.days.reduce((n, d) => n + d.tasks.reduce((m, t) => m + t.minutes, 0), 0);

/* ---------- this browser ---------- */

/** The raw kept plan (for useSyncExternalStore: a string compares by value). */
export function readPendingPlanRaw(): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(PENDING_MOCKS_KEY);
  } catch {
    return null;
  }
}

/** Keeps the plan for after signup. False when storage is blocked (the page says so). */
export function keepPendingPlan(plan: Omit<PendingMocksPlan, "v" | "at">, now = Date.now()): boolean {
  try {
    window.localStorage.setItem(PENDING_MOCKS_KEY, JSON.stringify({ v: 1, at: now, ...plan }));
    return true;
  } catch {
    return false;
  }
}

export function clearPendingPlan(): void {
  try {
    window.localStorage.removeItem(PENDING_MOCKS_KEY);
  } catch {
    // nothing kept
  }
}
