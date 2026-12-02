/**
 * Coursework is open to every student, and where a student is sent for more
 * reviews. Pure, so it is tested (coursework-access.test.ts).
 *
 * PRESENTATION ONLY. Allowances, credits and plan caps come from the server
 * (goscribe/server lib/coursework/limits.ts: `coursework.status` and the
 * plan list's `courseworkReviewsPerMonth`); these read its answers.
 */

/** The parts of `coursework.status` this needs (`creditsLeft` is absent on an older server). */
export interface AccessStatus {
  reason: string | null;
  access?: boolean;
  creditsLeft?: number;
}

/**
 * open: every plan has coursework reviews (Free 1 a month), so whenever the
 * server answers, Coursework is in the navigation like any other place:
 * no crown, no lock. Running out of reviews is said inside the grader.
 */
export type CourseworkAccess = "open";

export function courseworkAccess(): CourseworkAccess {
  return "open";
}

/** Coursework in the navigation: hidden (no grader on the server, or no answer yet) or open. */
export interface CourseworkEntry {
  state: "hidden" | CourseworkAccess;
  /** Gift review credits left. */
  creditsLeft: number;
}

/** Tab storage for the last answer. v3: a "locked" entry remembered from before every plan had reviews is never read back. */
export const COURSEWORK_NAV_KEY = "scribe.coursework.nav.v3";

/** The remembered entry, or null when there is none (or it is from the locked days, or unreadable). */
export function readNavEntry(raw: string | null): CourseworkEntry | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<CourseworkEntry>;
    if (v.state !== "hidden" && v.state !== "open") return null;
    return { state: v.state, creditsLeft: Math.max(0, Number(v.creditsLeft) || 0) };
  } catch {
    return null;
  }
}

/** Gift review credits left (never negative; 0 on an older server). */
export function creditsLeft(status: Pick<AccessStatus, "creditsLeft"> | null | undefined): number {
  return Math.max(0, Math.floor(status?.creditsLeft ?? 0));
}

/** "+2 gift credits", "+1 gift credit", or null with none: shown beside the month's allowance. */
export function creditsLine(n: number): string | null {
  if (!(n > 0)) return null;
  return `+${n} gift ${n === 1 ? "credit" : "credits"}`;
}

/**
 * Where "more reviews" goes: the pricing page with the plan for coursework
 * picked. The page picks Ultra when it is on sale and otherwise the best plan
 * the server lists with coursework reviews (Pro), see `pricingPick`.
 */
export const COURSEWORK_UPGRADE_HREF = "/pricing?plan=ultra&for=coursework";

export interface PricingQuery {
  /** A plan to pick, by name ("ultra") or id. */
  plan: string | null;
  /** What the student came for: "coursework" picks the plan with the most coursework reviews when `plan` is not on sale. */
  for: string | null;
}

export function parsePricingQuery(search: string): PricingQuery {
  const q = new URLSearchParams(search);
  const clean = (v: string | null) => v?.trim().toLowerCase().slice(0, 64) || null;
  return { plan: clean(q.get("plan")), for: clean(q.get("for")) };
}

export interface PickablePlan {
  id: string;
  name: string;
  priceDollars: number;
  isActive: boolean;
  /** Server `courseworkReviewsPerMonth`: null = unlimited, absent = an older server that does not say. */
  courseworkReviewsPerMonth?: number | null;
}

/** Coursework reviews a month as a rank: unlimited first; null when the plan has none or the server does not say. */
function courseworkRank(p: PickablePlan): number | null {
  if (p.courseworkReviewsPerMonth === undefined) return null;
  if (p.courseworkReviewsPerMonth === null) return Number.POSITIVE_INFINITY;
  return p.courseworkReviewsPerMonth > 0 ? p.courseworkReviewsPerMonth : null;
}

/**
 * The plan to select on the pricing page for this query, from the plans the
 * server lists (Ultra is listed only while its price is configured), or null
 * for the page's own default. A plan the student is already on is never
 * picked. `plan` wins when it is on sale; otherwise `for=coursework` picks
 * the plan with the most coursework reviews a month (the cheaper on a tie),
 * and only one with more than the student's own plan,
 * so a link asking for Ultra lands on Pro while Ultra is not for sale.
 */
export function pricingPick(plans: PickablePlan[], query: PricingQuery): string | null {
  const buyable = plans.filter((p) => p.priceDollars > 0 && !p.isActive);
  if (query.plan) {
    const asked = buyable.find((p) => p.id.toLowerCase() === query.plan || p.name.trim().toLowerCase() === query.plan);
    if (asked) return asked.id;
  }
  if (query.for !== "coursework") return null;
  // More reviews than the student has now: never a plan with fewer than their own.
  const own = Math.max(0, ...plans.filter((p) => p.isActive).map((p) => courseworkRank(p) ?? 0));
  const ranked = buyable
    .map((p) => ({ p, rank: courseworkRank(p) }))
    .filter((x): x is { p: PickablePlan; rank: number } => x.rank !== null && x.rank > own)
    .sort((a, b) => b.rank - a.rank || a.p.priceDollars - b.p.priceDollars);
  return ranked[0]?.p.id ?? null;
}
