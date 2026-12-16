// Minimal mock goscribe/server for UI screenshots.
import http from "node:http";
import { notesQuick5 } from "./mock-notes-quick5.js";

const sj = (json) => ({ json });

const user = {
  id: "u1",
  name: "Demo User",
  email: "demo@scribe.app",
  emailVerified: true,
  profilePicture: null,
  role: null,
};

const workspaces = [
  {
    id: "ws-1",
    title: "Chemistry HL",
    coverUrl: "http://localhost:3000/design/covers/demo-chem.png",
    folderId: null,
    icon: "book",
    color: "green",
    updatedAt: new Date().toISOString(),
    uploads: [
      { id: "up-1", name: "B4 Thermodynamics Guide.pdf", mimeType: "application/pdf", size: 1200000, createdAt: new Date(Date.now() - 86400000 * 3).toISOString(), updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(), analysisStatus: "COMPLETED" },
      { id: "up-2", name: "Energetics worked examples.pdf", mimeType: "application/pdf", size: 800000, createdAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: new Date(Date.now() - 86400000).toISOString(), analysisStatus: "COMPLETED" },
    ],
    owner: user,
    members: [],
  },
  {
    id: "ws-2",
    title: "History Paper 2",
    folderId: null,
    icon: "book",
    color: "green",
    updatedAt: new Date().toISOString(),
    uploads: [],
    owner: user,
    members: [],
  },
  {
    id: "ws-3",
    title: "Spanish B Vocab",
    folderId: null,
    icon: "book",
    color: "green",
    updatedAt: new Date().toISOString(),
    uploads: [],
    owner: user,
    members: [],
  },
  {
    id: "ws-4",
    title: "Physics Mechanics",
    folderId: "folder-1",
    icon: "book",
    color: "green",
    updatedAt: new Date().toISOString(),
    uploads: [],
    owner: user,
    members: [],
  },
];

const folders = [
  { id: "folder-1", name: "IB Sciences", color: "#0ea5e9", parentId: null },
  { id: "folder-2", name: "Humanities", color: "#ec4899", parentId: null },
  { id: "folder-abc", name: "Languages", color: "#f59e0b", parentId: null },
];

let wsCounter = 10;
const notesOutlines = {};
const createdSessions = {};

// Question one while the rest is written (src/lib/first-question.ts): a Quick 5
// still generating whose MCQ activity holds question one and `pendingQuestions`.
// `ses-q1` grows one question every STREAM_STEP_MS (default: never, so the
// "Writing question 2…" state holds); `ses-q1-wait` is the wait before question
// one exists; `ses-bank` is an uploaded question bank played as printed.
const Q1_QUESTIONS = [
  { question: "Which statement best describes the active site of an enzyme?", options: ["The region where the substrate binds and the reaction is catalysed", "The part of the enzyme that is denatured first by heat", "A second binding site that always slows the reaction", "The region where ATP attaches to provide energy"], correctIndex: 0, explanation: "The substrate binds at the active site, whose shape is complementary to it.", difficulty: "medium" },
  { question: "Raising the temperature well above the optimum makes the rate of an enzyme-catalysed reaction fall. Why?", options: ["The substrate concentration falls", "Bonds holding the active site's shape break, so the enzyme denatures", "The enzyme is used up in the reaction", "Collisions between molecules become less frequent"], correctIndex: 1, explanation: "Heat breaks hydrogen and ionic bonds in the tertiary structure, changing the active site.", difficulty: "easy" },
  { question: "A competitive inhibitor lowers the rate of reaction. Adding much more substrate…", options: ["has no effect", "overcomes the inhibition", "denatures the enzyme", "makes the inhibitor bind permanently"], correctIndex: 1, explanation: "Substrate and inhibitor compete for the active site; more substrate wins more often.", difficulty: "medium" },
  { question: "What does the lock-and-key model fail to explain?", options: ["Why enzymes are specific", "Why enzymes are proteins", "How the active site changes shape slightly as the substrate binds", "Why enzymes are reusable"], correctIndex: 2, explanation: "The induced-fit model adds that the active site moulds around the substrate.", difficulty: "hard" },
  { question: "Amylase from saliva works best at about pH 7. In the stomach (pH 2) it…", options: ["works faster", "stops working because the active site changes shape", "turns into pepsin", "is unaffected"], correctIndex: 1, explanation: "Extreme pH changes the charges in the active site, so the substrate no longer fits.", difficulty: "medium" },
];
const q1StartedAt = {};
function q1Session(id) {
  const base = {
    id, workspaceId: "ws-1", userId: "u1", title: "Enzymes", description: null, depth: "MODERATE", durationMinutes: 5,
    status: "ACTIVE", progress: 0, generating: true, quickStart: true, examBoard: null, syllabus: null, topics: null,
    // Started a moment ago, so the wait reads as a normal one (not "taking longer than usual").
    startDate: new Date().toISOString(), endDate: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    comments: [],
    generationProgress: { stage: "generating", label: null, completed: null, total: null, updatedAt: new Date().toISOString() },
  };
  const mcq = (content, title) => ({
    id: `${id}-mcq`, sessionId: id, type: "MCQ", title, description: null, content, order: 0, status: "PENDING",
    estimatedMinutes: 5, timeSpentSeconds: null, meta: null, highlights: [],
    createdAt: "2026-03-04T10:00:00.000Z", updatedAt: "2026-03-04T10:00:00.000Z",
  });
  if (id === "ses-q1-wait") return { ...base, activities: [] };
  if (id === "ses-bank") {
    const bank = [
      { question: "Which of the following is a function of the Golgi apparatus?", options: ["Protein synthesis", "Modification and packaging of proteins", "ATP production", "DNA replication"], correctIndex: 1, explanation: "", sourceNumber: 1 },
      { question: "Which molecule carries amino acids to the ribosome?", options: ["mRNA", "rRNA", "tRNA", "DNA polymerase"], correctIndex: 2, explanation: "", sourceNumber: 2 },
      { question: "What is the product of the light-independent reactions of photosynthesis?", options: ["Oxygen", "ATP", "Glucose (via G3P)", "Water"], correctIndex: 2, explanation: "", sourceNumber: 3 },
      { question: "Which process produces the most ATP per glucose?", options: ["Glycolysis", "Krebs cycle", "Oxidative phosphorylation", "Fermentation"], correctIndex: 2, explanation: "", sourceNumber: 4 },
      { question: "Crossing over occurs during", options: ["prophase I", "metaphase II", "anaphase I", "telophase II"], correctIndex: 0, explanation: "", sourceNumber: 5 },
    ];
    return { ...base, title: "AP Biology practice set", generating: false, generationProgress: null, activities: [mcq({ type: "mcq", questions: bank, source: "question_bank" }, "AP Biology practice set")] };
  }
  const step = Number(process.env.STREAM_STEP_MS || 0);
  q1StartedAt[id] = q1StartedAt[id] || Date.now();
  const n = step > 0 ? Math.min(5, 1 + Math.floor((Date.now() - q1StartedAt[id]) / step)) : 1;
  const done = n >= 5;
  const content = { type: "mcq", questions: Q1_QUESTIONS.slice(0, n), ...(done ? {} : { pendingQuestions: 5 - n }) };
  return { ...base, generating: !done, generationProgress: done ? null : base.generationProgress, activities: [mcq(content, "Quick 5: Enzymes")] };
}

function sessionEnvelope(session) {
  const meta = {
    startDate: ["Date"],
    createdAt: ["Date"],
    updatedAt: ["Date"],
  };
  (session.activities || []).forEach((_, i) => {
    meta[`activities.${i}.createdAt`] = ["Date"];
    meta[`activities.${i}.updatedAt`] = ["Date"];
  });
  return { __superjson: { json: session, meta: { values: meta } } };
}

const organizing = {};
const ORGANIZE_MS = 6000;

// Admin overview trend charts (admin.getTrends). Deterministic made-up numbers;
// the 6m and 1y ranges have no previous period, like a young database.
const TREND_SHAPES = { "3d": [3, 6], "1w": [7, 24], "1m": [28, 24], "3m": [91, 168], "6m": [182, 168], "1y": [364, 168] };
function trendsFixture(range = "1m") {
  const [days, bucketHours] = TREND_SHAPES[range] ?? TREND_SHAPES["1m"];
  const n = (days * 24) / bucketHours;
  const to = Date.now();
  const from = to - days * 86400000;
  const noHistory = days > 91;
  const wave = (i, base, slope, seed) =>
    Math.max(0, Math.round(base + slope * i + base * 0.35 * Math.sin(i * 1.7 + seed)));
  const metric = (key, label, base, slope, extra = {}) => {
    const scale = extra.unit === "percent" ? 1 : bucketHours / 24;
    const all = Array.from({ length: 2 * n }, (_, i) => wave(i, base * scale, (slope * scale) / n, key.length));
    const percent = extra.unit === "percent";
    const total = (a) => (percent ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : a.reduce((x, y) => x + y, 0));
    const current = total(all.slice(n));
    const previous = noHistory ? null : total(all.slice(0, n));
    const change =
      previous === null || (!percent && previous === 0)
        ? null
        : percent
          ? { value: Math.round((current - previous) * 10) / 10, kind: "points" }
          : { value: Math.round(((current - previous) / previous) * 1000) / 10, kind: "percent" };
    return {
      key, label, description: `${label} (mock data).`, unit: "count", better: "up", ...extra,
      current, previous, change,
      series: all.slice(n).map((v, i) => (range === "1y" && i < 20 ? null : v)),
      previousSeries: noHistory ? null : all.slice(0, n),
    };
  };
  const json = {
    range, days, bucketHours,
    previousFrom: new Date(from - days * 86400000).toISOString(),
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    bucketStarts: Array.from({ length: n }, (_, i) => new Date(from + i * bucketHours * 3600000).toISOString()),
    metrics: [
      metric("activeUsers", "Active users", 40, 30),
      metric("returningUsers", "Returning users", 9, -6),
      metric("signups", "Signups", 30, 24),
      metric("activation", "Activation", 27, 6, { unit: "percent" }),
      metric("sessions", "Study sessions", 22, 10),
      metric("activities", "Activities completed", 12, -8),
      metric("uploads", "Uploads", 45, 20),
      metric("flashcards", "Flashcards reviewed", 60, 0),
      metric("copilot", "Copilot messages", 14, 5),
      metric("revenue", "Revenue", 1900, 1500, { unit: "money" }),
      metric("errorRate", "Error rate", 1.2, 1.5, { unit: "percent", better: "down" }),
    ],
  };
  const values = { previousFrom: ["Date"], from: ["Date"], to: ["Date"] };
  json.bucketStarts.forEach((_, i) => (values[`bucketStarts.${i}`] = ["Date"]));
  return { __superjson: { json, meta: { values } } };
}

