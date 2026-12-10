"use client";

/**
 * The starts every screen uses (lib/pending-start.ts): navigate on the tap to
 * the one wait, and make the session there. What used to run behind a
 * spinning button (the start step's checks, `studySession.create`,
 * `course.startTopic`) runs while the wait is on screen. Catalog topics start
 * from components/courses/use-start-topic.ts the same way.
 */
import { createStudySession, type CreateSessionInput } from "@/lib/api/study";
import { launchStart, sessionResult } from "@/lib/pending-start";
import { prepareStart } from "@/lib/start-step-client";
import type { StartResult, WaitInfo } from "@/lib/session-wait";

interface Router {
  push: (href: string) => void;
}

/**
 * A session in a subject. `prepare`: the start step first (its sheet opens
 * over the wait when something is due). `likelyReady`: written ahead, so the
 * wait is the question's outline, not "Writing…".
 */
export function startSubjectSession(
  router: Router,
  base: CreateSessionInput,
  opts: { prepare?: boolean; likelyReady?: boolean; waitTitle?: string; after?: (result: StartResult) => void } = {},
): string {
  const info: WaitInfo = { title: opts.waitTitle ?? base.title, quickStart: !!base.quickStart, studyOnly: base.mode === "study", likelyReady: opts.likelyReady, workspaceId: base.workspaceId };
  return launchStart(router, info, async (update) => {
    const input = opts.prepare ? await prepareStart(base) : base;
    // "Just study" or a longer length chosen on the start step: the wait says what is being written now.
    if (input.quickStart !== base.quickStart || input.mode !== base.mode) update({ quickStart: !!input.quickStart, studyOnly: input.mode === "study", likelyReady: false });
    const result = sessionResult(base.workspaceId, await createStudySession(input));
    if (result) opts.after?.(result);
    return result;
  });
}
