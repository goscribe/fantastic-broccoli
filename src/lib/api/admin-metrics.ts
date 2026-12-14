import { rpc } from "./study-session";

// ── Admin Metrics page (admin.getMetrics*) ─────────────────────────────
// Shapes mirror the server's AdminGrowthMetricsService / AdminBusinessMetricsService.

export const METRIC_DAYS = [7, 30, 90] as const;
export type MetricDays = (typeof METRIC_DAYS)[number];

export type MetricChange = { value: number; kind: "percent" | "points" } | null;

export interface Compared {
  current: number | null;
  previous: number | null;
  change: MetricChange;
}

interface WindowOut {
  days: MetricDays;
  previousFrom: Date;
  from: Date;
  to: Date;
}

export interface ActivationFunnel extends WindowOut {
  steps: Array<{
    key: string;
    label: string;
    definition: string;
    current: { users: number; base: number; pctOfSignups: number | null; dropFromPrevious: number | null };
    previous: { users: number; base: number; pctOfSignups: number | null };
    change: MetricChange;
  }>;
  firstSubjectSplit: Array<{
    key: string;
    label: string;
    current: { users: number; pctOfSignups: number | null };
    previous: { users: number; pctOfSignups: number | null };
  }>;
  everUsed: Array<{
    key: string;
    label: string;
    definition: string;
    current: { users: number; pctOfSignups: number | null };
    previous: { users: number; pctOfSignups: number | null };
    change: MetricChange;
  }>;
}

export type RetentionKey = "d1" | "d3" | "d7" | "w1" | "w4";
export type RetentionCell = { retained: number; eligible: number; pct: number | null };
export type RetentionLine = { signups: number } & Record<RetentionKey, RetentionCell>;

export interface RetentionCohorts extends WindowOut {
  definitions: Record<RetentionKey, string>;
  weeks: Array<{ week: Date } & RetentionLine>;
  total: { current: RetentionLine; previous: RetentionLine; change: Record<RetentionKey, MetricChange> };
  bySource: Array<{ key: string; label: string; current: RetentionLine; previous: RetentionLine; change: Record<RetentionKey, MetricChange> }>;
}

export type EngagementUnit = "count" | "percent" | "ratio" | "minutes";

export interface Engagement extends WindowOut {
  metrics: Array<{ key: string; label: string; unit: EngagementUnit; definition: string } & Compared>;
  activeUsers: { current: number; previous: number };
  dauSeries: Array<{ day: Date; dau: number }>;
}

export interface UploadsPeriod {
  attempted: number;
  succeeded: number;
  processing: number;
  failed: number;
  successRate: number | null;
  reasons: Record<"size" | "type" | "extraction" | "stuck" | "transfer" | "refused", number>;
  topMessages: Array<{ message: string; reason: string; count: number }>;
  byType: Array<{ label: string; attempted: number; succeeded: number; failed: number; successRate: number | null }>;
  byDevice: Array<{ label: string; attempted: number; succeeded: number; failed: number; successRate: number | null }>;
  medianMinutesToReady: number | null;
  readyMeasured: number;
}

export interface UploadsHealth extends WindowOut {
  stuckAfterMinutes: number;
  current: UploadsPeriod;
  previous: UploadsPeriod;
  change: Record<"attempted" | "successRate" | "failed" | "medianMinutesToReady", MetricChange>;
  trackingSince: { clientFailures: Date | null; timeToReady: Date | null; expected: string };
}

type PlanProvider = { plan: string; provider: string; value: number };

export interface RevenueMetrics extends WindowOut {
  checkout: {
    attempts: Compared;
    opened: Compared;
    failed: Compared;
    users: Compared;
    byPlan: Array<{ plan: string; current: { attempts: number; opened: number; failed: number }; previous: { attempts: number; opened: number; failed: number } }>;
    errors: Array<{ message: string; current: number; previous: number }>;
    blocked: Array<{ detail: string; stage: string; current: number; previous: number }>;
    openedByProvider: PlanProvider[];
    openedByProviderPrevious: PlanProvider[];
    providerTrackingSince: Date | null;
  };
  conversion: {
    subscribedRate: Compared;
    paidRate: Compared;
    current: { starters: number; subscribed: number; paid: number };
    previous: { starters: number; subscribed: number; paid: number };
  };
  newSubscriptions: { total: Compared; byPlanProvider: PlanProvider[] };
  payments: { count: Compared; cashCents: Compared; byPlanProvider: Array<PlanProvider & { payments: number }> };
  /** `comp` and `stale` are absent on servers older than the stale-subscription fix. */
  subscribersNow: {
    paying: number;
    trialing: number;
    /** Complimentary grants with a live period: access, no revenue. */
    comp?: number;
    /** Marked active but the period has ended: nobody pays for these. */
    stale?: number;
    mrr: number;
    byPlan: Array<{ plan: string; paying: number; trialing: number; comp?: number; stale?: number; mrr: number }>;
  };
  cancellations: { total: Compared; afterPaying: Compared; duringTrial: Compared; churnRate: Compared };
  complimentary: Array<{ kind: string; label: string; outstanding: number; grantedCurrent: number; grantedPrevious: number }>;
  courseworkCredits: { grantedAllTime: number; usedAllTime: number; outstanding: number; granted: Compared; used: Compared };
}

