"use client";

import { ActiveWaitFallback, QuestionSkeleton, SessionWaitFrame } from "@/components/session/session-wait";

/** The start route while it loads: the wait the tap began. */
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
