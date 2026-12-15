/**
 * The session player's bottom bar and its end screen (purpose audit,
 * finding 3). Pure rules, so they can be tested without the page:
 *
 * - A one-activity session (a Quick 5, a mistakes round) has no activity
 *   steps: the bar is hidden; the question card has its own Back and Next.
 * - Elsewhere Next and Back act on the question inside the activity when it
 *   has several, and move between activities only past its first or last
 *   question. Skipping an activity is a deliberate choice in an overflow menu.
 * - "Next" out of an activity (finishing it, skipping it, the bar's Next past
 *   its last question) opens the next activity still to do, or the end
 *   screen: never one that is already finished.
 * - The end screen is only for finished work; leaving early shows that it
 *   isn't finished, without a cheer, points or a streak day.
 * - The optional review Scribe may add at the end (`optional`, from the
 *   server's `meta.optional`) never holds a session open or costs the bonus.
 */

export type ActivityStatus = "pending" | "in_progress" | "completed" | "skipped" | (string & {});

const isDone = (status: ActivityStatus) => status === "completed" || status === "skipped";

/** Whether the bottom bar is shown at all. */
export function showSessionFooter(activityCount: number): boolean {
  return activityCount > 1;
}

/**
 * What one tap on the bar's Next (or Back) does: move within the activity
 * (`item`), to the neighbouring activity (`activity`), or past the last
 * activity to the summary (`summary`). `none` when there is nowhere to go.
 */
export type FooterStep = "item" | "activity" | "summary" | "none";

export function footerNextStep(input: { canItemNext: boolean; activeIndex: number; activityCount: number }): FooterStep {
  if (input.canItemNext) return "item";
  if (input.activeIndex < 0 || input.activeIndex >= input.activityCount) return "none";
  return input.activeIndex + 1 < input.activityCount ? "activity" : "summary";
}

export function footerBackStep(input: { canItemBack: boolean; activeIndex: number }): FooterStep {
  if (input.canItemBack) return "item";
  return input.activeIndex > 0 ? "activity" : "none";
}

/**
 * Where "Next" leads from the activity `fromId`: the next activity still to
 * do (not completed, not skipped). Those after it in the plan come first;
 * with none left there, a required one passed over earlier; null, the end
 * screen, when nothing else is outstanding. `fromId`'s own status is not
 * read (it is the one being left). The optional end-of-session review keeps
 * its place after the last activity but is never gone back to.
 *
 * Prod (Dec 2026): a student passed activity 4, finished 5 to 7, was sent
 * back to 4, finished it, saw "Session complete!" and was then moved on to
 * activity 5, which was already done.
 */
export function nextActivityId<A extends { id: string; status: ActivityStatus; optional?: boolean }>(activities: A[], fromId: string): string | null {
  const at = activities.findIndex((a) => a.id === fromId);
  if (at < 0) return null;
  const after = activities.slice(at + 1).find((a) => !isDone(a.status));
  if (after) return after.id;
  const earlier = activities.slice(0, at).find((a) => !a.optional && !isDone(a.status));
  return earlier?.id ?? null;
}

/** The activities a session needs done: everything but the optional end-of-session review. */
export function requiredActivities<A extends { optional?: boolean }>(activities: A[]): A[] {
  return activities.filter((a) => !a.optional);
}

/** Every required activity completed or deliberately skipped: the end screen may celebrate. */
export function sessionFinished(activities: Array<{ status: ActivityStatus; optional?: boolean }>): boolean {
  const required = requiredActivities(activities);
  return required.length > 0 && required.every((a) => isDone(a.status));
}

/** The session bonus: every required activity completed (skips don't count; the optional review never matters). */
export function sessionBonusEarned(activities: Array<{ status: ActivityStatus; optional?: boolean }>): boolean {
  const required = requiredActivities(activities);
  return required.length > 0 && required.every((a) => a.status === "completed");
}

/** For the "not finished yet" screen: how much is left, and where to pick it up. */
export function unfinishedSummary<A extends { id: string; status: ActivityStatus; estimatedMinutes?: number; optional?: boolean }>(
  activities: A[],
): { left: number; minutes: number; resumeId: string | null } {
  const open = requiredActivities(activities).filter((a) => !isDone(a.status));
  const resume = open.find((a) => a.status === "in_progress") ?? open[0] ?? null;
  const minutes = open.reduce((sum, a) => sum + (a.estimatedMinutes || 0), 0);
  return { left: open.length, minutes: open.length ? Math.max(1, Math.round(minutes)) : 0, resumeId: resume?.id ?? null };
}

/**
 * Next question to show after the one at `index` in a multi-question card:
 * the next unanswered one after it, wrapping round, or null when every
 * question has an answer (then the card may finish).
 */
export function nextUnanswered(answers: Array<unknown | null>, index: number): number | null {
  const n = answers.length;
  for (let step = 1; step <= n; step++) {
    const i = (index + step) % n;
    if (answers[i] === null || answers[i] === undefined) return i;
  }
  return null;
}