// Generation assessment (admin.generationEvalSummary). Made-up scores for two runs.
function generationEvalFixture() {
  const DAY = 86400000;
  const run = (id, daysAgo, averages, mediumFlagged) => ({
    runId: id,
    startedAt: new Date(Date.now() - daysAgo * DAY - 40 * 60000).toISOString(),
    finishedAt: new Date(Date.now() - daysAgo * DAY).toISOString(),
    materials: 13,
    assessed: 12,
    failed: 1,
    averages,
    activities: 96,
    mediumFlagged,
    mediumFlaggedPct: Math.round((mediumFlagged / 96) * 1000) / 10,
    mediumIssues: [
      { kind: "needs_drawing", activities: 6 },
      { kind: "hard_to_type", activities: 4 },
      { kind: "too_long_to_type", activities: 3 },
      { kind: "missing_figure", activities: 1 },
    ],
    weakest: [
      { materialKey: "wikipedia-supply-and-demand", title: "Supply and demand", kind: "graph-heavy", overallScore: 4, summary: "Good coverage of the model, but three worksheet parts ask the student to plot curves accurately, which the sketch pad cannot do." },
      { materialKey: "wikibooks-matrices-problem-set", title: "High School Mathematics Extensions: Matrices problem set", kind: "problem-set", overallScore: 5, summary: "Answers are matrices typed as plain text, slow on a laptop and close to impossible on a phone." },
      { materialKey: "wikipedia-hamlet", title: "Hamlet", kind: "literature", overallScore: 6, summary: "Sound questions; two comprehension checks expect essay-length answers." },
    ],
  });
  const values = {};
  for (const k of ["latest", "previous"]) for (const f of ["startedAt", "finishedAt"]) values[`${k}.${f}`] = ["Date"];
  const json = {
    running: false,
    poolSize: 13,
    latest: run("fixture-new", 2, { overall: 6.4, materialFit: 8.3, quality: 7.6, laptopFit: 7.9, phoneFit: 6.4 }, 14),
    previous: run("fixture-old", 9, { overall: 5.8, materialFit: 8.3, quality: 7.4, laptopFit: 7.5, phoneFit: 5.8 }, 19),
  };
  return { __superjson: { json, meta: { values } } };
}

// Weekly cohorts (admin.getWeeklyCohorts). Made-up numbers: the two newest weeks are
// provisional, and only the newest has first-hour pages.
function cohortsFixture(weeks = 8) {
  const DAY = 86400000;
  const now = Date.now();
  const monday = (t) => { const d = new Date(t); const m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); return m - ((d.getUTCDay() + 6) % 7) * DAY; };
  const first = monday(now);
  const columns = [
    ["verified", "Verified email", "first7Days", 0, 7, 48], ["createdSubject", "Made a subject", "first7Days", 0, 7, 36],
    ["uploaded", "Uploaded", "first7Days", 0, 7, 31], ["startedSession", "Started a session", "first7Days", 0, 7, 27],
    ["completedActivity", "Finished an activity", "first7Days", 0, 7, 17], ["finishedSession", "Finished a session", "first7Days", 0, 7, 16],
    ["paid", "Paid (30 days)", "first7Days", 0, 30, 0.6], ["flashcards", "Flashcards", "used", 0, 7, 16],
    ["copilot", "Copilot", "used", 0, 7, 9], ["planner", "Changed their plan", "used", 0, 7, 2],
    ["week1", "Days 2–7", "cameBack", 1, 7, 4.5], ["week2", "Week 2", "cameBack", 7, 14, 1.8],
    ["week3", "Week 3", "cameBack", 14, 21, 1.1], ["week4", "Week 4", "cameBack", 21, 28, 0.6],
  ];
  const values = { from: ["Date"], to: ["Date"], pageViewsFrom: ["Date"] };
  const cohorts = Array.from({ length: weeks }, (_, i) => {
    const start = first - i * 7 * DAY;
    const end = start + 7 * DAY;
    const signups = i === 0 ? 36 : i === 1 ? 22 : 600 + ((i * 37) % 90);
    const lift = i <= 1 ? 1.35 : 1 + Math.sin(i) * 0.08;
    const cells = {};
    for (const [key, , , fromDay, toDay, base] of columns) {
      if (start + fromDay * DAY >= now) { cells[key] = null; continue; }
      const pct = Math.round(base * lift * 10) / 10;
      cells[key] = { users: Math.round((pct / 100) * signups), pct, partial: end + toDay * DAY > now };
    }
    values[`cohorts.${i}.weekStart`] = ["Date"];
    values[`cohorts.${i}.weekEnd`] = ["Date"];
    return {
      weekStart: new Date(start).toISOString(), weekEnd: new Date(end).toISOString(), inProgress: end > now, signups, cells,
      sessionsPerUser: i <= 1 ? 0.7 : 0.5, activitiesPerUser: 0.2, medianMinutesToFirstSession: i === 1 ? null : 1.9 + (i % 3) * 0.4,
      firstVisit: i === 0 ? {
        partialTracking: true, trackedUsers: 18,
        paths: [
          { pages: ["/"], users: 5, pct: 27.8 },
          { pages: ["/", "/workspace/[id]", "/workspace/[id]/session/[sessionId]"], users: 4, pct: 22.2 },
          { pages: ["/", "/study-bot", "/workspace/[id]/chat"], users: 2, pct: 11.1 },
        ],
        lastPages: [{ page: "/", users: 6, pct: 33.3 }, { page: "/workspace/[id]", users: 4, pct: 22.2 }, { page: "/settings", users: 3, pct: 16.7 }],
      } : null,
    };
  });
  const json = {
    weeks, from: new Date(first - (weeks - 1) * 7 * DAY).toISOString(), to: new Date(now).toISOString(),
    pageViewsFrom: new Date(now - 3 * DAY).toISOString(),
    columns: columns.map(([key, label, group]) => ({ key, label, group })), cohorts,
  };
  return { __superjson: { json, meta: { values } } };
}


