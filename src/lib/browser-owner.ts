/**
 * Whose this browser's saved state is.
 *
 * Before a student has an account the app keeps a few things in this browser
 * so their first minutes need fewer questions: the course a signup link
 * named, the public notes they read or practised, a Quick 5 taken with no
 * account, a quiz or mocks plan waiting for sign-up. All of it is kept per
 * browser, not per account, and none of it was cleared on sign-out. So a
 * second account made in the same browser (a sibling, a school laptop, a
 * tester) got the first one's: Scribe started a Quick 5 on someone else's
 * topic right after sign-up, without asking (prod, Dec 2026).
 *
 * The rule: saved state goes to an account only when it was saved while
 * nobody else was signed in.
 *  - Signing out (or deleting the account) clears what was waiting for the
 *    next sign-in and notes the time: anything older is not the next
 *    account's.
 *  - A session for a different account than the last one, with no sign-out
 *    in between (an expired session, cleared cookies), counts nothing saved
 *    before it: the app asks instead of guessing.
 *  - The first account a browser sees keeps everything: what was done before
 *    signing up is theirs. A Quick 5 taken with no account still goes to the
 *    account that signs in next; that hand-off is the point of it.
 *
 * Nothing here is sent anywhere. Pure rules plus guarded storage, tested in
 * known-course.test.ts (beside the signals they guard).
 */

export const BROWSER_OWNER_KEY = "scribe.browserOwner.v1";

export interface BrowserOwner {
  /** The account last seen signed in here; null after a sign-out. */
  userId: string | null;
  /** State saved before this time (ms) is not this account's. 0: all of it counts. */
  since: number;
}

export function parseBrowserOwner(raw: string | null | undefined): BrowserOwner | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<BrowserOwner>;
    if (p?.userId !== null && typeof p?.userId !== "string") return null;
    const since = Number(p.since);
    return { userId: p.userId, since: Number.isFinite(since) && since > 0 ? since : 0 };
  } catch {
    return null;
  }
}

/** The record once `userId` is seen signed in. */
export function ownerOnSession(prev: BrowserOwner | null, userId: string, now: number): BrowserOwner {
  // The first account in this browser: what was done here before signing up is theirs.
  if (!prev) return { userId, since: 0 };
  if (prev.userId === userId) return prev;
  // Signed out at `since`: what was saved after that, with nobody signed in, is theirs.
  if (prev.userId === null) return { userId, since: prev.since };
  // Another account was here and never signed out: nothing saved so far is known to be theirs.
  return { userId, since: now };
}

/** The record once the account signs out (or is deleted). */
export function ownerOnSignOut(now: number): BrowserOwner {
  return { userId: null, since: now };
}

/**
 * What waits in this browser for "the next sign-in", cleared when an account
 * signs out so the next one never gets it. The names are the feature files'
 * own (known-course.test.ts checks they still match): known-course.ts
 * (signup course, the "started without asking" mark and its session),
 * notes-public/quick5.ts, quiz-intent.ts, mocks-plan.ts.
 */
export const PENDING_STATE_KEYS = {
  local: ["scribe.signupCourse.v1", "scribe.firstRun.autoStarted", "scribe.notesQuick5.v1", "scribe.quizIntent.v1", "scribe.quizPath.session.v1", "scribe.mocksPlan.v1"],
  session: ["scribe.firstRun.autoSession"],
} as const;

// ---------- this browser ----------

function readOwner(): BrowserOwner | null {
  try {
    return parseBrowserOwner(window.localStorage.getItem(BROWSER_OWNER_KEY));
  } catch {
    return null;
  }
}

function writeOwner(owner: BrowserOwner): void {
  try {
    window.localStorage.setItem(BROWSER_OWNER_KEY, JSON.stringify(owner));
  } catch {
    // Storage blocked: nothing is kept here at all, so there is nothing to mix up.
  }
}

/** Called when a session resolves: this browser's saved state is this account's from now on. */
export function claimBrowser(userId: string, now: number = Date.now()): void {
  if (typeof window === "undefined") return;
  const prev = readOwner();
  const next = ownerOnSession(prev, userId, now);
  if (next !== prev) writeOwner(next);
}

/** Called on sign-out and account deletion: clears what waited for a sign-in and notes when. */
export function releaseBrowser(now: number = Date.now()): void {
  if (typeof window === "undefined") return;
  for (const [store, keys] of [["localStorage", PENDING_STATE_KEYS.local], ["sessionStorage", PENDING_STATE_KEYS.session]] as const) {
    for (const key of keys) {
      try {
        window[store].removeItem(key);
      } catch {
        // Storage blocked: nothing was kept.
      }
    }
  }
  writeOwner(ownerOnSignOut(now));
}

/** State saved in this browser before this time (ms) is another account's. 0 when all of it counts. */
export function ownedSince(): number {
  if (typeof window === "undefined") return 0;
  return readOwner()?.since ?? 0;
}
