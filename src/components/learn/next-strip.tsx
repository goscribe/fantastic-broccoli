"use client";

import "@/lib/i18n/today";
import "@/app/design/design.css";
import type { ReactNode } from "react";
import { Loader2, Play } from "lucide-react";
import { Mascot, type MascotPose } from "@/components/rewards/mascot";
import { splitAtPhrase } from "@/lib/home-action";
import { cn } from "@/lib/utils";

/** The screen's one raised purple button (≥ 44px for a thumb). */
export const stripPrimary =
  "btn-chunky relative inline-flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-[var(--r-button)] bg-accent px-6 text-[16px] font-extrabold text-white hover:bg-accent-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--strip)] disabled:opacity-70";

/** The strip's quiet second choice: plain underlined words, never a second button. */
export const stripSecond = "next-strip__second rounded-[var(--r-control)]";

/**
 * The cat's strip: what to do next on this screen, in one place. The cat (its
 * pose follows the step), one sentence with the thing to study marked in
 * highlighter, how long it takes, the screen's one raised purple button, and
 * at most one quiet second choice. It is always in the flow of the page, at
 * the top, at every width. See design.css (.next-strip) for how it joins the
 * band above it, with the cat standing at the join.
 */
export function NextStrip({
  titleId,
  title,
  mark,
  meta,
  pose,
  motion = "cat-peek",
  cta,
  onCta,
  busy = false,
  icon = "play",
  second,
  joined = false,
  scene = false,
  alert = false,
  className,
}: {
  /** The id of the sentence, for the section's aria-labelledby. */
  titleId: string;
  title: string;
  /** The part of the sentence to mark in highlighter (the topic or subject), if it is in it. */
  mark?: string | null;
  meta?: ReactNode;
  pose: MascotPose;
  /** The cat's motion class (design.css); it settles into place once by default. */
  motion?: string;
  cta: string;
  onCta: () => void;
  busy?: boolean;
  icon?: "play" | "none";
  /** One quiet second choice (a link or button with `stripSecond`). */
  second?: ReactNode;
  /** It hangs under a band (home's scene, a subject's colour) as one object. */
  joined?: boolean;
  /** The band above is a picture with no words on it: the cat stands at the join, its head in front of the hills. */
  scene?: boolean;
  /** The sentence is an error to announce. */
  alert?: boolean;
  className?: string;
}) {
  const [before, marked, after] = splitAtPhrase(title, mark);
  return (
    <div role={alert ? "alert" : undefined} className={cn("next-strip", joined && "next-strip--joined", scene && "next-strip--scene", className)} data-testid="next-strip">
      <div className="next-strip__row">
        <div className="next-strip__cat" aria-hidden>
          <span className="next-strip__mascot">
            <Mascot pose={pose} className={cn("block h-full", motion)} priority />
          </span>
        </div>
        <div className="min-w-0">
          <h2 id={titleId} title={title} className="next-strip__title">
            {before}
            {marked && <span className="hl-mark">{marked}</span>}
            {after}
          </h2>
          {meta && <p className="next-strip__meta">{meta}</p>}
        </div>
        <div className="next-strip__actions">
          <button type="button" disabled={busy} onClick={onCta} className={stripPrimary}>
            {busy ? <Loader2 className="size-4 shrink-0 animate-spin" /> : icon === "play" ? <Play className="size-4 shrink-0" fill="currentColor" /> : null}
            <span className="min-w-0 truncate">{cta}</span>
          </button>
          {second}
        </div>
      </div>
    </div>
  );
}