// ---------- Course catalog and the /mocks campaign (public) ----------
const CATALOG = [
  ["ib-biology", "IB Biology", "IB", "Biology", ["SL", "HL"], ["Water", "Nucleic acids", "Origins of cells", "Cell structure", "Membranes and transport", "Enzymes and metabolism", "Cell respiration", "Photosynthesis", "Inheritance", "Evolution and speciation"]],
  ["ib-chemistry", "IB Chemistry", "IB", "Chemistry", ["SL", "HL"], ["The particulate nature of matter", "The nuclear atom", "Electron configurations", "Counting particles by mass", "Ionic bonding", "Covalent bonding", "Measuring enthalpy changes", "Energy cycles", "Rates of reaction", "Equilibrium"]],
  ["ib-math-aa", "IB Mathematics: Analysis and Approaches", "IB", "Mathematics", ["SL", "HL"], ["Sequences and series", "Exponents and logarithms", "Functions", "Quadratics", "Trigonometry", "Differentiation", "Integration", "Probability", "Statistics", "Vectors"]],
  ["ib-economics", "IB Economics", "IB", "Economics", ["SL", "HL"], ["Demand", "Supply", "Elasticities", "Market failure", "Aggregate demand", "Inflation", "Unemployment", "Trade"]],
  ["ib-physics", "IB Physics", "IB", "Physics", ["SL", "HL"], ["Kinematics", "Forces and momentum", "Work, energy and power", "Thermal energy", "Waves", "Electric circuits", "Fields", "Nuclear physics"]],
  ["ib-history", "IB History", "IB", "History", ["SL", "HL"], ["Causes of wars", "Practices of war", "Effects of war", "Authoritarian states", "The Cold War"]],
  ["aqa-alevel-biology", "AQA A-level Biology", "A_LEVEL", "Biology", null, ["Biological molecules", "Cells", "Exchange surfaces", "Genetic information", "Energy transfers", "Responding to change", "Genetics and evolution", "Gene expression"]],
  ["aqa-alevel-chemistry", "AQA A-level Chemistry", "A_LEVEL", "Chemistry", null, ["Atomic structure", "Amount of substance", "Bonding", "Energetics", "Kinetics", "Equilibria", "Organic synthesis", "Transition metals"]],
  ["edexcel-alevel-maths", "Edexcel A-level Mathematics", "A_LEVEL", "Mathematics", null, ["Proof", "Algebra and functions", "Coordinate geometry", "Sequences and series", "Trigonometry", "Differentiation", "Integration", "Statistical hypothesis testing", "Kinematics"]],
  ["aqa-alevel-psychology", "AQA A-level Psychology", "A_LEVEL", "Psychology", null, ["Social influence", "Memory", "Attachment", "Psychopathology", "Approaches", "Biopsychology", "Research methods"]],
  ["aqa-alevel-economics", "AQA A-level Economics", "A_LEVEL", "Economics", null, ["Markets", "Market failure", "Labour markets", "National income", "Monetary policy", "Fiscal policy"]],
  ["ap-biology", "AP Biology", "AP", "Biology", null, ["Chemistry of life", "Cell structure", "Cellular energetics", "Cell communication", "Heredity", "Gene expression", "Natural selection", "Ecology"]],
  ["aqa-gcse-biology", "AQA GCSE Biology", "GCSE", "Biology", null, ["Cell biology", "Organisation", "Infection and response", "Bioenergetics", "Homeostasis", "Inheritance", "Ecology"]],
];
const BOARD_NAME = { IB: "IB Diploma", A_LEVEL: "A-level", AP: "AP", GCSE: "GCSE" };
const courseSummary = ([id, title, board, subject, levels, topics]) => ({
  id, title, board, boardName: BOARD_NAME[board], subject, qualification: board === "IB" ? "IB Diploma" : board,
  ...(levels ? { levels } : {}), unitCount: 2, topicCount: topics.length,
});
function courseOutline(id) {
  const c = CATALOG.find((x) => x[0] === id);
  if (!c) return null;
  const topics = c[5].map((name, i) => ({ id: `t${i + 1}`, code: `${Math.floor(i / 5) + 1}.${(i % 5) + 1}`, name, objectives: [] }));
  return {
    ...courseSummary(c), specRef: "", unitLabel: "Unit", version: 1, sourceNote: "",
    units: [{ id: "u1", code: "1", name: "Part one", topics: topics.slice(0, 5) }, { id: "u2", code: "2", name: "Part two", topics: topics.slice(5) }].filter((u) => u.topics.length),
  };
}
const ymd = (d) => d.toISOString().slice(0, 10);
const shift = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
/**
 * WEEK: "legacy-empty" is an older server's empty week (no `autoPlan`). "own" is "Plan my weeks for me" off with
 * nothing on the week; "placed" is off with study times the student added. In both, addBlock, removeBlock, addPrep
 * and updatePlan({ autoPlan }) change the week in memory (on: the usual planned week), and the planner's notes
 * offer prep sessions. Unset: every planner fixture is as before.
 */
const WEEK_MODE = process.env.WEEK || "";
const mockWeek = { autoPlan: false, blocks: [], seeded: false, offerAddedAt: null };
function mockOfferNote() {
  const today = ymd(new Date());
  const nice = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const monday = (d) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return ymd(x); };
  const test = shift(today, 2);
  const blocks = [[today, 1020], [shift(today, 1), 960]].map(([date, start]) => ({ weekStart: monday(date), date, start, end: start + 45, title: "Prep: Biology test" }));
  const content = `Saw "Biology test" on ${nice(test)}. Want 2 prep sessions before it (${nice(blocks[0].date)} 17:00, ${nice(blocks[1].date)} 16:00)?`;
  return {
    id: "note-offer",
    role: "AGENT",
    content,
    meta: { added: 0, source: "calendar", offer: [{ event: "Biology test", date: test, blocks, ...(mockWeek.offerAddedAt ? { addedAt: mockWeek.offerAddedAt } : {}) }] },
    createdAt: new Date().toISOString(),
  };
}
/** A stand-in for the server's exam planner (services/campaign/plan-preview.ts): the same shape, simpler rules. */
function planPreviewFixture(input) {
  const today = process.env.MOCK_TODAY || ymd(new Date());
  const minutes = input?.minutesPerDay ?? 45;
  const exams = (input?.exams ?? []).map((e) => {
    const c = CATALOG.find((x) => x[0] === e.courseId) ?? CATALOG[0];
    const level = c[4] ? (e.level ?? "HL") : null;
    return { courseId: c[0], level, title: `${c[1]}${level ? ` ${level}` : ""}`, date: e.date, topics: c[5] };
  });
  const queue = exams.map((e) => e.topics.flatMap((t) => [["learn", t, 25], ["practice", t, 15], ["review", t, 10]]).map(([kind, label, m]) => ({ kind, courseId: e.courseId, label, paper: false, minutes: m })));
  const last = exams.reduce((m, e) => (e.date > m ? e.date : m), today);
  const days = [];
  let turn = 0;
  for (let d = today; d < last; d = shift(d, 1)) {
    const tasks = [];
    let left = minutes;
    for (const e of exams) {
      if (d === shift(e.date, -1)) { tasks.push({ kind: "quick5", courseId: e.courseId, label: e.title, paper: true, minutes: 5 }); left -= 5; }
      if (d === shift(e.date, -3) && left >= 15) { const m = Math.min(left, 40); tasks.push({ kind: "mock", courseId: e.courseId, label: e.title, paper: true, minutes: m }); left -= m; }
    }
    for (let tries = 0; tasks.length < 3 && left >= 10 && tries < exams.length; tries++) {
      const i = turn++ % exams.length;
      if (exams[i].date <= d || !queue[i].length) continue;
      const t = queue[i].shift();
      const m = Math.min(left, t.minutes);
      tasks.push({ ...t, minutes: m });
      left -= m;
    }
    if (tasks.length) days.push({ date: d, tasks });
  }
  const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  return {
    today, minutesPerDay: minutes, days,
    exams: exams.map((e, i) => ({ courseId: e.courseId, level: e.level, title: e.title, date: e.date, daysLeft: dayDiff(today, e.date), studyDays: dayDiff(today, e.date), topics: e.topics.length, covered: Math.min(e.topics.length, e.topics.length - Math.floor(queue[i].length / 3)) })),
  };
}
// One public course for /notes/ib-biology/... (server public-notes.service.ts shapes).

