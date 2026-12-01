"use client";

import { useEffect, useState } from "react";
import { afterFirstPaint } from "./deferred-load";

/**
 * False on the first render, true once the page has painted and the browser
 * is idle. Pass it as a query's `enabled` so a widget's request never
 * competes with the screen's main content (see deferred-load.ts).
 */
export function useAfterFirstPaint(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(
    () =>
      afterFirstPaint(() => setReady(true), {
        requestAnimationFrame: window.requestAnimationFrame?.bind(window),
        cancelAnimationFrame: window.cancelAnimationFrame?.bind(window),
        requestIdleCallback: typeof window.requestIdleCallback === "function" ? window.requestIdleCallback.bind(window) : undefined,
        cancelIdleCallback: typeof window.cancelIdleCallback === "function" ? window.cancelIdleCallback.bind(window) : undefined,
        setTimeout: (cb, ms) => window.setTimeout(cb, ms),
        clearTimeout: (id) => window.clearTimeout(id as number),
      }),
    [],
  );
  return ready;
}

/** True once `ms` have passed since mount: how long a screen is willing to wait for a side request. */
export function useWaitedLongerThan(ms: number): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOver(true), ms);
    return () => window.clearTimeout(timer);
  }, [ms]);
  return over;
}