export interface LimitLine {
  users: number;
  hits: number;
  checkoutWithin7d: number;
  upgradedWithin7d: number;
  checkoutRate: number | null;
  upgradeRate: number | null;
  stillInWindow: number;
}

export interface PaywallMetrics extends WindowOut {
  limits: Array<{ key: string; label: string; current: LimitLine; previous: LimitLine; change: Record<"users" | "checkoutRate" | "upgradeRate", MetricChange> }>;
  walls: Array<{ reason: string; current: { shown: number; users: number }; previous: { shown: number; users: number } }>;
}

export interface FeatureValue {
  count: number;
  users: number;
  extra: number | null;
}

export interface FeatureAdoption extends WindowOut {
  features: Array<{
    key: string;
    label: string;
    definition: string;
    since: Date | null;
    trackingNew: boolean;
    extraLabel: string | null;
    current: FeatureValue;
    previous: FeatureValue;
    change: MetricChange;
    usersChange: MetricChange;
  }>;
  confidence: { answerRate: Compared; distribution: Array<{ confidence: number; current: number; previous: number }> };
  examSources: Array<{ source: string; current: number; previous: number }>;
}

export interface ContentQuality extends WindowOut {
  postFixFrom: Date;
  definition: string;
  defectRate: Compared & { runs: { current: number; previous: number } };
  lastRuns: Array<{
    id: string;
    createdAt: Date;
    windowStart: Date;
    windowEnd: Date;
    model: string;
    postFix: boolean;
    itemsChecked: number;
    highDefects: number;
    mediumDefects: number;
    mistakeReviewItemsExcluded: number;
    mistakeReviewHighExcluded: number;
    defectRate: number | null;
    rawDefectRate: number | null;
    judgeFlagRate: number | null;
  }>;
}

export interface AiCost extends WindowOut {
  definition: string;
  total: Compared;
  perActiveUser: Compared;
  perSession: Compared;
  costToRevenuePct: Compared;
  revenueUsd: Compared;
  byModel: Array<{ feature: string; model: string; measured: boolean; calls: number; usd: number; previousUsd: number }>;
}

// ── What students study / First test scores (AdminStudyMetricsService) ──

export interface ShareCount {
  current: number;
  previous: number;
  pctCurrent: number | null;
  pctPrevious: number | null;
  change: MetricChange;
}

type CurPrev = { current: number; previous: number };

export interface StudyMix extends WindowOut {
  definitions: Record<"students" | "subjects" | "sessions" | "activities" | "type" | "board" | "detected" | "family", string> & { matched?: string };
  subjectTypes: Array<{ key: string; label: string; definition: string }>;
  total: Record<"students" | "subjects" | "sessions" | "activities", CurPrev & { change: MetricChange }>;
  types: Array<{
    key: string;
    label: string;
    definition: string;
    students: ShareCount;
    sessions: ShareCount;
    activities: ShareCount;
    subjects: ShareCount;
    /** Both typed-topic rows carry the one typed-subject share. */
    subjectsShared: boolean;
  }>;
  catalogStudents: CurPrev;
  boards: Array<{
    key: string;
    label: string;
    students: ShareCount;
    activities: CurPrev;
    levels: Array<{ level: string; students: number; activities: number; previousStudents: number }>;
  }>;
  ownStudents: CurPrev;
  detected: Array<{ key: string; label: string; students: ShareCount; activities: CurPrev }>;
  /** Own subjects by the board of their syllabus match, confirmed vs suggested (absent on an older server). */
  matchedBoards?: Array<{ key: string; label: string; confirmed: ShareCount; suggested: ShareCount; activities: CurPrev }>;
  topCourses: Array<{
    courseId: string;
    title: string;
    board: string;
    boardLabel: string;
    students: number;
    activities: number;
    previousStudents: number;
    previousActivities: number;
    studentsChange: MetricChange;
    levels: Array<{ level: string; students: number }>;
  }>;
  families: Array<{
    key: string;
    label: string;
    students: number;
    activities: number;
    previousStudents: number;
    pctStudents: number | null;
    pctStudentsPrevious: number | null;
    change: MetricChange;
  }>;
}

export interface ScoreSummary {
  n: number;
  median: number | null;
  p25: number | null;
  p75: number | null;
  perfectPct: number | null;
  under40Pct: number | null;
  histogram: number[];
}

export type ScoreLine = Omit<ScoreSummary, "histogram">;

export interface ScoreHeadline {
  current: ScoreSummary;
  previous: ScoreSummary;
  change: Record<"n" | "median" | "perfectPct" | "under40Pct", MetricChange>;
}

