"use client";

import "@/lib/i18n/today";
import "@/app/design/design.css";
import { Kalam } from "next/font/google";
import { useEffect, useRef, type ReactNode } from "react";
import { Loader2, Play } from "lucide-react";
import { Mascot, type MascotPose } from "@/components/rewards/mascot";
import { splitAtPhrase } from "@/lib/home-action";
import { cn } from "@/lib/utils";

/**
 * The cat's pen, for the one handwritten note beside a first step. Not
 * preloaded: the file is fetched only on a screen that shows a note.
 */
const hand = Kalam({ weight: "700", subsets: ["latin"], display: "swap", preload: false, variable: "--font-hand" });

/** The screen's one raised purple button (≥ 44px for a thumb). */
export const stripPrimary =
  "btn-chunky relative inline-flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-[var(--r-button)] bg-accent px-6 text-[16px] font-extrabold text-white hover:bg-accent-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--strip)] disabled:opacity-70";

/** The strip's quiet second choice: plain underlined words, never a second button. */
export const stripSecond = "next-strip__second rounded-[var(--r-control)]";

/**
 * While a strip is docked above the phone tab bar, the shell leaves this much
 * room under the page's last row (and the rating card moves up by it), so
 * nothing ends up behind the strip. The cat's head clears the strip's top
 * edge, hence the few pixels more.
 */
function useDockSpace(el: React.RefObject<HTMLElement | null>, dock: boolean) {
  useEffect(() => {
    const node = el.current;
    if (!dock || !node) return;
    const root = document.documentElement;
    const set = () => {
      if (getComputedStyle(node).position === "fixed") root.style.setProperty("--next-dock-space", `${Math.ceil(node.getBoundingClientRect().height) + 20}px`);
      else root.style.removeProperty("--next-dock-space");
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(node);
    window.addEventListener("resize", set);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", set);
      root.style.removeProperty("--next-dock-space");
    };
  }, [el, dock]);
}

/** A short note in the cat's hand with an arrow drawn to the button ("start here"). */
function HandNote({ children }: { children: ReactNode }) {
  return (
    <p className={cn("hand-note", hand.variable)}>
      <span>{children}</span>
      <svg viewBox="0 0 52 26" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 19c7-9 22-15 43-9" />
        <path d="M36 3l11 7-9 9" />
      </svg>
    </p>
  );
}

/**
 * The cat's strip: what to do next on this screen, in one place. The cat (its
 * pose follows the step), one sentence with the thing to study marked in
 * highlighter, how long it takes, the screen's one raised purple button, and
 * at most one quiet second choice. See design.css (.next-strip) for how it
 * joins a scene band and docks above the phone tab bar.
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
  note,
  joined = false,
  dock = false,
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
  /** A handwritten note pointing at the button: first steps only. */
  note?: string | null;
  /** It hangs under a scene band (`scene-band--joined`). */
  joined?: boolean;
  /** On a phone it docks above the tab bar. */
  dock?: boolean;
  /** The sentence is an error to announce. */
  alert?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDockSpace(ref, dock);
  const [before, marked, after] = splitAtPhrase(title, mark);
  return (
    <div ref={ref} role={alert ? "alert" : undefined} className={cn("next-strip", joined && "next-strip--joined", dock && "next-strip--dock", className)} data-testid="next-strip">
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
          {note && <HandNote>{note}</HandNote>}
          <div className="next-strip__buttons">
            <button type="button" disabled={busy} onClick={onCta} className={stripPrimary}>
              {busy ? <Loader2 className="size-4 shrink-0 animate-spin" /> : icon === "play" ? <Play className="size-4 shrink-0" fill="currentColor" /> : null}
              <span className="min-w-0 truncate">{cta}</span>
            </button>
            {second}
          </div>
        </div>
      </div>
    </div>
  );
}
