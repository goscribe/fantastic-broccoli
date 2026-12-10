/**
 * Pregenerate on view: a Quick 5 is written while the screen that offers it
 * is on screen, not after the tap.
 *
 * Why (founder report, a course-topic Quick 5 with a one-minute wait): the
 * app only asked the server to pregenerate when the start step opened
 * (start-early.ts), and since the confidence question left the start step
 * almost no Quick 5 start opens it (it is asked only for the length on a
 * learner's first two sessions). So almost every Quick 5 was written from the
 * tap, behind the full wait.
 *
 * Now the screens whose main next step is one Quick 5 ask for it as soon as
 * the learner has been on them for a moment (DWELL_MS): a course topic's page,
 * a subject's "Next" topic or its next 5 questions, and Home's Today card.
 * The server's own limits are unchanged (goscribe/server session-pregen.ts):
 * hidden and never charged until a start claims it, one unclaimed one per
 * subject at a time, PREGEN_DAILY_MAX a day, none for a learner at the free
 * Quick 5 cap. A start that matches claims it; when it is written the
 * session opens straight on question 1.
 *
 * Pure parts here (tested): when to ask, and not asking twice for the same
 * thing while the first one can still be claimed.
 */

/** On screen this long before asking: passing through a page does not use up a pregeneration. */
export const DWELL_MS = 1500;
/** Not asked again for the same Quick 5 within this (the server's PREGEN_CLAIM_MS: after it, a start no longer claims it). */
export const ASKED_TTL_MS = 30 * 60_000;

/** Remembers what was asked for in this tab, by key ("topic:<courseId>:<topicId>", "subject:<workspaceId>:<title>"). */
export class PregenMemory {
  private asked = new Map<string, number>();

  /** True (and remembered) when `key` was not asked for within ASKED_TTL_MS. */
  claim(key: string, now: number): boolean {
    const at = this.asked.get(key);
    if (at !== undefined && now - at < ASKED_TTL_MS) return false;
    this.asked.set(key, now);
    return true;
  }

  /** The call failed or was refused: a later view may ask again. */
  forget(key: string): void {
    this.asked.delete(key);
    this.written.delete(key);
  }

  private written = new Map<string, number>();

  /** The server took it (a session is being written ahead): a start on it opens on the question, not on the wait. */
  markWritten(key: string, now: number): void {
    this.written.set(key, now);
  }

  /** Whether a start on `key` will most likely claim a session written ahead (asked, taken, and still claimable). */
  wasWritten(key: string | null | undefined, now: number): boolean {
    if (!key) return false;
    const at = this.written.get(key);
    return at !== undefined && now - at < ASKED_TTL_MS;
  }
}

export const topicPregenKey = (courseId: string, topicId: string) => `topic:${courseId}:${topicId}`;
export const subjectPregenKey = (workspaceId: string, title: string, topics?: string | null) => `subject:${workspaceId}:${title}:${topics ?? ""}`;
