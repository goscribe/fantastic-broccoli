"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { anonApi } from "@/lib/api/anon";
import { markAutoStarted } from "@/lib/known-course";
import { decodePendingQuick5, PENDING_QUICK5_KEY } from "@/lib/notes-public/quick5";
import { clearPendingQuick5 } from "./anon-quick5";

/**
 * Signed in with a notes Quick 5 (taken with no account) still in this
 * browser, having signed up or in some other way than its results page (the
 * header, the login page): attach it to the account now. From home they go
 * straight to its results; anywhere else it is saved quietly. Renders nothing.
 */
export function PendingQuick5Claim() {
  const router = useRouter();
  const pathname = usePathname();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || /\/quick5$/.test(pathname)) return;
    let pending = null;
    try {
      pending = decodePendingQuick5(window.localStorage.getItem(PENDING_QUICK5_KEY), Date.now());
    } catch {
      return;
    }
    if (!pending) return;
    started.current = true;
    anonApi
      .claim(pending.attemptId)
      .then(({ workspaceId, sessionId }) => {
        clearPendingQuick5();
        markAutoStarted();
        if (window.location.pathname === "/") router.replace(`/workspace/${workspaceId}/session/${sessionId}`);
      })
      .catch(() => {
        // Expired, someone else's, or not this browser's any more: nothing to keep.
        clearPendingQuick5();
      });
  }, [pathname, router]);

  return null;
}
