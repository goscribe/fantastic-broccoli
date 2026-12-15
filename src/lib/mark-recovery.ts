import type { MarkedPoint, PartMarking } from "@/types";

/**
 * "Recover your last mark": after a written answer is marked, the student may
 * edit their own answer to win back the marks it missed, with what was
 * needed (the marker's one-line `missing` pointer, never the model answer)
 * as the goal. Pure rules; the screens are in marking-reveal.tsx.
 *
 * The rules:
 * - only offered when every missed point has a `missing` line (so a server
 *   or marker that does not send them never offers it);
 * - only for a typed answer, and only while the worked or model answer has
 *   not been shown (opening it, or asking "Why?", ends the offer);
 * - two attempts per answer, then the full answer is shown;
 * - a re-mark never takes away a mark already earned;
 * - a recovered mark is kept apart from the first try (`recovery.first`,
 *   `point.recovered`): the first try is what the server records for
 *   mastery and the Mistakes page.
 */

export const MAX_RECOVERY_ATTEMPTS = 2;

const round = (n: number) => Math.round(n * 100) / 100;
const short = (p: MarkedPoint) => p.achievedPoints < p.point;
const hint = (p: MarkedPoint) => (typeof p.missing === "string" ? p.missing.trim() : "");

/** Marks still to win. */
export function missedMarks(marking: PartMarking): number {
  return round(Math.max(0, marking.totalPoints - marking.achievedPoints));
}

/** What each missed point still needs, as the marker put it (empty when it did not say). */
export function recoveryGoals(marking: PartMarking): string[] {
  return marking.points.filter(short).map(hint).filter(Boolean);
}

export interface RecoveryContext {
  /** A typed answer (not a drawing, a choice, a table or code). */
  typed: boolean;
  /** The worked or model answer has been on screen. */
  answerSeen: boolean;
}

/** Whether the marks this marking missed can be tried for again. */
export function canRecover(marking: PartMarking, ctx: RecoveryContext): boolean {
  if (!ctx.typed || ctx.answerSeen) return false;
  if (marking.cells || marking.code || marking.points.length === 0) return false;
  if ((marking.recovery?.attempts ?? 0) >= MAX_RECOVERY_ATTEMPTS) return false;
  const missed = marking.points.filter(short);
  return missed.length > 0 && missed.every((p) => hint(p) !== "");
}

/** A first marking, with the recovery offer on it when it qualifies (otherwise untouched). */
export function withRecovery(marking: PartMarking, ctx: RecoveryContext): PartMarking {
  if (!canRecover(marking, ctx)) return marking;
  return { ...marking, recovery: { attempts: 0, first: marking.achievedPoints, open: true } };
}

/** Whether "Recover your last mark" is on offer for this marking. */
export function recoveryOpen(marking: PartMarking | null | undefined): boolean {
  return marking?.recovery?.open === true;
}

/** The full answer was shown (model answer opened, "Show the answer", "Why?"): the offer is over. */
export function closeRecovery(marking: PartMarking): PartMarking {
  if (!marking.recovery?.open) return marking;
  return { ...marking, recovery: { ...marking.recovery, open: false } };
}

/** How many tries are left. */
export function attemptsLeft(marking: PartMarking): number {
  return Math.max(0, MAX_RECOVERY_ATTEMPTS - (marking.recovery?.attempts ?? 0));
}

/** The score of the first try (what is on record), and the marks won back since. */
export function firstTryScore(marking: PartMarking): number {
  return marking.recovery ? Math.min(marking.recovery.first, marking.achievedPoints) : marking.achievedPoints;
}
export function recoveredMarks(marking: PartMarking): number {
  return round(marking.achievedPoints - firstTryScore(marking));
}

/**
 * The marking after a recovery attempt: per point the better of the two (a
 * re-mark never takes a mark away), the marks won back flagged `recovered`,
 * one attempt used. The offer stays open only while tries and hinted missed
 * points remain.
 */
export function mergeRecovery(before: PartMarking, after: PartMarking): PartMarking {
  const attempts = (before.recovery?.attempts ?? 0) + 1;
  const first = before.recovery?.first ?? before.achievedPoints;
  // A re-mark against a different scheme cannot be merged point by point: the earlier marking stands.
  const comparable = after.points.length === before.points.length;
  const points = before.points.map((b, i): MarkedPoint => {
    const a = comparable ? after.points[i] : undefined;
    if (!a || a.achievedPoints < b.achievedPoints) return b;
    const achievedPoints = Math.min(b.point, a.achievedPoints);
    const gained = round(achievedPoints - b.achievedPoints);
    const recovered = round((b.recovered ?? 0) + gained);
    // The new marking read the edited answer, so its quote and comment are the ones to show.
    return { ...b, ...a, point: b.point, requirements: b.requirements, achievedPoints, ...(recovered > 0 ? { recovered } : {}) };
  });
  const achievedPoints = round(points.reduce((n, p) => n + p.achievedPoints, 0));
  const merged: PartMarking = {
    ...before,
    ...(comparable && after.summary ? { summary: after.summary } : {}),
    ...(comparable && after.corrections ? { corrections: after.corrections } : {}),
    points,
    achievedPoints,
    correct: achievedPoints >= before.totalPoints,
  };
  const missed = points.filter(short);
  const open = attempts < MAX_RECOVERY_ATTEMPTS && missed.length > 0 && missed.every((p) => hint(p) !== "");
  return { ...merged, recovery: { attempts, first, open } };
}
