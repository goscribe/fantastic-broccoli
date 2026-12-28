import type { TraceStep } from "@/lib/generation-trace";
import { rpc } from "./study-session";

/**
 * Typed client for the server's `admin` tRPC router.
 *
 * The published @goscribe/server package predates the content-QA procedures
 * (`getWorkspaceContent`, `getArtifactContent`, `getStudySessionContent`,
 * `setArtifactArchived`), so — as with study-session.ts — the contracts below
 * mirror the router's zod schemas and Prisma models 1:1.
 */

export type ArtifactType =
  | "STUDY_GUIDE"
  | "FLASHCARD_SET"
  | "WORKSHEET"
  | "MEETING_SUMMARY"
  | "PODCAST_EPISODE"
  | "STORAGE";

export type ArtifactKind =
  | "WORKSHEET"
  | "MCQ_POOL"
  | "FLASHCARD_DECK"
  | "VOCAB_DECK"
  | "CLOZE_PASSAGE"
  | "READING_CHUNK"
  | "FIGURE";

export type ActivityLogCategory =
  | "AUTH"
  | "WORKSPACE"
  | "BILLING"
  | "ADMIN"
  | "CONTENT"
  | "SYSTEM";

export type ActivityLogStatus = "SUCCESS" | "FAILURE";

export type FileAnalysisStatus =
  | "NOT_ANALYZED"
  | "QUEUED"
  | "ANALYZING"
  | "ANALYZED"
  | "FAILED";

export interface AdminUserRef {
  id: string;
  name: string | null;
  email: string | null;
}

/** A provider subscription of the user's own that still charges them. */
export interface BilledPlan {
  planName: string;
  status: string;
  currentPeriodEnd: string | Date;
  cancelAt: string | Date | null;
}

/** A person found by `admin.searchUsersForGrant`. */
export interface GrantCandidate {
  id: string;
  name: string | null;
  email: string | null;
  joinedAt: string | Date;
  /** Their plan apart from the grant: their own plan's name, or "Free". */
  plan: string;
  /** Already has the free top tier. */
  granted: boolean;
  stillBilled: BilledPlan | null;
}

/** One person who has the free top tier now. */
export interface PlanGrant {
  userId: string;
  name: string | null;
  email: string | null;
  /** The account is scheduled for deletion. */
  accountDeleted: boolean;
  planName: string;
  grantedAt: string | Date;
  grantedBy: AdminUserRef | null;
  note: string | null;
  stillBilled: BilledPlan | null;
}

export interface GrantResult {
  userId: string;
  /** False when they already had it. */
  changed: boolean;
  planName: string;
  stillBilled: BilledPlan | null;
  /** Set when the user still pays for a plan of their own (it is left running). */
  warning: string | null;
}

export interface RevokeResult {
  userId: string;
  changed: boolean;
  /** What they are on without the grant ("Free" with none). */
  planNow: string;
}

export interface SystemStats {
  totalUsers: number;
  totalWorkspaces: number;
  /** Paying subscribers now: status active, period not ended, not a complimentary grant. */
  totalSubscriptions: number;
  /** Marked active but the period has ended: nobody pays for these (absent on older servers). */
  staleSubscriptions?: number;
  /** Complimentary grants with a live period (absent on older servers). */
  compSubscriptions?: number;
  revenue: number;
  subscriptionRevenue: number;
  topupRevenue: number;
}

export interface RetentionWindow {
  eligible: number;
  retained: number;
}

export interface RetentionChannelRow {
  channel: string;
  signups: number;
  activated: number;
  d1: RetentionWindow;
  d3: RetentionWindow;
  d7: RetentionWindow;
}

export interface RetentionStats {
  signups: number;
  verified: number;
  activated: number;
  channels: RetentionChannelRow[];
}

export interface CampaignRow {
  source: string;
  medium: string;
  campaign: string;
  signups: number;
  activated: number;
  d1: RetentionWindow;
  d7: RetentionWindow;
  subscribed: number;
}

export interface CampaignStats {
  since: string | null;
  campaigns: CampaignRow[];
}

