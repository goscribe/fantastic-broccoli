/**
 * "Plan my weeks for me" (StudyPlan.autoPlan) on the app side.
 *
 * Off, the server's default: the week holds only the study times the student
 * added or moved, and the planner's notes offer prep sessions instead of
 * adding them. On: Scribe puts study times in the student's free slots. A
 * server from before the switch sends no `autoPlan` and still places them,
 * so a missing value reads as the old behaviour.
 *
 * Pure (no framework imports) so it is unit-tested.
 */
import { weekDates } from "./home-week";

/** Scribe places study times by itself (the switch is on, or the server predates it). */
export function scribePlans(week: { autoPlan?: boolean } | null | undefined): boolean {
  return week?.autoPlan !== false;
}

/** The server knows the switch, so it can be shown and saved. */
export function hasPlanSwitch(plan: { autoPlan?: boolean } | null | undefined): boolean {
  return typeof plan?.autoPlan === "boolean";
}

/**
 * What an empty week says. `legacy`: an older server ("Plan your week", as before).
 * `own`: the switch is off, so the week is the student's to fill. `auto`: it is on, with nothing to plan yet.
 */
export type EmptyWeekKind = "legacy" | "own" | "auto";

export function emptyWeekKind(week: { autoPlan?: boolean }): EmptyWeekKind {
  if (week.autoPlan === false) return "own";
  if (week.autoPlan === true) return "auto";
  return "legacy";
}

/** One test's prep sessions offered on a planner note. */
export interface PrepOffer {
  /** Its position on the note (`planner.addPrep`'s `index`). */
  index: number;
  event: string;
  /** YYYY-MM-DD of the test. */
  date: string;
  sessions: number;
  /** The student already added them. */
  added: boolean;
}

/** The prep sessions a planner note offers (`meta.offer`), whatever shape the meta has. */
export function prepOffers(meta: unknown): PrepOffer[] {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return [];
  const offer = (meta as { offer?: unknown }).offer;
  if (!Array.isArray(offer)) return [];
  return offer.flatMap((o, index): PrepOffer[] => {
    if (!o || typeof o !== "object") return [];
    const { event, date, blocks, addedAt } = o as { event?: unknown; date?: unknown; blocks?: unknown; addedAt?: unknown };
    const sessions = Array.isArray(blocks) ? blocks.length : 0;
    if (typeof event !== "string" || !event || sessions === 0) return [];
    return [{ index, event, date: typeof date === "string" ? date : "", sessions, added: typeof addedAt === "string" }];
  });
}

/** Lengths offered for a new study time, in minutes. */
export const STUDY_LENGTHS = [15, 25, 30, 45, 60, 90] as const;

/**
 * The days a new study time can go on: the rest of the week shown, from today.
 * A week that has gone by offers nothing; a week to come offers all seven days.
 */
export function studyDays(weekDays: string[], today: string): string[] {
  return weekDays.filter((d) => d >= today);
}

/** `n` days from `today` (YYYY-MM-DD) on: where home offers a new study time, so Sunday can still add Monday's. */
export function nextDays(today: string, n = 7): string[] {
  const t = Date.parse(`${today}T12:00:00Z`);
  if (Number.isNaN(t)) return [];
  return Array.from({ length: n }, (_, i) => new Date(t + i * 86_400_000).toISOString().slice(0, 10));
}

/** "15:00" for the form, from a study window's start ("HH:MM"), else 17:00. */
export function defaultStart(windowStart: string | null | undefined): string {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(windowStart ?? "") ? (windowStart as string) : "17:00";
}

/**
 * The block `planner.addBlock` takes for a day, a start ("HH:MM") and a length, or null when it does not
 * fit in that day. `weekStart` is the Monday of the day's week, where the server files it.
 */
export function newStudyBlock(input: { date: string; start: string; minutes: number }): { weekStart: string; date: string; start: number; end: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(input.start);
  if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  const end = start + Math.round(input.minutes);
  if (!(input.minutes >= 5) || end > 1440) return null;
  return { weekStart: weekDates(input.date)[0], date: input.date, start, end };
}
