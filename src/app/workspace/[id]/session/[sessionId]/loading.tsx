"use client";

import { ActiveWaitFallback, QuestionSkeleton, SessionWaitFrame } from "@/components/session/session-wait";

/** The session route while it loads: the start's wait when one is under way (one wait from the tap), else the question's outline. */
export default function Loading() {
  return (
    <ActiveWaitFallback
      fallback={
        <SessionWaitFrame>
          <QuestionSkeleton />
        </SessionWaitFrame>
      }
    />
  );
}