// ---- Coding practice (CODING=1): the start step's coding question, coding sessions, marking ----
const codingOptions = () => ({
  askProportion: true, askLanguage: process.env.CODING_LANG === "1", askDifficulty: true,
  proportion: null, language: process.env.CODING_LANG === "1" ? null : "python", difficulty: null,
  languageOptions: process.env.CODING_LANG === "1" ? ["python", "java", "pseudocode"] : ["python"], why: "course",
});
const codeStep = (title, prompt, code, marks) => ({ title, intro: "```\n" + code.code + "```", parts: [{ label: "a", type: "code", prompt, marks, code, answer: code.solution || code.expectedOutput || "", ...(code.hint ? { hint: code.hint } : {}) }] });
const CODING_STEPS = [
  codeStep("Count the even numbers", "Write `count_evens(nums)` so it returns how many numbers in the list `nums` are even.", {
    kind: "write", language: "python", runnable: true, entry: "count_evens",
    code: "def count_evens(nums):\n    # return how many numbers in nums are even\n    pass\n",
    solution: "def count_evens(nums):\n    count = 0\n    for n in nums:\n        if n % 2 == 0:\n            count += 1\n    return count\n",
    tests: [{ call: "count_evens([1, 2, 3, 4])", expected: "2" }, { call: "count_evens([])", expected: "0" }, { call: "count_evens([-2, 7, 0])", expected: "2" }],
    explanation: "Go through the list once and add one to a counter each time n % 2 == 0.", hint: "Start a counter at 0 and loop over nums." }, 3),
  codeStep("A running total", "Write exactly what this program prints.", {
    kind: "predict", language: "python", runnable: false, solution: "",
    code: 'total = 0\nfor i in range(1, 4):\n    total += i * 2\n    print(i, total)\nprint("done")\n',
    expectedOutput: "1 2\n2 6\n3 12\ndone", explanation: "range(1, 4) gives 1, 2, 3; total grows by 2, 4, then 6." }, 2),
  codeStep("The average is off", "`average([4, 6])` should be `5.0`, but this gives `4.0`. Find the bug and fix it.", {
    kind: "fix", language: "python", runnable: true, entry: "average",
    code: "def average(marks):\n    total = 0\n    for m in marks:\n        total += m\n    return total / len(marks) - 1\n",
    solution: "def average(marks):\n    total = 0\n    for m in marks:\n        total += m\n    return total / len(marks)\n",
    tests: [{ call: "average([4, 6])", expected: "5.0" }, { call: "average([10])", expected: "10.0" }],
    explanation: "The last line subtracted 1 from the mean." }, 2),
  codeStep("The largest number", "Fill in the gap so `largest(nums)` returns the biggest number in the list.", {
    kind: "complete", language: "python", runnable: true, entry: "largest",
    code: "def largest(nums):\n    best = nums[0]\n    for n in nums:\n        if ____:\n            best = n\n    return best\n",
    solution: "def largest(nums):\n    best = nums[0]\n    for n in nums:\n        if n > best:\n            best = n\n    return best\n",
    tests: [{ call: "largest([3, 9, 2])", expected: "9" }, { call: "largest([-5, -1, -7])", expected: "-1" }],
    explanation: "best only changes when n is bigger than the best so far: n > best." }, 2),
  codeStep("Trace the loop", "Complete the trace table for this program.", {
    kind: "trace", language: "python", runnable: false, solution: "",
    code: "x = 3\ny = 1\nwhile x > 0:\n    y = y * x\n    x = x - 1\nprint(y)\n",
    trace: { columns: ["x", "y", "output"], rows: [["3", "1", ""], ["2", "3", ""], ["1", "6", ""], ["0", "6", "6"]] },
    explanation: "Each pass multiplies y by x, then takes one off x: y is 3, 6, then 6." }, 3),
];
const JAVA_STEPS = [
  codeStep("Sum of the digits", "Write the method `sumDigits(int n)` so it returns the sum of the digits of `n`.", {
    kind: "write", language: "java", runnable: false, entry: "sumDigits",
    code: "public static int sumDigits(int n) {\n    // return the sum of the digits of n (n >= 0)\n}\n",
    solution: "public static int sumDigits(int n) {\n    int sum = 0;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    return sum;\n}\n",
    tests: [{ call: "sumDigits(123)", expected: "6" }, { call: "sumDigits(0)", expected: "0" }, { call: "sumDigits(9045)", expected: "18" }],
    explanation: "n % 10 is the last digit and n / 10 drops it; repeat until n is 0." }, 3),
];
// ses-code-lmc: a Little Man Computer exercise (a JSON spec; the app runs the program in its simulator).
const LMC_SPEC = {
  task: "Input two numbers and output the larger one.",
  starter: "        INP\n        STA A\n        INP\n        STA B\n// compare A and B, then OUT the larger\n        HLT\nA       DAT\nB       DAT\n",
  solution: "        INP\n        STA A\n        INP\n        STA B\n        SUB A\n        BRP BBIG\n        LDA A\n        OUT\n        HLT\nBBIG    LDA B\n        OUT\n        HLT\nA       DAT\nB       DAT\n",
  checks: [{ inputs: [3, 8], outputs: [8] }, { inputs: [9, 2], outputs: [9] }, { inputs: [5, 5], outputs: [5] }],
  hints: ["B − A is zero or positive exactly when B is the larger (or they are equal).", "SUB A, then BRP jumps when the result is not negative."],
  explanation: "Work out B − A. BRP branches when it is zero or positive, so B is output; otherwise the NEG flag is set, there is no branch, and A is output.",
  maxInstructions: 1000,
};
const LMC_STEPS = [{ title: "The larger of two numbers", parts: [{ label: "a", type: "lmc", prompt: "Write an LMC program that inputs two numbers and outputs the larger one.", marks: 3, lmc: LMC_SPEC }] }];
const codingSession = (id) => {
  const java = id === "ses-code-java";
  const lmc = id === "ses-code-lmc";
  const at = "2026-02-16T10:00:00.000Z";
  return {
    __superjson: {
      json: {
        id, workspaceId: "ws-1", userId: "u1", title: lmc ? "The fetch-decode-execute cycle" : java ? "Loops and methods" : "Loops and functions", description: null, depth: "MODERATE", durationMinutes: 20,
        status: "ACTIVE", progress: 0, generating: false, examBoard: null, syllabus: null, topics: null, startDate: at, endDate: null, createdAt: at, updatedAt: at,
        activities: [{
          id: `${id}-act-0`, sessionId: id, type: "WORKSHEET", title: lmc ? "Little Man Computer" : java ? "Code: methods" : "Code: loops and lists", description: null,
          content: { type: "worksheet", format: "coding", language: lmc ? "pseudocode" : java ? "java" : "python", steps: lmc ? LMC_STEPS : java ? JAVA_STEPS : CODING_STEPS },
          order: 0, status: "PENDING", estimatedMinutes: 15, timeSpentSeconds: null, meta: null, highlights: [], createdAt: at, updatedAt: at,
        }],
        comments: [],
      },
      meta: { values: { startDate: ["Date"], createdAt: ["Date"], updatedAt: ["Date"] } },
    },
  };
};
const normOut = (t) => String(t || "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");
const normCell = (v) => { let t = String(v || "").trim(); if (t.length >= 2 && t[0] === t[t.length - 1] && `"'`.includes(t[0])) t = t.slice(1, -1); const l = t.toLowerCase(); if (l === "true" || l === "false") return l; if (["-", "—", "none", "null"].includes(l)) return ""; return t.replace(/ /g, ""); };
function markCoding(input) {
  if (String(input.activityId).startsWith("ses-code-lmc")) {
    // The real server runs the program (src/lib/lmc/lmc.ts); the mock knows the one wrong answer the shots use.
    const ok = /\bBRP\b/i.test(input.answer) && /\bOUT\b/i.test(input.answer);
    const checks = LMC_SPEC.checks.map((c, i) => ({ passed: ok || i > 0, got: ok || i > 0 ? c.outputs : [3] }));
    const achievedPoints = checks.filter((c) => c.passed).length;
    const points = LMC_SPEC.checks.map((c, i) => ({ requirements: `With inputs ${c.inputs.join(", ")} the program outputs ${c.outputs.join(", ")}`, point: 1, achievedPoints: checks[i].passed ? 1 : 0, feedback: "" }));
    const summary = ok ? `All 3 checks pass. ${LMC_SPEC.explanation}` : "With 3 then 8, B − A is 5: positive, not zero, so BRZ does not branch and your program outputs A (3). BRZ only catches equal numbers; BRP branches whenever B − A is zero or positive.";
    return { marking: { points, totalPoints: 3, summary }, achievedPoints, totalPoints: 3, correct: ok, summary, explanation: LMC_SPEC.explanation, code: { gradedBy: "simulator", checks } };
  }
  const steps = String(input.activityId).startsWith("ses-code-java") ? JAVA_STEPS : CODING_STEPS;
  const code = steps[input.stepIndex] && steps[input.stepIndex].parts[0].code;
  if (!code) return null;
  const done = (points, summary, extra) => {
    const achievedPoints = points.reduce((s, p) => s + p.achievedPoints, 0);
    const totalPoints = points.reduce((s, p) => s + p.point, 0);
    return { marking: { points, totalPoints, ...(summary ? { summary } : {}) }, achievedPoints, totalPoints, correct: achievedPoints >= totalPoints, ...(summary ? { summary } : {}), explanation: code.explanation, ...extra };
  };
  if (code.kind === "predict") {
    const want = normOut(code.expectedOutput).split("\n"); const got = normOut(input.answer).split("\n");
    const lines = want.map((w, i) => (got[i] || "").trim() === w.trim()); const ok = lines.every(Boolean) && got.length === want.length;
    return done([{ requirements: "Output", point: 2, achievedPoints: ok ? 2 : 0, feedback: ok ? code.explanation : "You added i each time instead of i * 2, so your totals stopped at 6. The real totals are 2, 6 and 12." }], "", { code: { gradedBy: "exact", lines, expectedOutput: code.expectedOutput } });
  }
  if (code.kind === "trace") {
    let rows = []; try { rows = JSON.parse(input.answer).rows || []; } catch {}
    const cells = code.trace.rows.map((row, r) => code.trace.columns.map((_, c) => { const w = normCell(row[c]); const h = normCell((rows[r] || [])[c]); return !w ? (h ? "wrong" : "empty") : h === w ? "right" : "wrong"; }));
    const cols = code.trace.columns.map((_, c) => cells.every((row) => row[c] !== "wrong"));
    const ok = cols.every(Boolean);
    return done(code.trace.columns.map((c, i) => ({ requirements: `Column ${c}`, point: 1, achievedPoints: cols[i] ? 1 : 0, feedback: "" })), ok ? code.explanation : "The third pass goes wrong: y is 3 and x is 2, so y becomes 3 × 2 = 6. Multiply, don't add.", { code: { gradedBy: "exact", cells } });
  }
  if (input.codeRun && Array.isArray(input.codeRun.results) && input.codeRun.results.length === code.tests.length) {
    const r = input.codeRun.results; const all = r.every((x) => x.passed);
    const failed = r.map((x, i) => (x.passed ? null : `Test ${i + 1} (${code.tests[i].call}) ${x.error ? `stopped with ${x.error}` : `gave ${x.got}, not ${code.tests[i].expected}`}.`)).filter(Boolean);
    const summary = all ? `All tests pass. ${code.explanation}` : `${failed.join(" ")} ${code.kind === "write" ? "Check the condition in your if: n % 2 == 0 is true for even numbers, including 0 and negatives." : code.explanation}`;
    return done(code.tests.map((t, i) => ({ requirements: `${t.call} gives ${t.expected}`, point: 1, achievedPoints: r[i].passed ? 1 : 0, feedback: "" })), summary, { code: { gradedBy: "tests", tests: r.map((x) => ({ passed: !!x.passed })) } });
  }
  // Java: reasoned (the mock looks for the reference loop condition).
  const ok = /while\s*\(\s*n\s*>\s*0\s*\)/.test(input.answer) && /%\s*10/.test(input.answer);
  return done(code.tests.map((t, i) => ({ requirements: `${t.call} gives ${t.expected}`, point: 1, achievedPoints: ok || i === 1 ? 1 : 0, feedback: "" })), ok ? `Each test works through correctly. ${code.explanation}` : "With while (n > 10) the loop stops while n is still one digit, so that digit is never added: sumDigits(123) gives 5 and sumDigits(9045) gives 9. Use while (n > 0).", { code: { gradedBy: "reasoning" } });
}
const codingPrefs = {};