export interface ClientSegmentRow {
  label: string;
  users: number;
  calls: number;
  /** Share of calls that failed, 0-100. */
  errorRate: number;
}

export interface ClientStats {
  since: string;
  totalUsers: number;
  totalCalls: number;
  devices: ClientSegmentRow[];
  operatingSystems: ClientSegmentRow[];
  browsers: ClientSegmentRow[];
}

export interface CostOperationRow {
  /** Ledger description of the billable action, e.g. "studySession.create". */
  label: string;
  count: number;
  tokens: number;
  estCostUsd: number;
}

export interface CostUserRow {
  userId: string;
  email: string | null;
  plan: string;
  monthlyRevenueUsd: number;
  tokensSpent: number;
  operations: number;
  estCostUsd: number;
  marginUsd: number;
}

export interface CostAnalytics {
  since: string;
  /** Cost figures are per-operation estimates, not measured provider usage. */
  estimated: boolean;
  revenue: {
    /** Monthly value of paying recurring subscriptions (active, period not ended, not a grant). */
    mrrUsd: number;
    activePaidSubs: number;
    /** The fields below are absent on servers older than the stale-subscription fix. */
    trialingSubs?: number;
    /** Complimentary grants with a live period: access, no revenue. */
    compSubs?: number;
    /** Marked active but the period has ended: nobody pays for these. */
    staleSubs?: number;
    collectedUsd: number;
    topupCollectedUsd: number;
    plans: Array<{
      name: string;
      priceUsd: number;
      interval?: string | null;
      monthlyTokens: number;
      /** Paying now: status active, period not ended, not a grant. */
      activeSubs: number;
      trialingSubs?: number;
      compSubs?: number;
      staleSubs?: number;
      mrrUsd?: number;
      /** Lifetime: every non-complimentary subscription that got past checkout. */
      totalSubs: number;
    }>;
  };
  tokens: {
    granted: number;
    spent: number;
    spenders: number;
    p50: number;
    p90: number;
    p99: number;
    max: number;
  };
  operations: CostOperationRow[];
  estCostUsd: number;
  grossMarginUsd: number;
  topSpenders: CostUserRow[];
}

export interface UpcomingTrialRow {
  subscriptionId: string;
  userId: string;
  email: string | null;
  plan: string;
  firstPaymentUsd: number;
  monthlyUsd: number;
  interval: string | null;
  trialEndsAt: string;
  daysLeft: number;
  cancelsAtEnd: boolean;
}

/**
 * Revenue projection around the card-required free trial. `null` "expected"
 * figures mean no trial has finished yet, so there is no observed conversion
 * rate to apply.
 */
export interface ProjectedIncome {
  asOf: string;
  mrrUsd: number;
  activePaidSubs: number;
  /** Marked active but the period has ended: not run-rate (absent on older servers). */
  staleSubs?: number;
  trials: {
    open: number;
    cancelling: number;
    grossMonthlyUsd: number;
    grossFirstPaymentsUsd: number;
  };
  conversion: {
    completed: number;
    converted: number;
    rate: number | null;
  };
  expectedTrialMonthlyUsd: number | null;
  projectedMrrUsd: number | null;
  next30d: {
    renewalsUsd: number;
    renewalsCount: number;
    trialFirstPaymentsGrossUsd: number;
    trialsEnding: number;
    trialFirstPaymentsExpectedUsd: number | null;
    totalExpectedUsd: number | null;
  };
  upcomingTrials: UpcomingTrialRow[];
}

