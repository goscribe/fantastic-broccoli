"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { courseworkApi, type GraderStatus } from "@/lib/api/coursework";
import { allowanceCopy, ultraPitch } from "@/lib/coursework";
import { COURSEWORK_UPGRADE_HREF } from "@/lib/coursework-access";
import { useCw } from "./use-cw";
import { ultraOffer } from "./use-grader";

/**
 * Settings › Plan: this month's coursework reviews (and gift credits), in
 * the plan row's own flat style. Ultra is named only when it is on sale and
 * the student is not already on it. Renders nothing on a server without the grader.
 */
export function CourseworkPlanRow() {
  const { t } = useCw();
  const [status, setStatus] = useState<GraderStatus | null>(null);
  const [now] = useState(() => new Date());
  useEffect(() => {
    let cancelled = false;
    courseworkApi
      .status()
      .then((s) => !cancelled && setStatus(s))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  if (!status) return null;
  const ultra = ultraOffer(status);
  const copy = allowanceCopy(status, ultra, now);
  // Ultra on Pro (when it is sold); a plan with more reviews for Free, Starter and passes once the month is used.
  const pitch = status.tier === "pro" ? ultraPitch(ultra) : copy.state === "limit" || copy.state === "locked" ? copy.upsell : null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-border py-4">
      <div className="min-w-0">
        <p className="text-ui font-extrabold">{t("cw.set.row")}</p>
        <p className="mt-0.5 text-small text-muted-foreground">
          {copy.line}
          {copy.state === "limit" && copy.resets ? `. ${copy.resets}` : ""}
        </p>
      </div>
      {pitch && (
        <Link href={COURSEWORK_UPGRADE_HREF} className="text-small font-extrabold text-foreground underline decoration-border-strong decoration-2 underline-offset-4">
          {pitch}
        </Link>
      )}
    </div>
  );
}