export interface ScoreSplit {
  key: string;
  label: string;
  students: number;
  firstSet: ScoreLine;
  session: ScoreLine;
}

export interface FirstScores extends WindowOut {
  definitions: Record<"cohort" | "firstSet" | "session" | "w1" | "confidence", string> & { difficulty?: string };
  starters: CurPrev & { change: MetricChange };
  firstSet: ScoreHeadline;
  session: ScoreHeadline;
  byType: ScoreSplit[];
  byBoard: ScoreSplit[];
  byFormat: ScoreSplit[];
  w1ByBand: Array<{ key: string; label: string; eligible: number; returned: number; pct: number | null }>;
  w1Eligible: { students: number; returned: number; pct: number | null };
  /** First tests with difficulty-tagged questions (new Quick 5s): % right per difficulty. Missing on older servers. */
  byDifficulty?: Array<{ key: "easy" | "medium" | "hard"; answered: number; correct: number; pct: number | null }>;
  confidence: {
    trackingSince: Date | null;
    firstSessionsAsked: number;
    bands: Array<{ key: string; label: string } & ScoreLine>;
    byValue: Array<{ confidence: number; n: number; median: number | null }>;
  };
}

export type MetricUserList =
  | "activation"
  | "streak"
  | "limit"
  | "paying"
  | "uploadFailed"
  | "studyType"
  | "studyCourse"
  | "studyBoard"
  | "studyDetected"
  | "studyMatchedBoard"
  | "studyFamily"
  | "firstScore";

export interface MetricUsers {
  list: MetricUserList;
  key: string;
  missed: boolean;
  users: Array<{ id: string; email: string | null; name: string | null; createdAt: Date }>;
}

/** admin.getMetricsDeletions: the delete dialog's optional answers, by reason (anonymous). */
export interface DeletionReasons {
  days: number;
  total: { current: number; previous: number };
  byReason: Array<{ reason: string; current: number; previous: number }>;
  /** Deletion requests in the range still in their 30-day grace (purged ones are gone). */
  requestsInGrace: number;
  otherTexts: Array<{ text: string; createdAt: Date }>;
}

/** admin.getMetricsWhyInactive: the "Why didn't you use Scribe?" email's one-tap answers. */
export interface WhyInactiveMetrics {
  days: number;
  sent: { current: number; previous: number };
  answered: { current: number; previous: number };
  byAnswer: Array<{ answer: string; current: number; previous: number }>;
  comments: Array<{ answer: string | null; text: string; createdAt: Date }>;
}

/** admin.getFrustration: client frustration signals (rage/dead clicks, JS errors, long waits, quick backs, clipped content). */
export type FrustrationDays = 7 | 14;
export interface FrustrationReadout {
  days: FrustrationDays;
  from: Date;
  to: Date;
  bySignal: Array<{ signal: string; events: number; users: number }>;
  byRoute: Array<{ signal: string; route: string; events: number; users: number }>;
  topSelectors: Array<{ signal: string; route: string; selector: string; events: number; users: number }>;
  topErrors: Array<{ msgHash: string; msg: string; events: number; users: number }>;
  users: number;
}

const q = <T,>(path: string, days: MetricDays) => rpc<T>(`admin.${path}`, "query", { days });

export const adminMetricsApi = {
  activation: (days: MetricDays) => q<ActivationFunnel>("getMetricsActivation", days),
  retention: (days: MetricDays) => q<RetentionCohorts>("getMetricsRetention", days),
  engagement: (days: MetricDays) => q<Engagement>("getMetricsEngagement", days),
  uploads: (days: MetricDays) => q<UploadsHealth>("getMetricsUploads", days),
  revenue: (days: MetricDays) => q<RevenueMetrics>("getMetricsRevenue", days),
  paywall: (days: MetricDays) => q<PaywallMetrics>("getMetricsPaywall", days),
  features: (days: MetricDays) => q<FeatureAdoption>("getMetricsFeatures", days),
  quality: (days: MetricDays) => q<ContentQuality>("getMetricsQuality", days),
  aiCost: (days: MetricDays) => q<AiCost>("getMetricsAiCost", days),
  study: (days: MetricDays) => q<StudyMix>("getMetricsStudy", days),
  firstScores: (days: MetricDays) => q<FirstScores>("getMetricsFirstScores", days),
  deletions: (days: MetricDays) => q<DeletionReasons>("getMetricsDeletions", days),
  whyInactive: (days: MetricDays) => q<WhyInactiveMetrics>("getMetricsWhyInactive", days),
  frustration: (days: FrustrationDays) => rpc<FrustrationReadout>("admin.getFrustration", "query", { days }),
  users: (input: { list: MetricUserList; key: string; days: MetricDays; missed?: boolean }) =>
    rpc<MetricUsers>("admin.getMetricUsers", "query", input),
};
