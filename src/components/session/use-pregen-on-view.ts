"use client";

import { useEffect, useRef } from "react";
import { DWELL_MS, PregenMemory } from "@/lib/pregen-on-view";

/** One memory per tab: two screens (or two buttons) offering the same Quick 5 ask once. */
const memory = new PregenMemory();

/**
 * Asks the server to write a Quick 5 while the screen offering it is shown
 * (lib/pregen-on-view.ts): after DWELL_MS on screen, once per `key` while it
 * can still be claimed. `key` null: nothing to pregenerate (still loading,
 * a locked topic, not a Quick 5). Never blocks or fails anything: a refusal
 * (daily limit, free cap, another one in this subject) is just no head start.
 */
export function usePregenerateOnView(key: string | null, run: () => Promise<unknown>): void {
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });
  useEffect(() => {
    if (!key) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "hidden") return;
      if (!memory.claim(key, Date.now())) return;
      // An error (offline, an older server) may be retried on a later view; a refusal is not asked again for a while.
      runRef
        .current()
        .then((out) => {
          // Null: nothing written ahead (a refusal, the cap); asked again only after a while.
          if (out) memory.markWritten(key, Date.now());
        })
        .catch(() => memory.forget(key));
    }, DWELL_MS);
    return () => window.clearTimeout(timer);
  }, [key]);
}

/** Whether the Quick 5 behind `key` was taken by the server to write ahead: its start can skip the wait (lib/session-wait.ts). */
export function pregeneratedOnView(key: string | null | undefined): boolean {
  return memory.wasWritten(key, Date.now());
}