export interface AdminUser {
  id: string;
  name: string | null;
  email: string | null;
  emailVerified: Date | null;
  createdAt: Date;
  profilePicture: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  gclid: string | null;
  signupReferrer: string | null;
  /** Last logged request; null if the user has none on record. */
  lastActiveAt?: Date | null;
  role: { id: string; name: string } | null;
  subscriptions: Array<{
    id: string;
    status: string;
    plan: { id: string; name: string } | null;
  }>;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface AdminInvoice {
  id: string;
  status: string;
  type: "SUBSCRIPTION" | "TOPUP" | null;
  amountPaid: number;
  currency: string | null;
  stripeInvoiceId: string | null;
  createdAt: Date;
  user: (AdminUserRef & { profilePicture: string | null }) | null;
  subscription: { plan: { name: string } | null } | null;
}

export interface AdminPlan {
  id: string;
  name: string;
  description: string | null;
  type: string;
  price: number;
  interval: string | null;
  active: boolean;
  monthlyTokens: number;
  stripePriceId: string | null;
  limit: { maxStorageBytes: number | bigint } | null;
}

export interface AdminWorkspaceRow {
  id: string;
  title: string;
  description: string | null;
  icon: string;
  createdAt: Date;
  updatedAt: Date;
  fileBeingAnalyzed: boolean;
  needsAnalysis: boolean;
  owner: AdminUserRef;
  _count: {
    artifacts: number;
    uploads: number;
    studySessions: number;
    members: number;
  };
}

export interface AdminArtifactRow {
  id: string;
  title: string;
  description: string | null;
  type: ArtifactType;
  kind: ArtifactKind | null;
  topic: string | null;
  isArchived: boolean;
  generating: boolean;
  usedCount: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: AdminUserRef | null;
  _count: {
    flashcards: number;
    questions: number;
    podcastSegments: number;
    versions: number;
  };
}

export interface AdminSessionRow {
  id: string;
  title: string;
  description: string | null;
  status: string;
  depth: string;
  progress: number;
  generating: boolean;
  createdAt: Date;
  user: AdminUserRef;
  _count: { activities: number };
}

export interface AdminWorkspaceContent {
  id: string;
  title: string;
  description: string | null;
  icon: string;
  createdAt: Date;
  updatedAt: Date;
  owner: AdminUserRef;
  members: Array<{ role: string; user: AdminUserRef }>;
  uploads: Array<{
    id: string;
    name: string;
    mimeType: string;
    size: number;
    analysisStatus: FileAnalysisStatus;
    analysisError: string | null;
    createdAt: Date;
  }>;
  artifacts: AdminArtifactRow[];
  studySessions: AdminSessionRow[];
}

export interface AdminArtifactContent extends Omit<AdminArtifactRow, "_count"> {
  workspace: { id: string; title: string };
  content: unknown;
  latestVersion: {
    id: string;
    version: number;
    content: string;
    data: unknown;
    createdAt: Date;
  } | null;
  flashcards: Array<{ id: string; front: string; back: string; order: number }>;
  questions: Array<{
    id: string;
    prompt: string;
    answer: string | null;
    type: string;
    difficulty: string;
    order: number;
  }>;
  podcastSegments: Array<{
    id: string;
    title: string;
    content: string;
    duration: number;
    order: number;
    keyPoints: string[];
  }>;
}

export interface AdminSessionContent {
  id: string;
  title: string;
  description: string | null;
  status: string;
  depth: string;
  progress: number;
  createdAt: Date;
  workspace: { id: string; title: string };
  user: AdminUserRef;
  activities: Array<{
    id: string;
    type: string;
    title: string;
    description: string | null;
    status: string;
    order: number;
    estimatedMinutes: number;
    content: unknown;
  }>;
}

/** One attempt at writing a session (kept 30 days). */
export interface AdminGenerationTrace {
  id: string;
  failed: boolean;
  error: string | null;
  durationMs: number;
  /** Steps past the size limit. */
  leftOut: number;
  steps: TraceStep[];
  createdAt: Date;
}

export interface AdminActivityLogRow {
  id: string;
  createdAt: Date;
  action: string;
  description: string;
  category: ActivityLogCategory;
  trpcPath: string | null;
  status: ActivityLogStatus;
  durationMs: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  ipAddress: string | null;
  actor: AdminUserRef | null;
  workspace: { id: string; title: string } | null;
  metadata: unknown;
}

export interface ActivityLogFilters {
  search?: string;
  category?: ActivityLogCategory;
  status?: ActivityLogStatus;
  from?: Date;
  to?: Date;
  workspaceId?: string;
  actorUserId?: string;
  /** Narrow to one rejection reason, e.g. "FORBIDDEN". */
  errorCode?: string;
  /** Admin accounts' own traffic is filtered out unless this is set. */
  includeAdminActors?: boolean;
}

export interface QualityFlag {
  kind: string;
  detail: string;
}

export interface QualityAssessment {
  id: string;
  workspaceId: string;
  model: string;
  materialFitScore: number;
  materialFitNotes: string;
  generationQualityScore: number;
  generationQualityNotes: string;
  flags: QualityFlag[];
  inputStats: {
    uploadCount: number;
    analyzedUploadCount: number;
    artifactCount: number;
    studySessionCount: number;
    materialChars: number;
    artifactChars: number;
  } | null;
  createdAt: Date;
  workspace?: { title: string; ownerId: string; updatedAt: Date };
}

export interface QualitySummary {
  sinceDays: number;
  workspaceCount: number;
  avgMaterialFit: number | null;
  avgGenerationQuality: number | null;
  lowQualityCount: number;
  flagCounts: Record<string, number>;
}

export interface RenderReport {
  id: string;
  surface: string;
  kind: string;
  detail: string;
  snippet: string;
  workspaceId: string | null;
  userId: string | null;
  path: string | null;
  count: number;
  resolved: boolean;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

export interface RenderReportList {
  reports: RenderReport[];
  openByKind: Record<string, number>;
}

export interface ContentQaFinding {
  severity: "high" | "medium" | "low";
  kind: string;
  detail: string;
  workspaceId: string;
  sessionId?: string;
  itemId?: string;
  itemType?: string;
  source: "check" | "llm";
}

export interface ContentQaRun {
  id: string;
  windowStart: Date;
  windowEnd: Date;
  model: string;
  sessionsChecked: number;
  activitiesChecked: number;
  artifactsChecked: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  judgedItems: number;
  judgeFlagged: number;
  avgSense: number | null;
  avgGrounded: number | null;
  findings: ContentQaFinding[];
  alerted: boolean;
  createdAt: Date;
}

export interface FrustrationFlag {
  id: string;
  workspaceId: string;
  userId: string;
  messageId: string;
  severity: number;
  category: string;
  summary: string;
  excerpt: string;
  resolved: boolean;
  messageAt: Date;
  createdAt: Date;
  workspace: { title: string };
  user: { email: string | null; name: string | null };
}

export interface FrustrationFlagList {
  flags: FrustrationFlag[];
  openByCategory: Record<string, number>;
}

export interface FrustrationScanResult {
  scanned: number;
  candidates: number;
  flagged: number;
}

export interface BatchAssessResult {
  assessed: number;
  results: Array<{
    workspaceId: string;
    title: string;
    materialFitScore?: number;
    generationQualityScore?: number;
    error?: string;
  }>;
}

export interface RatingMonth {
  period: string;
  total: number;
  average: number;
  /** Counts for 1..5 stars (index 0 = 1 star). */
  counts: number[];
}

export interface RatingComment {
  id: string;
  period: string;
  stars: number;
  comment: string | null;
  updatedAt: Date;
  user: { email: string | null; name: string | null };
}

export interface RatingStats {
  months: RatingMonth[];
  comments: RatingComment[];
}

export interface FeedbackResponse {
  id: string;
  kind: "GENERAL" | "CANCEL" | "why_inactive";
  reason: string | null;
  answers: Record<string, string>;
  contactOk: boolean;
  createdAt: string | Date;
  user: { id: string; email: string | null; name: string | null };
}

export interface FeedbackList {
  responses: FeedbackResponse[];
  counts: { kind: string; reason: string | null; count: number }[];
}

// ── User timeline (admin.getUserTimeline) ──────────────────────────────

export type JourneyKind =
  | "account"
  | "subject"
  | "upload"
  | "session"
  | "practice"
  | "flashcards"
  | "copilot"
  | "planner"
  | "generate"
  | "billing"
  | "feedback"
  | "frustration"
  | "error";

export interface JourneyEvent {
  at: Date;
  until: Date;
  kind: JourneyKind;
  text: string;
  count: number;
  /** Named things the line is about (file names, a session title…). */
  items: string[];
  milestone: boolean;
  workspace: { id: string; title: string } | null;
  sessionId: string | null;
  error: { action: string; code: string | null; message: string | null } | null;
}

/** A page (route pattern such as `/workspace/[id]/study`) with its views added up. */
export interface JourneyPage {
  path: string;
  workspace: { id: string; title: string } | null;
  views: number;
  /** Time until the next page was opened; a visit's last page runs to its last request. */
  seconds: number;
  firstAt: Date;
}

export interface JourneyVisit {
  startedAt: Date;
  endedAt: Date;
  /** Last request minus first request: a floor on time spent, not a measurement. */
  durationSeconds: number;
  requests: number;
  device: string | null;
  /** Happened with the user away from the site (a payment webhook…). */
  offline: boolean;
  events: JourneyEvent[];
  /** Pages opened during the visit, in order of first view. Empty before page views were recorded. */
  pages: JourneyPage[];
}

export interface UserTimeline {
  user: {
    id: string;
    name: string | null;
    email: string | null;
    emailVerified: Date | null;
    provider: string;
    createdAt: Date;
    deletedAt: Date | null;
    isAdmin: boolean;
    source: string | null;
    campaign: string | null;
    plan: {
      name: string;
      status: string;
      cancelAt: Date | null;
      currentPeriodEnd: Date;
    } | null;
    lastActiveAt: Date | null;
  };
  totals: {
    subjects: number;
    uploads: number;
    sessionsStarted: number;
    sessionsFinished: number;
    activitiesCompleted: number;
    flashcardReviews: number;
    copilotMessages: number;
    plannerMessages: number;
    totalSpentCents: number;
  };
  milestones: Array<{
    key: string;
    label: string;
    at: Date | null;
    approximate?: boolean;
  }>;
  window: { from: Date; to: Date; days: number; truncated: boolean };
  summary: {
    visits: number;
    pageViews: number;
    activeDays: number;
    timeOnSiteSeconds: number;
    requests: number;
    errors: number;
  };
  /** Pages opened in the window, most time first. */
  pages: JourneyPage[];
  /** Oldest first. */
  visits: JourneyVisit[];
}

// ── Trends (admin.getTrends) ───────────────────────────────────────────

export const TREND_RANGES = ["3d", "1w", "1m", "3m", "6m", "1y"] as const;
export type TrendRange = (typeof TREND_RANGES)[number];

export interface TrendMetric {
  key: string;
  label: string;
  description: string;
  /** `money` values are in cents. */
  unit: "count" | "percent" | "money";
  /** Which direction is an improvement. */
  better: "up" | "down";
  current: number | null;
  /** Null when the data does not reach back over the whole previous period. */
  previous: number | null;
  /** Percent change for counts and money; percentage points for percent metrics. */
  change: { value: number; kind: "percent" | "points" } | null;
  /** One value per bucket of the current period; null where there is no data. */
  series: Array<number | null>;
  previousSeries: Array<number | null> | null;
}

export interface Trends {
  range: TrendRange;
  days: number;
  bucketHours: number;
  previousFrom: Date;
  from: Date;
  to: Date;
  /** Start of each bucket in the current period. */
  bucketStarts: Date[];
  metrics: TrendMetric[];
}

// ── Scribe benchmark (admin.benchmark / admin.runBenchmark) ─────────────
// Mirrors goscribe/server src/lib/benchmark.ts and GenerationEvalReportService.benchmark.

export interface BenchmarkModelLine {
  /** Null = the production models. */
  model: string | null;
  label: string;
  attempted: number;
  assessed: number;
  failed: number;
  /** Of `failed`: generations that ran out of time. Absent on an older server. */
  tooSlow?: number;
  /** Ranking score: overall over every attempted material, a failure counting as 0. Absent on an older server. */
  score?: number | null;
  /** Overall over the materials that finished only. */
  overall: number | null;
  materialFit: number | null;
  quality: number | null;
  mediumFit: number | null;
  laptopFit: number | null;
  phoneFit: number | null;
  passRate: number | null;
  avgSeconds: number | null;
  avgCostUsd: number | null;
  totalCostUsd: number | null;
  avgTokens: number | null;
}

export interface BenchmarkCell {
  status: string;
  overall: number | null;
  summary: string | null;
  error: string | null;
  seconds: number | null;
  costUsd: number | null;
}

export interface BenchmarkOverview {
  running: boolean;
  pool: Array<{ key: string; title: string; kind: string; subject: string }>;
  runs: Array<{ runId: string; finishedAt: string | null; rows: number; models: Array<string | null> }>;
  runId: string | null;
  report: {
    models: BenchmarkModelLine[];
    materials: Array<{ key: string; title: string; kind: string; cells: Record<string, BenchmarkCell> }>;
    skippedMaterials: number;
  } | null;
}

// ── Generation assessment (admin.generationEvalSummary) ────────────────

export interface GenerationEvalRun {
  runId: string;
  startedAt: Date;
  finishedAt: Date;
  materials: number;
  assessed: number;
  failed: number;
  averages: {
    overall: number | null;
    materialFit: number | null;
    quality: number | null;
    laptopFit: number | null;
    phoneFit: number | null;
  };
  activities: number;
  mediumFlagged: number;
  mediumFlaggedPct: number;
  mediumIssues: Array<{ kind: string; activities: number }>;
  weakest: Array<{
    materialKey: string;
    title: string;
    kind: string;
    overallScore: number;
    summary: string;
  }>;
}

export interface GenerationEvalSummary {
  running: boolean;
  poolSize: number;
  latest: GenerationEvalRun | null;
  previous: GenerationEvalRun | null;
}

// ── Weekly cohorts (admin.getWeeklyCohorts) ────────────────────────────

export interface CohortCell {
  users: number;
  /** Percent of the week's signups. */
  pct: number;
  /** Some of the cohort has not yet had the whole period, so the figure can still rise. */
  partial: boolean;
}

export interface WeeklyCohort {
  /** Monday 00:00 UTC. */
  weekStart: Date;
  weekEnd: Date;
  inProgress: boolean;
  signups: number;
  /** By column key; null when nobody in the cohort has reached that period yet. */
  cells: Record<string, CohortCell | null>;
  sessionsPerUser: number;
  activitiesPerUser: number;
  medianMinutesToFirstSession: number | null;
  /** Pages opened in the first hour after signing up; null before page tracking existed. */
  firstVisit: {
    partialTracking: boolean;
    trackedUsers: number;
    paths: Array<{ pages: string[]; users: number; pct: number }>;
    lastPages: Array<{ page: string; users: number; pct: number }>;
  } | null;
}

export interface WeeklyCohorts {
  weeks: number;
  from: Date;
  to: Date;
  pageViewsFrom: Date | null;
  columns: Array<{ key: string; label: string; group: "first7Days" | "used" | "cameBack" }>;
  cohorts: WeeklyCohort[];
}

// ── Product analytics (admin.getProductAnalytics) ──────────────────────

export interface ActiveUsersPoint {
  /** UTC day, `YYYY-MM-DD`. */
  date: string;
  dau: number;
  wau: number;
  mau: number;
  signups: number;
}

export interface FunnelStep {
  key: string;
  label: string;
  users: number;
  pctOfSignups: number;
  pctOfPrevious: number | null;
  /** Users for whom this is the furthest step reached. */
  stoppedHere: number;
}

export interface ProductAnalytics {
  from: Date;
  to: Date;
  days: number;
  pages: {
    totalViews: number;
    top: Array<{
      path: string;
      views: number;
      users: number;
      /** Average time before the next page was opened; null when never followed by one. */
      avgSeconds: number | null;
    }>;
  };
  activeUsers: {
    series: ActiveUsersPoint[];
    today: number;
    last7Days: number;
    last30Days: number;
    inWindow: number;
  };
  funnel: {
    signups: number;
    steps: FunnelStep[];
    verifiedEmail: { users: number; pct: number };
    returnedLaterDay: { users: number; pct: number };
    paid: { users: number; pct: number };
    medianMinutesToFirstSession: number | null;
  };
  features: Array<{
    key: string;
    label: string;
    unit: string;
    users: number;
    pctOfActive: number;
    events: number;
  }>;
  failingActions: Array<{
    path: string;
    label: string;
    calls: number;
    failures: number;
    failureRate: number;
    users: number;
  }>;
  recentlyActive: Array<{
    userId: string;
    name: string | null;
    email: string | null;
    lastActiveAt: Date;
    activeDays: number;
    requests: number;
  }>;
}

export const adminApi = {
  getSystemStats: () => rpc<SystemStats>("admin.getSystemStats", "query", undefined),

  getRetentionStats: (since?: Date) =>
    rpc<RetentionStats>("admin.getRetentionStats", "query", since ? { since } : undefined),

  getCampaignStats: (since?: Date) =>
    rpc<CampaignStats>("admin.getCampaignStats", "query", since ? { since } : undefined),

  getClientStats: (since?: Date) =>
    rpc<ClientStats>("admin.getClientStats", "query", since ? { since } : undefined),

  getTrends: (range: TrendRange) =>
    rpc<Trends>("admin.getTrends", "query", { range }),

  getWeeklyCohorts: (weeks: number) =>
    rpc<WeeklyCohorts>("admin.getWeeklyCohorts", "query", { weeks }),

  getProductAnalytics: (days: number) =>
    rpc<ProductAnalytics>("admin.getProductAnalytics", "query", { days }),

  getUserTimeline: (input: { userId: string; days: number; before?: Date }) =>
    rpc<UserTimeline>("admin.getUserTimeline", "query", input),

  getCostAnalytics: (since?: Date) =>
    rpc<CostAnalytics>("admin.getCostAnalytics", "query", since ? { since } : undefined),
  getProjectedIncome: () =>
    rpc<ProjectedIncome>("admin.getProjectedIncome", "query", undefined),

  listUsers: (input: {
    page: number;
    pageSize: number;
    search?: string;
    emailVerified?: "all" | "yes" | "no";
  }) =>
    rpc<PageMeta & { users: AdminUser[] }>(
      "admin.listUsers",
      "query",
      input,
    ),

  updateUserRole: (userId: string, roleName: string) =>
    rpc<{ id: string }>("admin.updateUserRole", "mutation", { userId, roleName }),

  listInvoices: (input: { page: number; pageSize: number; search?: string }) =>
    rpc<PageMeta & { items: AdminInvoice[] }>(
      "admin.listInvoices",
      "query",
      input,
    ),

  listRecentInvoices: (limit: number) =>
    rpc<AdminInvoice[]>("admin.listRecentInvoices", "query", { limit }),

  listPlans: () => rpc<AdminPlan[]>("admin.listPlans", "query", undefined),

  listWorkspaces: (input: {
    limit: number;
    cursor?: string | null;
    search?: string;
    /** Admin accounts' own workspaces are hidden unless this is set. */
    includeAdminOwned?: boolean;
  }) =>
    rpc<{
      workspaces: AdminWorkspaceRow[];
      nextCursor?: string | null;
      totalCount: number;
    }>("admin.listWorkspaces", "query", input),

  getWorkspaceContent: (workspaceId: string, includeAdminGenerated = false) =>
    rpc<AdminWorkspaceContent>("admin.getWorkspaceContent", "query", {
      workspaceId,
      includeAdminGenerated,
    }),

  getArtifactContent: (artifactId: string) =>
    rpc<AdminArtifactContent>("admin.getArtifactContent", "query", { artifactId }),

  getStudySessionContent: (sessionId: string) =>
    rpc<AdminSessionContent>("admin.getStudySessionContent", "query", { sessionId }),

  getGenerationTraces: (sessionId: string) =>
    rpc<AdminGenerationTrace[]>("admin.getGenerationTraces", "query", { sessionId }),

  setArtifactArchived: (artifactId: string, isArchived: boolean) =>
    rpc<{ id: string; isArchived: boolean }>(
      "admin.setArtifactArchived",
      "mutation",
      { artifactId, isArchived },
    ),

  activityList: (input: ActivityLogFilters & { page: number; limit: number }) =>
    rpc<PageMeta & { items: AdminActivityLogRow[] }>(
      "admin.activityList",
      "query",
      input,
    ),

  activityErrorBreakdown: (input: ActivityLogFilters) =>
    rpc<Array<{ errorCode: string; count: number }>>(
      "admin.activityErrorBreakdown",
      "query",
      input,
    ),

  activityExportCsv: (input: ActivityLogFilters & { maxRows?: number }) =>
    rpc<{ csv: string; count: number }>("admin.activityExportCsv", "query", input),

  assessWorkspaceQuality: (workspaceId: string) =>
    rpc<QualityAssessment>("admin.assessWorkspaceQuality", "mutation", {
      workspaceId,
    }),

  assessRecentWorkspaces: (input: { limit?: number; staleDays?: number }) =>
    rpc<BatchAssessResult>("admin.assessRecentWorkspaces", "mutation", input),

  generationEvalSummary: () =>
    rpc<GenerationEvalSummary>("admin.generationEvalSummary", "query", undefined),

  runGenerationEval: () =>
    rpc<{ started: boolean }>("admin.runGenerationEval", "mutation", undefined),

  benchmark: (runId?: string) =>
    rpc<BenchmarkOverview>("admin.benchmark", "query", runId ? { runId } : undefined),

  /** Models: OpenRouter ids, or "production" for the current models. */
  runBenchmark: (input: { models: string[]; materialKeys?: string[] }) =>
    rpc<{ started: boolean }>("admin.runBenchmark", "mutation", input),

  qualitySummary: (sinceDays: number) =>
    rpc<QualitySummary>("admin.qualitySummary", "query", { sinceDays }),

  listQualityAssessments: (input: { workspaceId?: string; limit?: number }) =>
    rpc<QualityAssessment[]>("admin.listQualityAssessments", "query", input),

  scanFrustration: (input: { sinceDays?: number; limit?: number }) =>
    rpc<FrustrationScanResult>("admin.scanFrustration", "mutation", input),

  listFrustrationFlags: (input: {
    resolved?: boolean;
    workspaceId?: string;
    limit?: number;
  }) => rpc<FrustrationFlagList>("admin.listFrustrationFlags", "query", input),

  setFrustrationFlagResolved: (input: { id: string; resolved: boolean }) =>
    rpc<FrustrationFlag>("admin.setFrustrationFlagResolved", "mutation", input),

  getRatingStats: () => rpc<RatingStats>("admin.getRatingStats", "query", undefined),

  listFeedback: (input: { kind?: "GENERAL" | "CANCEL" | "why_inactive"; limit?: number }) =>
    rpc<FeedbackList>("admin.listFeedback", "query", input),

  listRenderReports: (input: { resolved?: boolean; limit?: number }) =>
    rpc<RenderReportList>("admin.listRenderReports", "query", input),

  resolveRenderReport: (input: { id: string; resolved: boolean }) =>
    rpc<{ id: string; resolved: boolean }>("admin.resolveRenderReport", "mutation", input),

  listContentQaRuns: (input: { limit?: number }) =>
    rpc<ContentQaRun[]>("admin.listContentQaRuns", "query", input),

  runContentQa: (input: { windowHours?: number }) =>
    rpc<ContentQaRun>("admin.runContentQa", "mutation", input),

  /* Free top tier ("free unlimited"): goscribe/server routers/admin-grants.ts. */

  /** People by email or name, System Admins included, with what they are on now. */
  searchUsersForGrant: (search: string) =>
    rpc<{ users: GrantCandidate[] }>("admin.searchUsersForGrant", "query", { search }),

  /** Everyone who has the free top tier now. */
  listPlanGrants: () => rpc<{ grants: PlanGrant[] }>("admin.listPlanGrants", "query", undefined),

  /** Only the user's id is sent; the server looks them up and records the signed-in admin. */
  grantTopTier: (input: { userId: string; note?: string }) =>
    rpc<GrantResult>("admin.grantTopTier", "mutation", input),

  revokeTopTier: (input: { userId: string; note?: string }) =>
    rpc<RevokeResult>("admin.revokeTopTier", "mutation", input),
};
