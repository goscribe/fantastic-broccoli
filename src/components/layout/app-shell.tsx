"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { usePageViewTracking } from "@/lib/use-page-view-tracking";
import { FrustrationSignals } from "@/components/frustration-signals";
import { PendingQuick5Claim } from "@/components/notes-public/pending-quick5-claim";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { isPublicPath, useAuthUser } from "@/lib/api/auth";
import { FullScreenLoader } from "@/components/layout/full-screen-loader";
import { GuidedTour } from "@/components/onboarding/guided-tour";
import { MonthlyRatingPrompt } from "@/components/rating/monthly-rating-prompt";
import { SubscribeWall } from "@/components/billing/subscribe-wall";
import { ConversionTracker } from "@/components/billing/conversion-tracker";
import { BILLING_PAUSED } from "@/lib/billing-paused";
import { NewShell } from "@/components/layout/new-shell";
import { useNewUi } from "@/lib/new-ui";
import { useAccentTheme } from "@/lib/rewards";
import { prefetchHomeSummary } from "@/lib/api/home";
import "@/app/design/design.css";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const newUi = useNewUi();
  // Home's one request goes out with the session check, not after it: the
  // action is ready when the page mounts (declared before useAuthUser so it
  // is sent first).
  useEffect(() => {
    if (pathname === "/" && newUi) prefetchHomeSummary();
    // Only the first page of the visit; later visits use the page's own query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { user, loading } = useAuthUser();
  usePageViewTracking(user !== null);
  const isPublic = isPublicPath(pathname) || pathname.startsWith("/admin");
  useAccentTheme(!isPublic && !loading && user !== null);
  // A session, and a session being started (/start/<id>: its wait, lib/pending-start.ts), use the session's full-screen frame.
  const isSession = /^\/(?:workspace\/[^/]+\/session|start)\//.test(pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Rage/dead clicks, JS errors, long waits, quick backs, clipped content (lib/frustration); renders nothing.
  // Also: a notes Quick 5 taken before signing up is claimed once signed in (renders nothing).
  const signals = (
    <>
      <FrustrationSignals signedIn={!loading && user !== null} />
      {!isPublic && !loading && user !== null && <PendingQuick5Claim />}
    </>
  );

  if (isPublic) {
    return (
      <>
        {children}
        {signals}
      </>
    );
  }

  if (loading) {
    return <FullScreenLoader />;
  }

  if (isSession && newUi) {
    return (
      <div className="design-root app-brand relative flex h-dvh flex-col overflow-hidden bg-white text-foreground">
        {children}
        {!BILLING_PAUSED && <SubscribeWall />}
        <ConversionTracker />
        {signals}
      </div>
    );
  }

  if (newUi) {
    return (
      <>
        <NewShell>{children}</NewShell>
        <MonthlyRatingPrompt />
        {!BILLING_PAUSED && <SubscribeWall />}
        <ConversionTracker />
        {signals}
      </>
    );
  }

  if (isSession) {
    return (
      <div className="relative h-dvh flex flex-col overflow-hidden">
        <TopBar showLogo />
        {children}
        <ConversionTracker />
        {!BILLING_PAUSED && <SubscribeWall />}
        {signals}
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh overflow-hidden bg-background">
      <Sidebar
        mobileOpen={sidebarOpen}
        onMobileClose={() => setSidebarOpen(false)}
      />
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-foreground/20 md:hidden"
        />
      )}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <TopBar onMenuClick={() => setSidebarOpen(true)} />
        {children}
      </div>
      <GuidedTour />
      <MonthlyRatingPrompt />
      {!BILLING_PAUSED && <SubscribeWall />}
      <ConversionTracker />
      {signals}
    </div>
  );
}
