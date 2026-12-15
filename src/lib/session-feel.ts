/**
 * How answering feels in a session (the momentum row, session-feel.tsx): a
 * run of right answers, "Back on track", a clean activity, how far the bar
 * has got and what the points counter shows. Pure, so it is tested without
 * the page.
 *
 * All of it is display. Nothing here changes what an answer or an activity
 * earns: points are paid by the server for finished activities and sessions.
 */

/** How one marked answer went. `partial`: a written answer that earned some of its marks. */
export type Outcome = "right" | "partial" | "wrong";

export interface FeelState {
  /** Right answers in a row, across the session's activities, on this visit. */
  run: number;
  /** The answer before this one was wrong. */
  afterWrong: boolean;
}

export const FEEL_START: FeelState = { run: 0, afterWrong: false };

/** The run marker shows from this many right answers in a row. */
export const RUN_FROM = 2;
/** Runs that get a slightly bigger moment. */
export const RUN_MILESTONES: readonly number[] = [3, 5];

/** A mark out of a total, as an outcome: all of it, some of it, none of it. */
export function outcomeOfMarks(achieved: number, total: number): Outcome {
  if (total > 0 && achieved >= total) return "right";
  return achieved > 0 ? "partial" : "wrong";
}

/**
 * The state after one more marked answer. Only a right answer extends the
 * run; anything else ends it (quietly: there is no "run lost" moment). Only
 * an outright wrong answer sets up "Back on track".
 */
export function nextFeel(state: FeelState, outcome: Outcome): FeelState {
  if (outcome === "right") return { run: state.run + 1, afterWrong: false };
  return { run: 0, afterWrong: outcome === "wrong" };
}

/** The persistent marker for a run: null under RUN_FROM. */
export function runMarker(run: number): number | null {
  return run >= RUN_FROM ? run : null;
}

export const isMilestone = (run: number) => RUN_MILESTONES.includes(run);

/** Every question of an activity marked, and every one right. One question is not a streak. */
export function cleanActivity(marks: { right: number; marked: number; total: number }): boolean {
  return marks.total >= 2 && marks.marked >= marks.total && marks.right >= marks.total;
}

/**
 * What the row says about the answer just marked:
 * - `clean`: it was the last question of an activity and all were right;
 * - `milestone`: the run reached 3 or 5;
 * - `back`: right straight after a wrong one;
 * - `run`: the run grew (2, 4, 6 ...).
 * One at a time, in that order; null when there is nothing to say (a wrong
 * answer never gets a moment).
 */
export type MomentKind = "clean" | "milestone" | "back" | "run";
export interface Moment {
  kind: MomentKind;
  /** The run for `run` and `milestone`, the activity's question count for `clean`, 0 for `back`. */
  n: number;
}

export function momentFor(before: FeelState, outcome: Outcome, clean?: { total: number } | null): Moment | null {
  if (outcome !== "right") return null;
  const after = nextFeel(before, outcome);
  if (clean) return { kind: "clean", n: clean.total };
  if (isMilestone(after.run)) return { kind: "milestone", n: after.run };
  if (before.afterWrong) return { kind: "back", n: 0 };
  if (after.run >= RUN_FROM) return { kind: "run", n: after.run };
  return null;
}

/** The cat's look for an answer: pleased when right, encouraging otherwise. Never sad. */
export type Mood = "pleased" | "encouraging";
export const moodFor = (outcome: Outcome): Mood => (outcome === "right" ? "pleased" : "encouraging");

/** How much of an activity is behind the student: 0 to 1. */
export function itemFraction(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, done / total));
}

/**
 * Where the bar's leading edge (and the cat) is, in activities: the open
 * activity's index plus how far into it the student is. A finished activity
 * counts whole. Clamped to the plan.
 */
export function leadingEdge(input: { count: number; activeIndex: number; fraction: number; activeDone: boolean }): number {
  const { count, activeIndex } = input;
  if (count <= 0) return 0;
  if (activeIndex >= count) return count;
  const inside = input.activeDone ? 1 : Math.min(1, Math.max(0, input.fraction));
  return Math.max(0, activeIndex) + inside;
}

/**
 * Whether the session's own points have been shown yet. `held`: earned, but an
 * optional review still follows, so they wait for the session's one completion
 * moment instead of landing in the middle of it.
 */
export type BonusState = "none" | "held" | "flown";

/**
 * What flies to the counter when an activity is finished (not skipped, not
 * finished before), as the server pays it: the activity's points, unless it
 * only exists on this device, plus the session's points on the finish that
 * ends the session with every required activity completed. With an optional
 * review still to come the session's points are held back (`held`), and fly
 * with the finish that really is the last. `again`: this finish was already
 * sent on this visit (a second tap before the server has answered), so it
 * pays nothing more.
 */
export function payOnFinish(
  input: { local: boolean; again?: boolean; hadBonus: boolean; hasBonus: boolean; last: boolean; bonus: BonusState },
  rates: { activity: number; session: number },
): { points: number; bonus: BonusState; held: number } {
  if (input.again) return { points: 0, bonus: input.bonus, held: input.bonus === "held" ? rates.session : 0 };
  let points = input.local ? 0 : rates.activity;
  let bonus = input.bonus;
  const due = bonus === "held" || (bonus === "none" && input.hasBonus && !input.hadBonus);
  if (due && input.last) {
    points += rates.session;
    bonus = "flown";
  } else if (due) {
    bonus = "held";
  }
  return { points, bonus, held: bonus === "held" ? rates.session : 0 };
}

/**
 * The number on the session's points counter.
 * `anchor` is the balance when the session screen opened, `landed` what has
 * flown in since, `flying` what is still in the air, `held` session points
 * waiting for the completion moment. The server's own balance wins once it
 * has caught up, but a refresh that arrives while "+10" is still flying does
 * not tick the counter early.
 */
export function shownPoints(input: { server: number | undefined; anchor: number; landed: number; flying: number; held?: number }): number {
  const optimistic = input.anchor + input.landed;
  if (input.server === undefined || !Number.isFinite(input.server)) return optimistic;
  return Math.max(optimistic, input.server - input.flying - (input.held ?? 0));
}