const notesCourse = {
  id: "ib-biology", title: "IB Biology", board: "IB", boardName: "IB Diploma", subject: "Biology", qualification: "IB Diploma",
  levels: ["SL", "HL"], unitLabel: "Theme", sourceNote: "Written against the IB Biology guide (first assessment 2025).", checkedLabel: true,
  units: [{ id: "a1", code: "A1", name: "Water", topics: [
    { id: "a1-1", code: "A1.1", name: "Water", note: "checked", questionCount: 10 },
    { id: "a1-2", code: "A1.2", name: "Nucleic acids", note: "draft", questionCount: 9 },
  ] }],
};
const anonAttempt = { answers: [], finished: false };

// Plans (synthetic) for PLANS=1 and the pay-link fixtures.
const MOCK_PLANS = [
  { id: "plan_free", name: "free", price: 0, description: "", isActive: true, interval: null, kind: "recurring", accessUntil: null, monthlyTokens: 0, limit: { maxStorageBytes: 500000000 } },
  { id: "plan_starter", name: "starter", price: 5, description: "", isActive: false, interval: "month", kind: "recurring", accessUntil: null, monthlyTokens: 1000, limit: { maxStorageBytes: 5000000000 } },
  { id: "plan_pro", name: "pro", price: 12, description: "", isActive: false, interval: "month", kind: "recurring", accessUntil: null, monthlyTokens: 3000, limit: { maxStorageBytes: 20000000000 } },
  { id: "plan_pass_2027_exams", name: "Exam Pass 2027", price: 29, description: "", isActive: false, interval: null, kind: "pass", accessUntil: "2027-07-15T23:59:59.000Z", monthlyTokens: 1000, limit: { maxStorageBytes: 5000000000 } },
];
function payLinkPlan(planId) {
  const p = MOCK_PLANS.find((x) => x.id === planId) || MOCK_PLANS[2];
  return { id: p.id, name: p.name, price: p.price, interval: p.interval, accessUntil: p.accessUntil, monthlyTokens: p.monthlyTokens, kind: p.kind };
}
function payLinkView(token) {
  if (token.includes("missing")) return null;
  const state = (status, reason = null) => ({
    status,
    reason,
    firstName: token.includes("noname") ? null : "Maya",
    plan: payLinkPlan(token.includes("pass") ? "plan_pass_2027_exams" : "plan_pro"),
    expiresAt: "2026-03-18T10:00:00.000Z",
    refundDays: 14,
    payable: true,
  });
  if (token.includes("paid")) return state("paid");
  if (token.includes("sorted")) return state("unavailable", "sorted");
  if (token.includes("replaced")) return state("unavailable", "replaced");
  if (token.includes("expired")) return state("expired");
  return state("open");
}

