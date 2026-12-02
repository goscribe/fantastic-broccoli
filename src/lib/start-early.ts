/**
 * Start early: the start of a session moved in front of the start step.
 *
 * The start step (practice or just study, how long, how confident, which
 * paper) used to sit in front of all of the generation: the upload went up,
 * the step was answered, and only then was anything written, behind a chain
 * of waits. Now, the moment the step opens, the server is asked to
 * pregenerate the session at the step's defaults (goscribe/server
 * session-pregen.ts: only ever a Quick 5, hidden and uncharged). The Quick 5's
 * pool is written with easy / medium / hard rungs, so whatever confidence is
 * answered, its five are picked from questions already written. The start's
 * own create then claims it; answers that change the session (study, a longer
 * one) make that session as before, with the pool as its wait's warm-up.
 *
 * Pure parts here (tested); the browser calls are in start-step-client.ts.
 */

/** How long the start waits for the pregenerate call to land before its create (so the create claims it, never writes a second). */
export const EARLY_SETTLE_MS = 2500;

export interface EarlyInput {
  quickStart?: boolean;
  mode?: "study";
  startCheck?: unknown;
}

/**
 * Whether to ask for a pregenerated session for this start. Never for a
 * start that is already "Just study the topic" or explicitly a full session
 * (only Quick 5s are pregenerated); a start with no explicit kind lets the
 * server decide (a learner's first session is a Quick 5).
 */
export function wantsEarlyStart(input: EarlyInput): boolean {
  if (input.mode === "study") return false;
  if (input.quickStart === false) return false;
  return true;
}

/** The pregenerate call's input: the start's own, without the answers it does not have yet. */
export function earlyInput<T extends EarlyInput>(input: T): Omit<T, "startCheck"> {
  const rest: Omit<T, "startCheck"> & { startCheck?: unknown } = { ...input };
  delete rest.startCheck;
  return rest;
}

/**
 * Waits for a pregenerate call, at most `ms`: the create that follows must
 * not race it (two generations), but must never be held up long by it either.
 * Never rejects.
 */
export function settleWithin<T>(work: Promise<T> | null | undefined, ms: number = EARLY_SETTLE_MS): Promise<T | null> {
  if (!work) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}
