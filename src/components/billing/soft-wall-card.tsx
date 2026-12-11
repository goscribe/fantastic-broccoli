"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchPlanCaps, fetchPlanOptions, switchPlan, type PlanOption } from "@/lib/api/account";
import { useAuthUser } from "@/lib/api/auth";
import { api } from "@/lib/api/trpc-client";
import { fetchStudySessions } from "@/lib/api/study";
import { BILLING_PAUSED } from "@/lib/billing-paused";
import { checkoutFailure } from "@/lib/checkout-failure";
import { handleCheckoutFailure } from "@/lib/checkout-landing";
import { track } from "@/lib/funnel";
import { useI18n } from "@/lib/i18n";
import { fill } from "@/lib/pass";
import { hasPlanAccess } from "@/lib/plan-access";
import { planBilling, planDisplayName, planTrialDays } from "@/lib/plan-display";
import { claimEndScreenAsk, countCompletedFullSessions, noteWallDecision, softWallDue } from "@/lib/wall";
import "@/lib/i18n/wall";

/** This device's last showing of the card, per user (the server also knows, across devices). */
const shownKey = (userId: string) => `scribe-soft-wall-shown-at:${userId}`;

function shownOnDeviceAt(userId: string): number | null {
  try {
    const raw = Number(localStorage.getItem(shownKey(userId)));
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  } catch {
    return null;
  }
}

function markShown(userId: string, at: number): void {
  try {
    localStorage.setItem(shownKey(userId), String(at));
  } catch {
    // Storage unavailable: the server's record still spaces the card out.
  }
}

/** Older servers only (no `softWall` in getPlanCaps): completed full sessions across the student's subjects. */
async function completedFullSessions(current: { id: string; quickStart: boolean }): Promise<number | null> {
  try {
    const { workspaces } = await api.workspace.getTree.query();
    const ids = (workspaces as { id: string }[]).map((w) => w.id);
    const lists = await Promise.all(ids.map((id) => fetchStudySessions(id)));
    return countCompletedFullSessions(lists.flat(), current);
  } catch {
    return null;
  }
}

const TRACK = { reason: "post_session", variant: "soft", soft: true, trigger: "post_session" } as const;

/**
 * The soft upgrade card on a full session's end screen: dismissible, never
 * blocking, for free users once they have completed a full session that
 * counts against the cap, at most once per 3 days per user (`softWallDue`;
 * the server decides). It names the plan, the trial and "Maybe later".
 * Reports `wall.shown {soft: true, trigger}`, then `wall.dismissed` or
 * `wall.trial_started`. Registers its decision so the reminder ask stays off
 * the same end screen (one ask per end screen).
 */
export function SoftWallCard({ sessionId, quickStart, className }: { sessionId: string; quickStart: boolean; className?: string }) {
  const { user } = useAuthUser();
  const { t } = useI18n();
  const router = useRouter();
  const [shown, setShown] = useState<{ plan: PlanOption; trialDays: number } | null>(null);
  const [opening, setOpening] = useState(false);
  const userId = user?.id ?? null;
  const isAdmin = user?.isAdmin === true;

  useEffect(() => {
    if (!userId || isAdmin || BILLING_PAUSED || quickStart) {
      noteWallDecision(sessionId, Promise.resolve(false));
      return;
    }
    let cancelled = false;
    const decision = (async (): Promise<boolean> => {
      const [caps, plans] = await Promise.all([fetchPlanCaps(), fetchPlanOptions()]);
      if (cancelled || hasPlanAccess(caps)) return false;
      const fallback = caps.softWall === undefined ? await completedFullSessions({ id: sessionId, quickStart }) : null;
      const now = Date.now();
      const due = softWallDue({
        quickStart,
        hasAccess: false,
        server: caps.softWall,
        completedFullSessions: fallback,
        shownOnDeviceAt: shownOnDeviceAt(userId),
        now,
      });
      // Students are price-sensitive: the cheapest subscription (the one with the trial).
      const plan = plans
        .filter((p) => p.priceDollars > 0 && planBilling(p) === "month")
        .sort((a, b) => a.priceDollars - b.priceDollars)[0];
      if (!due || !plan || cancelled) return false;
      if (!claimEndScreenAsk(sessionId, "wall")) return false;
      markShown(userId, now);
      setShown({ plan, trialDays: planTrialDays(plan, caps.trialDays) });
      track("wall.shown", TRACK);
      return true;
    })().catch(() => false);
    noteWallDecision(sessionId, decision);
    return () => {
      cancelled = true;
    };
  }, [userId, isAdmin, sessionId, quickStart]);

  if (!shown || !user) return null;
  const { plan, trialDays } = shown;
  const name = planDisplayName(plan.name);
  const price = `$${plan.priceDollars}`;

  const dismiss = () => {
    track("wall.dismissed", TRACK);
    setShown(null);
  };

  const start = async () => {
    track("wall.trial_started", TRACK);
    setOpening(true);
    try {
      await switchPlan(plan.id);
    } catch (err) {
      if (checkoutFailure(err).kind !== "answer") setShown(null);
      await handleCheckoutFailure(err, router);
    } finally {
      setOpening(false);
    }
  };

  return (
    <section
      aria-labelledby="soft-wall-title"
      data-testid="soft-wall-card"
      className={`life-card relative w-full p-5 text-left animate-fade-up ${className ?? ""}`}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label={t("soft.later")}
        className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
      >
        <X className="size-4" strokeWidth={2.4} />
      </button>
      <p className="pr-10 text-[13px] font-extrabold text-muted-foreground">
        {fill(t("soft.eyebrow"), { name: user.name.split(" ")[0] || name })}
      </p>
      <h3 id="soft-wall-title" className="mt-1 pr-10 text-[20px] font-extrabold leading-tight tracking-tight">
        {t("soft.title")}
      </h3>
      <p className="mt-2 text-[15px] text-muted-foreground">{fill(t("soft.body"), { plan: name })}</p>
      <p className="mt-3 text-[14px] font-bold">
        {trialDays > 0 ? fill(t("soft.trial"), { days: trialDays, price }) : fill(t("soft.price"), { price })}
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Button size="md" variant="primary" className="w-full sm:w-auto" disabled={opening} onClick={start}>
          {opening ? t("soft.opening") : trialDays > 0 ? fill(t("soft.cta"), { days: trialDays }) : fill(t("soft.ctaNoTrial"), { plan: name })}
        </Button>
        <Button size="md" variant="ghost" className="w-full text-muted-foreground sm:w-auto" onClick={dismiss}>
          {t("soft.later")}
        </Button>
      </div>
    </section>
  );
}