function handleProc(path, input) {
  if (process.env.MOCK_LOG_ALL) console.log(`[mock] ${path} ${JSON.stringify(input)}`);
  switch (path) {
    case "auth.getSession":
      // SIGNED_OUT=1: a visitor with no account (the public pages' signed-out state).
      if (process.env.SIGNED_OUT === "1") return null;
      // ADMIN=1 signs the demo user in as a System Admin so /admin renders.
      if (process.env.ADMIN === "1") return { user: { ...user, role: { name: "System Admin" } } };
      // SIGNED_OUT=1: no session (the public notes pages and their Quick 5 with no account).
      if (process.env.SIGNED_OUT === "1") return null;
      return { user };
    case "rating.getPrompt":
      // RATING=1 shows the monthly rating card (bottom right) so the overflow audit sees it over the page.
      return { due: process.env.RATING === "1" };
    case "reminders.get":
    case "reminders.setStudyTime":
      return { studyReminderMinute: input && "minute" in input ? input.minute : 7 * 60, pushAvailable: true, timezone: "UTC" };
    case "admin.getTrends":
      return trendsFixture(input?.range);
    case "admin.generationEvalSummary":
      return generationEvalFixture();
    case "admin.runGenerationEval":
      return { started: true };
    case "admin.getWeeklyCohorts":
      return cohortsFixture(input?.weeks);
    case "workspace.getTree":
      // EMPTY=1 simulates a brand-new user (triggers first-session onboarding).
      if (process.env.EMPTY === "1") return { folders: [], workspaces: [] };
      return { folders, workspaces };
    case "workspace.getNotesOutline": {
      // While organizeNotes is "running" (it answers after ORGANIZE_MS), topics appear one at a time, as on the server.
      const run = organizing[input && input.workspaceId];
      if (run && Date.now() - run.start < ORGANIZE_MS) {
        const n = Math.floor(((Date.now() - run.start) / ORGANIZE_MS) * (run.outline.topics.length + 1));
        if (n > 0) return { ...run.outline, topics: run.outline.topics.slice(0, n), partial: true };
        return run.previous;
      }
      return notesOutlines[input && input.workspaceId] || null;
    }
    case "workspace.organizeNotes": {
      const ws = workspaces.find((w) => w.id === (input && input.workspaceId));
      const ids = ((ws && (ws.uploads || ws.files || ws.materials)) || []).map((f) => f.id);
      const outline = {
        generatedAt: new Date().toISOString(),
        fileCount: ids.length || 1,
        topics: [
          { title: "First law and internal energy", summary: "How heat, work and internal energy are related for an ideal gas.", points: ["The first law is $Q = \\Delta U + W$.", "For a monatomic ideal gas, $\\Delta U = \\frac{3}{2} nR\\,\\Delta T$.", "Work done by the gas is the area under its $pV$ curve."], fileIds: ids.slice(0, 2) },
          { title: "Gas processes", summary: "Isothermal, adiabatic, isobaric and isovolumetric changes.", points: ["In an adiabatic process $Q = 0$ and $pV^{\\gamma}$ is constant.", "In an isothermal process $\\Delta U = 0$, so $Q = W$.", "In an isovolumetric process $W = 0$."], fileIds: ids.slice(0, 1) },
          { title: "Heat engines and efficiency", summary: "Engines turn part of the heat taken in into work; Carnot sets the limit.", points: ["Efficiency is $\\eta = W / Q_h$.", "The Carnot efficiency is $1 - T_c / T_h$.", "A clockwise cycle on a $pV$ diagram gives net work out."], fileIds: ids.slice(1, 3) },
          { title: "Entropy and the second law", summary: "Entropy of an isolated system never decreases.", points: ["Entropy change is $\\Delta S = Q / T$.", "The entropy of an isolated system never decreases."], fileIds: ids.slice(0, 1) },
        ],
      };
      organizing[input.workspaceId] = { start: Date.now(), outline, previous: notesOutlines[input.workspaceId] || null };
      notesOutlines[input.workspaceId] = outline;
      return { __delayMs: ORGANIZE_MS, value: { outline, renamed: 1 } };
    }
    case "workspace.getUploadPreviews":
      return [];
    case "workspace.getSharedWith":
      return { shared: [] };
    case "workspace.create": {
      const id = `ws-new-${wsCounter++}`;
      workspaces.push({
        id,
        title: (input && input.name) || "New workspace",
        folderId: null,
        icon: "book",
        color: "green",
        updatedAt: new Date().toISOString(),
        uploads: [],
        owner: user,
        members: [],
      });
      return { id, title: (input && input.name) || "New workspace" };
    }
    case "workspace.uploadFiles":
      return ((input && input.files) || []).map((f, i) => ({
        fileId: `file-${i}`,
        uploadUrl: `http://localhost:4600/upload/file-${i}`,
      }));
    case "workspace.uploadAndAnalyzeMediaConcurrent":
      return { ok: true };
    case "copilot.createConversation":
      return { id: "conv-1", title: (input && input.title) || "Study bot" };
    case "copilot.listConversations":
      return [];
    case "workspace.get": {
      const id = input && input.id;
      return workspaces.find((w) => w.id === id) || workspaces[0];
    }
    case "studySession.list": {
      if (process.env.EMPTY === "1" || !input || input.workspaceId !== "ws-1")
        return [];
      // One resumable session so the dashboard hero shows the progress block.
      const listAct = (n, title, status) => ({
        id: `act-${n}`,
        sessionId: "ses-1",
        type: "READING",
        title,
        description: null,
        content: { text: "…" },
        order: n,
        status,
        estimatedMinutes: 5,
        timeSpentSeconds: null,
        meta: null,
        highlights: [],
        createdAt: "2026-02-16T10:00:00.000Z",
        updatedAt: "2026-02-16T10:00:00.000Z",
      });
      return {
        __superjson: {
          json: [
            {
              id: "ses-1",
              workspaceId: "ws-1",
              userId: "u1",
              title: "Energetics recap",
              description: "Hess's law and bond enthalpies",
              depth: "MODERATE",
              durationMinutes: 15,
              status: "ACTIVE",
              progress: 40,
              generating: false,
              examBoard: null,
              syllabus: null,
              topics: null,
              startDate: "2026-02-16T10:00:00.000Z",
              endDate: null,
              createdAt: "2026-02-16T10:00:00.000Z",
              updatedAt: "2026-02-16T10:00:00.000Z",
              activities: [
                listAct(0, "Read: Hess's law essentials", "COMPLETED"),
                listAct(1, "Read: Bond enthalpies", "PENDING"),
              ],
              comments: [],
            },
          ],
          meta: {
            values: {
              "0.startDate": ["Date"],
              "0.createdAt": ["Date"],
              "0.updatedAt": ["Date"],
            },
          },
        },
      };
    }
    case "studySession.create": {
      const now = new Date().toISOString();
      const id = `ses-new-${Date.now()}`;
      const title = (input && input.title) || "Study session";
      const topics = (input && input.topics) || "";
      const session = {
        id,
        workspaceId: (input && input.workspaceId) || "ws-1",
        userId: "u1",
        title,
        description: null,
        depth: (input && input.depth) || "MODERATE",
        durationMinutes: (input && input.durationMinutes) || 30,
        status: "ACTIVE",
        progress: 0,
        generating: false,
        examBoard: (input && input.examBoard) || null,
        syllabus: (input && input.syllabus) || null,
        topics: topics || null,
        startDate: now,
        endDate: null,
        createdAt: now,
        updatedAt: now,
        comments: [],
        activities: [
          {
            id: `${id}-act-0`,
            sessionId: id,
            type: "READING",
            title: `Read: ${title}`,
            description: null,
            content: {
              text:
                topics ||
                "Your notes are in. This mock plan is a stand-in until the real generator runs.",
            },
            order: 0,
            status: "PENDING",
            estimatedMinutes: 10,
            timeSpentSeconds: null,
            meta: null,
            highlights: [],
            createdAt: now,
            updatedAt: now,
          },
        ],
      };
      createdSessions[id] = session;
      return sessionEnvelope(session);
    }
    case "studySession.startCheck":
    case "course.startCheck":
      if (process.env.CODING !== "1") return null;
      return { askConfidence: false, askTopicIds: [], papers: [], paperId: null, paperChosen: true, ...(codingPrefs.proportion ? {} : { coding: codingOptions() }) };
    case "studySession.codingSettings":
      if (process.env.CODING !== "1") return { relevant: false, proportion: null, language: null, difficulty: null, languageOptions: [], why: "title" };
      return { relevant: true, proportion: codingPrefs.proportion || null, language: codingPrefs.language || "python", difficulty: codingPrefs.difficulty || null, languageOptions: ["python", "java", "pseudocode"], why: "course" };
    case "studySession.setCodingPreference":
      Object.assign(codingPrefs, Object.fromEntries(Object.entries(input || {}).filter(([k, v]) => k !== "workspaceId" && v != null)));
      return { relevant: true, proportion: codingPrefs.proportion || "none", language: codingPrefs.language || "python", difficulty: codingPrefs.difficulty || null, languageOptions: ["python", "java", "pseudocode"], why: "course" };
    case "studySession.markWorksheetAnswer": {
      if (input && String(input.activityId).startsWith("ses-code")) return markCoding(input);
      return null;
    }
    case "studySession.get": {
      const id = (input && input.id) || "ses-1";
      if (id === "ses-code" || id === "ses-code-java" || id === "ses-code-lmc") return codingSession(id);
      if (createdSessions[id]) return sessionEnvelope(createdSessions[id]);
      if (id === "ses-q1" || id === "ses-q1-wait" || id === "ses-bank") return sessionEnvelope(q1Session(id));
      const act = (n, title, text) => ({
        id: `act-${n}`,
        sessionId: id,
        type: "READING",
        title,
        description: null,
        content: { text },
        order: n,
        status: "PENDING",
        estimatedMinutes: 5,
        timeSpentSeconds: null,
        meta: null,
        highlights: [],
        createdAt: "2026-02-16T10:00:00.000Z",
        updatedAt: "2026-02-16T10:00:00.000Z",
      });
      return {
        __superjson: {
          json: {
            id,
            workspaceId: "ws-1",
            userId: "u1",
            title: "Energetics recap",
            description: "Hess's law and bond enthalpies",
            depth: "MODERATE",
            durationMinutes: 15,
            status: process.env.DONE ? "COMPLETED" : "ACTIVE",
            progress: process.env.DONE ? 100 : 40,
            generating: false,
            examBoard: null,
            syllabus: null,
            topics: null,
            startDate: "2026-02-16T10:00:00.000Z",
            endDate: null,
            createdAt: "2026-02-16T10:00:00.000Z",
            updatedAt: "2026-02-16T10:00:00.000Z",
            activities: [
              // One COMPLETED reading (drives the cheer pill: completedCount >= 1)
              { ...act(0, "Read: Hess's law essentials",
                "Hess's law states that the total enthalpy change of a reaction is independent of the route taken. Enthalpy is a state function, so cycles let you compute unknown enthalpies from known ones."),
                status: "COMPLETED" },
              // An MCQ activity so correct answers can fire the confetti burst.
              { ...act(1, "Quiz: Hess's law", ""),
                type: "MCQ",
                content: {
                  type: "mcq",
                  questions: [
                    {
                      question: "Hess's law works because enthalpy is a…",
                      options: ["path function", "state function", "rate constant", "unit of heat"],
                      correctIndex: 1,
                      explanation: "Enthalpy depends only on the state, not the route.",
                    },
                    {
                      question: "Bond enthalpy values are…",
                      options: ["exact", "averages over many molecules"],
                      correctIndex: 1,
                      explanation: "Tabulated bond enthalpies are averages, so results are approximate.",
                    },
                  ],
                } },
              // Vocab recall + cloze so their confetti paths are reachable too.
              { ...act(2, "Recall: key terms", ""),
                type: "VOCAB_RECALL",
                content: {
                  type: "vocab_recall",
                  terms: [
                    { term: "Enthalpy", definition: "Heat content of a system at constant pressure.", result: null },
                    { term: "State function", definition: "A property that depends only on the current state.", result: null },
                  ],
                } },
              { ...act(3, "Cloze: fill the blanks", ""),
                type: "CLOZE",
                content: {
                  type: "cloze",
                  passages: [
                    { textWithBlanks: "Hess's law works because enthalpy is a {{blank}} function.", answers: ["state"] },
                  ],
                } },
              act(4, "Read: Bond enthalpies",
                "Bond enthalpy is the energy needed to break one mole of a bond in gaseous molecules. Reaction enthalpy ≈ bonds broken minus bonds formed; values are averages, so results are approximate."),
            ].map((a) => (process.env.DONE ? { ...a, status: "COMPLETED" } : a)),
            comments: [],
          },
          meta: {
            values: {
              startDate: ["Date"],
              createdAt: ["Date"],
              updatedAt: ["Date"],
            },
          },
        },
      };
    }
    case "studySession.updateActivityStatus":
      return { ok: true };
    case "studySession.pullFromBank":
      return [];
    case "studySession.listBank": {
      // DECKS=1: one flashcard deck in ws-1 so /flashcards shows a deck grid.
      if (process.env.DECKS === "1" && input && input.workspaceId === "ws-1")
        return [
          {
            id: "bank-deck-1",
            kind: "FLASHCARD_DECK",
            title: "Energetics key terms",
            topic: "Thermochemistry",
            content: {
              type: "flashcard_review",
              cards: [
                { front: "Define enthalpy", back: "Heat content at constant pressure" },
                { front: "Exothermic ΔH sign?", back: "Negative" },
                { front: "Hess's law", back: "Total ΔH is path-independent" },
              ],
            },
          },
        ];
      return [];
    }
    case "planner.disconnectCalendar":
      return { ok: true };
    case "planner.getPlan":
    case "planner.updatePlan":
      if (WEEK_MODE && path === "planner.updatePlan" && typeof input?.autoPlan === "boolean") mockWeek.autoPlan = input.autoPlan;
      return { dailyGoalMin: 25, examTitle: "Bio Paper 1", examDate: new Date(Date.now() + 23 * 86400000), windowStart: "15:00", windowEnd: "19:00", weekdays: [1, 2, 3, 4, 5, 6, 0], timezone: "UTC", ...(WEEK_MODE && WEEK_MODE !== "legacy-empty" ? { autoPlan: mockWeek.autoPlan } : {}) };
    case "planner.addBlock": {
      const id = `manual-${Date.now().toString(36)}`;
      const ws = workspaces.find((w) => w.id === input?.workspaceId);
      mockWeek.blocks.push({ id, date: input.date, start: input.start, end: input.end, workspaceId: input.workspaceId, title: input.title || ws?.title || "Study" });
      return { id };
    }
    case "planner.removeBlock":
      mockWeek.blocks = mockWeek.blocks.filter((b) => b.id !== input?.id);
      return { ok: true };
    case "planner.messages":
      return WEEK_MODE && WEEK_MODE !== "legacy-empty" ? { unread: 0, messages: [mockOfferNote()] } : null;
    case "planner.markRead":
      return { ok: true };
    case "planner.addPrep": {
      if (mockWeek.offerAddedAt) return { added: 0, ids: [] };
      const offer = mockOfferNote().meta.offer[0];
      mockWeek.offerAddedAt = new Date().toISOString();
      const ids = offer.blocks.map((b, i) => `manual-prep-${i}`);
      offer.blocks.forEach((b, i) => mockWeek.blocks.push({ id: ids[i], date: b.date, start: b.start, end: b.end, title: b.title }));
      return { added: ids.length, ids };
    }
    case "flashcards.generateFromPrompt":
      return { artifact: { id: "bank-deck-1", title: input?.title ?? "Flashcards", generating: true } };
    case "flashcards.isGenerating":
      return { generating: false, metadata: null };
    case "planner.replan":
      return { ok: true, source: "ai" };
    case "planner.getWeek": {
      const monday = new Date(); monday.setUTCHours(0, 0, 0, 0); monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      const ymd = (d) => d.toISOString().slice(0, 10);
      const today = ymd(new Date());
      const busyFor = (i) => (i === 2 ? [{ title: "Football training", start: 960, end: 1050 }] : i === 4 ? [{ title: "Dentist", start: 1020, end: 1080 }] : []);
      // WEEK (see mockWeek): the student's own week while "Plan my weeks for me" is off, or an older server's empty week.
      const ownWeek = WEEK_MODE && WEEK_MODE !== "legacy-empty" && !mockWeek.autoPlan;
      if (WEEK_MODE === "placed" && !mockWeek.seeded) {
        mockWeek.seeded = true;
        const on = (i) => { const d = new Date(monday); d.setUTCDate(monday.getUTCDate() + i); return ymd(d); };
        mockWeek.blocks.push(
          { id: "manual-a", date: on(0), start: 990, end: 1035, workspaceId: "ws-1", title: "Chemistry HL" },
          { id: "manual-b", date: on(2), start: 1080, end: 1110, workspaceId: "ws-2", title: "History Paper 2" },
          { id: "manual-c", date: on(3), start: 930, end: 990, workspaceId: "ws-1", title: "Chemistry HL" },
          { id: "manual-d", date: on(5), start: 600, end: 630, title: "Study" },
        );
      }
      const blocksFor = (date, i) => {
        if (ownWeek) return mockWeek.blocks.filter((b) => b.date === date).map((b) => ({ kind: "session", ...b }));
        if (WEEK_MODE === "legacy-empty") return [];
        if (date < today || i === 6) return [];
        const list = [
          [{ kind: "review", title: "Flashcards · 12 due", start: 900, end: 915 }, { kind: "session", title: "Energetics — bond enthalpies", start: 925, end: 970, sessionId: "ses-1", workspaceId: "ws-1", why: "most left to cover" }],
          [{ kind: "session", title: "Thermodynamics — short answers", start: 900, end: 945, sessionId: "ses-1", workspaceId: "ws-1" }],
          [{ kind: "session", title: "Energetics — Hess's law", start: 1065, end: 1110, sessionId: "ses-1", workspaceId: "ws-1", why: "after football" }],
          [{ kind: "session", title: "Thermodynamics — entropy", start: 900, end: 950, sessionId: "ses-1", workspaceId: "ws-1" }],
          [{ kind: "session", title: "Energetics recap", start: 900, end: 940, sessionId: "ses-1", workspaceId: "ws-1", why: "before the dentist" }],
          [{ kind: "review", title: "Flashcards · 12 due", start: 960, end: 975 }, { kind: "session", title: "Mock paper, section A", start: 990, end: 1050, sessionId: "ses-1", workspaceId: "ws-1", why: "exam in 3 weeks" }],
        ];
        return (list[i] ?? []).map((b, j) => ({ id: `${date}-${j}`, ...b }));
      };
      const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setUTCDate(monday.getUTCDate() + i); return ymd(d); })
        .map((date, i) => ({ date, busy: busyFor(i), slots: blocksFor(date, i) }));
      const week = { plan: { dailyGoalMin: 45, examTitle: "Bio Paper 1", examDate: new Date(Date.now() + 23 * 86400000), windowStart: "15:00", windowEnd: "19:00", weekdays: [1, 2, 3, 4, 5, 6, 0], timezone: "UTC" }, weekStart: ymd(monday), days, plannedMinutes: days.reduce((n, d) => n + d.slots.reduce((m, s) => m + s.end - s.start, 0), 0), unscheduled: 0, lessonsLeft: 5, lessonsTotal: 14, dueCards: 12, nudge: { date: days[6].date, minutes: 10 }, summary: "Energetics gets the early part of the week while it has the most left; Wednesday moves to after football and Friday finishes before the dentist. Sunday is a rest day.", source: "ai", calendar: { connected: true, email: "demo@scribe.study", error: null } };
      if (!WEEK_MODE) return week;
      if (WEEK_MODE === "legacy-empty") return { ...week, nudge: null, summary: "" };
      return { ...week, plan: { ...week.plan, autoPlan: mockWeek.autoPlan }, autoPlan: mockWeek.autoPlan, ...(ownWeek ? { nudge: null, summary: "", source: "fallback" } : {}) };
    }
    case "flashcards.getDueReview":
      return { total: 0, cards: [] };
    case "podcast.listEpisodes":
      return [];
    case "podcast.getAvailableVoices":
      return [];
    case "podcast.getCharacters":
      return [];
    case "flashcards.getMasteryMatrix":
      return [
        {
          topic: "Thermochemistry",
          proficiency: 42,
          cardsStudied: 8,
          cardsTotal: 20,
          attempts: 8,
        },
        {
          topic: "Hess's law",
          proficiency: 18,
          cardsStudied: 2,
          cardsTotal: 12,
          attempts: 3,
        },
        {
          topic: "Bond enthalpies",
          proficiency: 0,
          cardsStudied: 0,
          cardsTotal: 10,
          attempts: 0,
        },
      ];
    case "studySession.activityCalendar":
      return [];
    case "workspace.marketplaceArtifacts":
      return [];
    case "payment.getPlans":
      // PLANS=1: Free, Starter, Pro and an exam pass (the pricing page, the wall and "Ask a parent to pay").
      return process.env.PLANS === "1" ? MOCK_PLANS : [];
    case "payment.getUsageOverview":
      // With PLANS=1 the pricing page has what it needs; without it, null as before.
      if (process.env.PLANS !== "1") return null;
      return { hasActivePlan: false, usage: { storageBytes: 120000000 }, limits: { maxStorageBytes: 500000000 }, tokens: { balance: 120, monthlyAllowance: 0, planName: "Free" } };
    // "Ask a parent to pay" (/pay/<token>): the token picks the state the parent's page shows.
    // demo-open (or anything else), demo-pass, demo-paid, demo-sorted, demo-replaced, demo-expired, demo-missing (unknown link).
    case "payLink.view":
      return payLinkView(String(input?.token ?? ""));
    case "payLink.create":
      return {
        token: "demo-open",
        url: `http://localhost:${process.env.E2E_APP_PORT || 3310}/pay/demo-open`,
        expiresAt: "2026-03-18T10:00:00.000Z",
        firstName: input?.firstName ?? "Demo",
        plan: payLinkPlan(input?.planId),
      };
    case "payLink.checkout":
      return { url: "https://checkout.airwallex.test/demo" };
    case "payment.getTokenBalance":
      return { balance: 120 };
    case "stats.public":
      // Landing page stats strip (set STATS_FAIL=1 to test the fallback path)
      if (process.env.STATS_FAIL) throw new Error("stats unavailable");
      if (process.env.STATS_NULL) return null;
      return { artifacts: 2345, activities: 512, countries: 23, minutes: 8900 };
    // Pages the layout audit (e2e/overflow) visits. Synthetic data only.
    case "home.summary": {
      const subj = (id, title, family, done, total) => ({ id, title, folderId: null, subjectFamily: family, createdAt: "2026-01-10T09:00:00.000Z", lastActivityAt: "2026-03-03T18:00:00.000Z", materialCount: 3, sessionsTotal: total, sessionsDone: done, next: { sessionId: "ses-1", title: "Quiz: Hess's law", generating: false } });
      return {
        version: 1,
        action: { kind: "continue", workspaceId: "ws-1", subject: "Chemistry HL", sessionId: "ses-1", title: "Quiz: Hess's law", activityTitle: "Enthalpy cycles", quick: false, minutes: 12, href: "/workspace/ws-1/session/ses-1" },
        subjects: [subj("ws-1", "Chemistry HL", "science", 3, 8), subj("ws-2", "History of the Twentieth Century: Authoritarian States and the Cold War", "humanities", 1, 5)],
        due: { mistakes: 3, questions: 5, cards: 12, questionsWorkspaceId: "ws-1" },
        streak: { current: 4, todayDone: false },
        nextExam: { id: "ex-1", title: "Paper 1", subject: "Chemistry HL", date: "2026-05-04", daysLeft: 61 },
      };
    }
    case "notifications.unreadCount":
      return 0;
    case "notifications.list":
      return [];
    case "streak.get":
      return { current: 4, longest: 9, goalMin: 20, todayMinutes: 12, todayDone: false, todayGoalMet: false, freezes: 1, week: [] };
    case "rewards.get":
      return { balance: 120, earned: 160, spent: 40, freezes: 1, maxFreezes: 2, owned: [], theme: null, outfit: null, catalog: [] };
    case "payment.getPlanCaps":
      // MOCKS_SAVE=1: a brand-new free account (one subject), for the /mocks plan saved after signup.
      if (process.env.MOCKS_SAVE === "1") return { paid: false, caps: { workspaces: 1, studySessions: 2, flashcardTests: 5 }, used: { workspaces: 0, studySessions: 0, flashcardTests: 0 }, trialDays: 7, trialEndsAt: null, completedSessions: 0 };
      return { paid: false, caps: {}, used: {}, trialDays: 0, trialEndsAt: null, completedSessions: 3 };
    case "course.list":
      return CATALOG.map(courseSummary);
    case "course.get":
      return courseOutline(input?.courseId);
    case "campaign.previewPlan":
      return planPreviewFixture(input);
    case "campaign.track":
      return { ok: true };
    case "course.enroll":
      return { workspaceId: "ws-1" };
    case "planner.today": {
      if (process.env.MOCKS_SAVE !== "1") return null;
      const today = process.env.MOCK_TODAY || ymd(new Date());
      const task = { id: "pt-1", date: today, kind: "learn", workspaceId: "ws-1", subject: "IB Biology", examId: "exam-1", examTitle: "IB Biology HL", topic: "water", label: "Water", minutes: 25, status: "planned", movedFrom: null, pinned: false, sessionId: null };
      return { today, tasks: [task], exams: [], weekdayMinutes: [45, 45, 45, 45, 45, 45, 45], minutesToday: 45, movedForward: 0, missedYesterday: 0, next: null };
    }
    case "planner.startTask":
      return { path: "/workspace/ws-1/session/ses-1", sessionId: "ses-1" };
    case "planner.saveExam":
      return { id: "exam-1" };
    case "planner.setWeekdayMinutes":
      return { ok: true };
    case "publicNotes.course":
      return input?.courseId === notesCourse.id ? notesCourse : null;
    case "publicNotes.topic": {
      const row = notesCourse.units[0].topics.find((t) => t.id === input?.topicId);
      if (input?.courseId !== notesCourse.id || !row) return null;
      return {
        course: notesCourse, unitId: "a1", topic: { ...row, objectives: ["Explain why water is polar and how hydrogen bonds form between water molecules."] },
        note: null, updatedAt: "2026-12-01T09:00:00.000Z", access: { locked: false },
        questions: notesQuick5.map((q, i) => ({ id: `q${i}`, stem: q.question, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, difficulty: q.difficulty, commandTerm: null, marks: 1 })),
      };
    }
    case "publicNotes.track":
      return { ok: true };
    // The notes page's Quick 5 with no account (server src/routers/anon.ts).
    // ANON_REFUSE=<code> refuses startNotes the way the server does at a cap.
    case "anon.startNotes":
      if (process.env.ANON_REFUSE) throw Object.assign(new Error(`${process.env.ANON_REFUSE}: You've done today's free Quick 5s on this device. Create a free account to keep going.`), { code: "TOO_MANY_REQUESTS" });
      anonAttempt.answers = notesQuick5.map(() => null);
      anonAttempt.finished = false;
      return { attemptId: "anon-1", title: "A1.1 Water", questions: notesQuick5, triesLeft: 9 };
    case "anon.submit":
      anonAttempt.answers = input?.answers ?? anonAttempt.answers;
      anonAttempt.finished = !!input?.finished;
      return { correct: anonAttempt.answers.filter((a, i) => a === notesQuick5[i].correctIndex).length, total: 5, finished: anonAttempt.finished };
    case "anon.get":
      return { id: "anon-1", title: "A1.1 Water", source: "notes", questions: notesQuick5, answers: anonAttempt.answers, correct: null, total: 5, finished: anonAttempt.finished, expiresAt: new Date(Date.now() + 86400000).toISOString(), claimed: null, courseId: "ib-biology", topicId: "a1-1" };
    case "anon.claim":
      return { workspaceId: "ws-1", sessionId: "sess-1" };
    case "course.mine":
    case "proficiency.list":
    case "publicNotes.courses":
    case "coursework.documents":
    case "coursework.rubrics":
      return [];
    case "coursework.status":
      return { tier: "free", allowed: true, reason: null, limit: 2, period: "month", usedThisMonth: 0, remainingThisMonth: 2, usedToday: 0, remainingToday: 2, resetsAt: new Date("2026-04-01T00:00:00Z").toISOString(), timezone: "UTC", access: true, creditsLeft: 0, useCredit: false, ultraAvailable: false, ultraPlanId: null };
    case "myNotes.list":
      return { notes: [], max: 50 };
    case "mistakes.summary":
      return {
        counts: { NEVER_CORRECTED: 3, CORRECTED: 1, STILL_INCORRECT: 1 },
        open: 4, total: 5, practiceMinutes: 5,
        subjects: [{ workspaceId: "ws-1", title: "Chemistry HL", open: 4, total: 5 }],
      };
    case "mistakes.list": {
      const base = { yourAnswer: "Exothermic", rightAnswer: "Endothermic", explanation: "Bond breaking absorbs energy, so ΔH is positive.", detail: {}, wrongCount: 2, lastWrongAt: "2026-03-02T09:00:00.000Z", correctedAt: null, workspaceId: "ws-1", workspaceTitle: "Chemistry HL", session: null, courseTopic: null, note: null, hasNote: false };
      return {
        items: [
          // A long answer that lost one mark: listed once, under one topic, with its marks and the point it missed.
          { ...base, id: "m5", kind: "part", state: "NEVER_CORRECTED", wrongCount: 1, lastWrongAt: "2026-03-04T09:00:00.000Z", label: "Energetics", courseTopic: { courseId: "ib-chemistry", topicId: "r1-2", code: "R1.2", title: "Energy cycles in reactions" }, session: { id: "sess-1", title: "Energetics", date: "2026-03-04T09:00:00.000Z" }, prompt: "Explain, in terms of bonds broken and bonds formed, why the combustion of methane is exothermic. [4]", yourAnswer: "Bonds in methane and oxygen are broken, which takes in energy. New bonds form in carbon dioxide and water, which gives out energy. More energy is given out than taken in, so the reaction is exothermic.", rightAnswer: "Breaking the C–H bonds in methane and the O=O bonds in oxygen takes in energy. Forming the C=O bonds in carbon dioxide and the O–H bonds in water gives out energy. More energy is given out forming bonds than is taken in breaking them, so ΔH is negative and the reaction is exothermic.", explanation: "Clear on breaking, forming and the overall energy change. Missed: Names the bonds broken (C–H, O=O) and the bonds formed (C=O, O–H)", detail: { achieved: 3, total: 4 } },
          { ...base, id: "m1", kind: "mcq", state: "NEVER_CORRECTED", label: "Energetics", prompt: "Is breaking the O=O bond exothermic or endothermic?" },
          { ...base, id: "m2", kind: "part", state: "STILL_INCORRECT", label: "Hess's law and enthalpy cycles for combustion of long-chain alkanes", prompt: "Use Hess's law to calculate the standard enthalpy change of formation of ethanol from the enthalpies of combustion given in the data booklet, showing every step of the cycle.", yourAnswer: "-235 kJ mol⁻¹", rightAnswer: "-277 kJ mol⁻¹", detail: { achieved: 1, total: 3 } },
          { ...base, id: "m3", kind: "card", state: "NEVER_CORRECTED", label: "Kinetics", prompt: "Define activation energy.", yourAnswer: "The energy released", rightAnswer: "The minimum energy colliding particles need to react" },
          { ...base, id: "m4", kind: "mcq", state: "CORRECTED", label: "Bonding", prompt: "Which molecule is polar: CO₂ or H₂O?", yourAnswer: "CO₂", rightAnswer: "H₂O", correctedAt: "2026-03-03T09:00:00.000Z" },
        ],
        nextCursor: null,
      };
    }
    default:
      // Set MOCK_LOG_MISSING=1 to list procedures with no fixture.
      if (process.env.MOCK_LOG_MISSING) console.log(`[mock] no fixture: ${path}`);
      return null; // generic fallback
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  // Any localhost port (the overflow audit runs the app on its own port).
  const origin = req.headers.origin;
  res.setHeader("Access-Control-Allow-Origin", origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) ? origin : "http://localhost:3000");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  if (url.pathname.startsWith("/upload/") && req.method === "PUT") {
    req.on("data", () => {});
    req.on("end", () => {
      res.writeHead(200);
      res.end("ok");
    });
    return;
  }

  if (url.pathname === "/copilot/stream" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.writeHead(200, { "content-type": "text/event-stream" });
      const answer =
        "Got it — IB Chemistry HL, focusing on energetics. Press Start study session when you are ready, or tell me which topic to weight first: Hess's law, bond enthalpies, or entropy.";
      const words = answer.split(" ");
      let i = 0;
      const tick = setInterval(() => {
        if (i < words.length) {
          res.write(
            `data: ${JSON.stringify({ type: "delta", text: words[i] + " " })}\n\n`,
          );
          i++;
        } else {
          clearInterval(tick);
          res.write(
            `data: ${JSON.stringify({
              type: "final",
              answer,
              widgets: [],
              visualizations: [],
              highlights: [],
            })}\n\n`,
          );
          res.end();
        }
      }, 30);
    });
    return;
  }

  if (url.pathname.startsWith("/trpc/")) {
    const procs = url.pathname.slice(6).split(",");
    const isBatch = url.searchParams.get("batch") === "1";

    const respond = (inputs) => {
      let delay = 0;
      let status = 200;
      const results = procs.map((p, i) => {
        let data;
        try {
          data = handleProc(p, inputs[i]);
        } catch (err) {
          // A thrown fixture answers like a tRPC error (e.g. anon.startNotes at a cap).
          status = 429;
          return { error: { json: { message: err.message, code: -32029, data: { code: err.code || "INTERNAL_SERVER_ERROR", path: p } } } };
        }
        if (data && data.__delayMs) {
          delay = Math.max(delay, data.__delayMs);
          data = data.value;
        }
        return {
          result: { data: data && data.__superjson ? data.__superjson : sj(data) },
        };
      });
      setTimeout(() => {
        res.writeHead(isBatch ? 200 : status, { "content-type": "application/json" });
        res.end(JSON.stringify(isBatch ? results : results[0]));
      }, delay);
    };

    if (req.method === "GET") {
      let inputs = [];
      const raw = url.searchParams.get("input");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isBatch) {
          inputs = procs.map((_, i) => parsed[String(i)] && parsed[String(i)].json);
        } else {
          inputs = [parsed.json];
        }
      }
      respond(inputs);
    } else {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        let inputs = [];
        try {
          const parsed = JSON.parse(body || "{}");
          if (isBatch) {
            inputs = procs.map((_, i) => parsed[String(i)] && parsed[String(i)].json);
          } else {
            inputs = [parsed.json];
          }
        } catch {}
        respond(inputs);
      });
    }
    return;
  }

  res.writeHead(404);
  res.end("not found");
});

const PORT = Number(process.env.MOCK_PORT || 4600);
server.listen(PORT, () => console.log(`mock trpc on ${PORT}`));
