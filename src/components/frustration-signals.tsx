"use client";

import { useEffect, useRef } from "react";
import { useParams, usePathname } from "next/navigation";
import { apiUrl } from "@/lib/api/config";
import { routePattern } from "@/lib/page-view";
import { FRUSTRATION_ENABLED, startFrustrationTracking, type FrustrationTracker } from "@/lib/frustration/client";

/**
 * Turns on the frustration signals (lib/frustration) for a signed-in user,
 * outside the admin console, unless the kill switch
 * `NEXT_PUBLIC_FRUSTRATION_SIGNALS=off` is set. Tells them the current route
 * pattern (never the raw URL). Renders nothing.
 */
export function FrustrationSignals({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const params = useParams();
  const on = FRUSTRATION_ENABLED && signedIn && Boolean(apiUrl) && !pathname.startsWith("/admin");
  const route = routePattern(pathname, params ?? {});
  const tracker = useRef<FrustrationTracker | null>(null);

  useEffect(() => {
    if (!on) return;
    const t = startFrustrationTracking();
    tracker.current = t;
    return () => {
      t.stop();
      tracker.current = null;
    };
  }, [on]);

  useEffect(() => {
    tracker.current?.setRoute(route);
  }, [route, on]);

  return null;
}
