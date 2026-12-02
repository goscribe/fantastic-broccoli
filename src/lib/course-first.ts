/**
 * Pure rules for a brand-new student's path: signup → "Pick your course"
 * (or "use my notes") → the first question, and nothing else in between.
 * No framework imports, so they are tested (course-first.test.ts).
 */
import type { CatalogBoard, CourseSummary } from "./api/courses";
import { SKIP_QUIET_MS } from "./start-check";

/** The four boards the first screen offers as tabs, in the order a student from nowhere in particular sees them. */
export const FIRST_SCREEN_BOARDS: CatalogBoard[] = ["IB", "AP", "A_LEVEL", "GCSE"];

/** Short tab names (the picker's own labels say "IB Diploma"; a tab has less room). */
export const BOARD_TAB_LABEL: Record<CatalogBoard, string> = {
  IB: "IB",
  AP: "AP",
  A_LEVEL: "A-level",
  GCSE: "GCSE",
};

/** Big tiles shown before "Show all": three rows of two from a tablet up, four on a phone. */
export const TILE_LIMIT = 6;
export const PHONE_TILE_LIMIT = 4;

/**
 * The tabs, in the student's order (their region's boards first, see
 * `boardOrder` in lib/courses), only boards the catalogue has courses for.
 * A-level is shown next to GCSE wherever they are, as a UK student expects.
 */
export function boardTabs(courses: Pick<CourseSummary, "board">[], order: CatalogBoard[]): CatalogBoard[] {
  const seen = new Set<CatalogBoard>();
  const out: CatalogBoard[] = [];
  for (const b of [...order, ...FIRST_SCREEN_BOARDS]) {
    if (seen.has(b) || !FIRST_SCREEN_BOARDS.includes(b)) continue;
    seen.add(b);
    if (courses.some((c) => c.board === b)) out.push(b);
  }
  return out;
}

/**
 * The board shown first: the board of a course the app already knows about
 * (the note page they signed up from, the ad they came from), else the first
 * board of their region (time zone, then browser language).
 */
export function guessBoard(input: {
  courses: Pick<CourseSummary, "id" | "board">[];
  order: CatalogBoard[];
  lead: string[];
}): CatalogBoard | null {
  const tabs = boardTabs(input.courses, input.order);
  for (const id of input.lead) {
    const board = input.courses.find((c) => c.id === id)?.board;
    if (board && tabs.includes(board)) return board;
  }
  return tabs[0] ?? null;
}

/**
 * One board's courses as tiles: courses the app knows about first, then one
 * per subject (AP Calculus AB before BC), then the rest, in catalogue order.
 * `limit` cuts the list ("Show all" lifts it).
 */
export function boardTiles<T extends Pick<CourseSummary, "id" | "board" | "subject">>(courses: T[], board: CatalogBoard, lead: string[] = [], limit = Infinity): T[] {
  const mine = courses.filter((c) => c.board === board);
  const out: T[] = [];
  const add = (c: T | undefined) => {
    if (c && !out.includes(c)) out.push(c);
  };
  for (const id of lead) add(mine.find((c) => c.id === id));
  const subjects = new Set(out.map((c) => c.subject));
  for (const c of mine) {
    if (subjects.has(c.subject)) continue;
    subjects.add(c.subject);
    add(c);
  }
  for (const c of mine) add(c);
  return out.slice(0, limit);
}

/**
 * The very first session's start: nothing is asked. The start step's "how
 * long?", "practice or just study?", "how confident?" and "which paper?"
 * all wait until after the first session (they appear from the second one).
 * A first session is the default Quick 5: 5 questions, light, at the
 * course's default level.
 */
export const FIRST_SESSION_DEFAULTS = { depth: "light", durationMinutes: 15, quickStart: true } as const;

/** How long the first session's subject keeps its confidence question quiet: the first session, not the week a Skip gives. */
export const FIRST_SESSION_QUIET_MS = 3 * 3_600_000;

/**
 * The stamp written into the start check's skip memory so that the
 * confidence question stays quiet for `quietMs` from `now`, then comes back
 * (the memory treats a stamp as quiet for SKIP_QUIET_MS after it).
 */
export function quietStamp(now: number, quietMs: number = FIRST_SESSION_QUIET_MS): number {
  return now - SKIP_QUIET_MS + Math.max(0, Math.min(quietMs, SKIP_QUIET_MS));
}

/**
 * A student who has not finished anything yet (the streak has never
 * started): the app frame shows Home only. The planner, notes, mistakes,
 * search, streak, points and bell arrive with the first finished activity.
 * Unknown (still loading, or failed): the full frame, so a returning student
 * never loses their navigation.
 */
export function isFreshStudent(streak: { current: number; longest: number; todayDone: boolean } | null | undefined): boolean {
  if (!streak) return false;
  return streak.longest <= 0 && streak.current <= 0 && !streak.todayDone;
}
