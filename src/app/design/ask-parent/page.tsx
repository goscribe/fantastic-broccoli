"use client";

import { use, useSyncExternalStore } from "react";
import { AskParentDialog } from "@/components/billing/ask-parent-dialog";
import type { PlanOption } from "@/lib/api/account";
import type { CreatedPayLink } from "@/lib/api/pay-link";

/**
 * Design preview of "Ask a parent to pay" with fixture data and no network:
 * `?step=choose` (pick a plan), `share` (the link ready to send) and `qr`
 * (the same with the QR code shown). The parent's page is /pay/<token>
 * against the mock API (tokens: demo-open, demo-paid, demo-sorted…).
 */
const plan = (p: Partial<PlanOption> & Pick<PlanOption, "id" | "name" | "priceDollars">): PlanOption => ({
  description: "",
  storageLimitBytes: 0,
  monthlyTokens: 1000,
  isActive: false,
  interval: "month",
  kind: "recurring",
  accessUntil: null,
  ...p,
});

const PLANS: PlanOption[] = [
  plan({ id: "plan_pass_2027_exams", name: "Exam Pass 2027", priceDollars: 29, interval: null, kind: "pass", accessUntil: "2027-07-15T23:59:59.000Z" }),
  plan({ id: "plan_starter", name: "starter", priceDollars: 5 }),
  plan({ id: "plan_pro", name: "pro", priceDollars: 12 }),
];

const LINK: CreatedPayLink = {
  token: "demo-open",
  url: "https://scribe.study/pay/Xq7lPz3sK0vYb2Nw9RfTgH4mJcA1eD6u",
  expiresAt: "2026-03-18T10:00:00.000Z",
  firstName: "Maya",
  plan: { id: "plan_pass_2027_exams", name: "Exam Pass 2027", price: 29, interval: null, accessUntil: "2027-07-15T23:59:59.000Z", monthlyTokens: 1000, kind: "pass" },
};

const noSubscribe = () => () => {};

export default function AskParentPreview({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const step = use(searchParams).step ?? "share";
  // The dialog portals into document.body: render it in the browser only (in the app it opens on a tap).
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  return (
    <div className="min-h-dvh bg-muted/40">
      {mounted && <AskParentDialog
        key={step}
        plans={PLANS}
        defaultPlanId={PLANS[0].id}
        defaultFirstName="Maya"
        onClose={() => {}}
        initialLink={step === "choose" ? null : LINK}
        initialQr={step === "qr"}
      />}
    </div>
  );
}
