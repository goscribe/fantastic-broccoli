"use client";

import { Mascot } from "@/components/rewards/mascot";
import { useCountUp } from "@/lib/use-count-up";
import { MarkBadge } from "@/components/session/play-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { MARK_STYLE, type MarkTone } from "@/lib/mark-display";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/rewards";
import "@/app/design/design.css";

/**
 * Floating result card shown under an answered question (redesign): the cat cheers a correct answer.
 * An answer earns no points by itself (points are for finished activities and sessions, and fly to the
 * session's counter then), so the card shows points only when a caller passes what the answer earned.
 */
export function FeedbackCard({
  ok,
  tone: toneProp,
  title,
  message,
  primary,
  onPrimary,
  secondary,
  onSecondary,
  xp = 0,
  note,
  aside,
  waiting,
}: {
  ok: boolean;
  /** Part marks: amber, a "some marks" glyph, no points burst. Defaults to ok ? correct : wrong. */
  tone?: MarkTone;
  title: string;
  message?: React.ReactNode;
  primary: string;
  onPrimary: () => void;
  secondary?: string;
  onSecondary?: () => void;
  xp?: number;
  /** One quiet line under the explanation (e.g. "Saved to Mistakes"). */
  note?: React.ReactNode;
  /** A quiet text action beside the button (e.g. "Why?"), not a second button. */
  aside?: { label: string; onClick: () => void };
  /** The next item is still being written: a calm status line (spinner, label, hint) takes the button's place until it lands. */
  waiting?: { label: string; hint?: string };
}) {
  const { t } = useI18n();
  const tone: MarkTone = toneProp ?? (ok ? "correct" : "wrong");
  const xpShown = useCountUp(ok ? xp : 0, 600);
  return (
    <div className="relative pb-2 pt-3">
      {/* No panel: the result sits on the page under the answers. The badge and title say right/wrong, the cat reacts, and the one button stays purple. */}
      <div className={cn("relative pt-1", ok ? "design-bounce" : "life-rise")}>
        <Mascot
          pose={ok ? "cheer" : "think"}
          className={cn("pointer-events-none absolute right-0 top-0 h-[58px] sm:h-[76px]", ok && "cat-cheer")}
        />
        <div className="relative flex items-center gap-3 pr-16 sm:pr-20">
          <MarkBadge ok={ok} tone={tone} />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("text-[20px] font-extrabold", MARK_STYLE[tone].text)}>{title}</span>
            {ok && xp > 0 && (
              <span className="text-small font-extrabold tabular-nums text-emerald-800/80">{t("rewards.plusPts").replace("{n}", String(xpShown))}</span>
            )}
          </div>
        </div>
        {message && <div className="relative mt-3.5 text-ui text-foreground/80 sm:pr-24">{message}</div>}
        {note && <p className="relative mt-2 text-caption font-bold text-rose-800">{note}</p>}
        <div className="relative mt-4 flex items-center gap-2.5">
          {secondary && onSecondary && (
            <Button variant="ghost" size="sm" onClick={onSecondary} className="h-12 flex-1 rounded-[var(--r-button)] bg-muted sm:flex-none">
              {secondary}
            </Button>
          )}
          {waiting ? (
            <div role="status" aria-live="polite" data-testid="feedback-waiting" className="flex min-h-12 flex-1 items-center gap-3 rounded-[var(--r-button)] bg-muted px-4 py-2.5">
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-accent motion-reduce:animate-none" aria-hidden />
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-foreground">{waiting.label}</p>
                {waiting.hint && <p className="text-caption font-semibold text-muted-foreground">{waiting.hint}</p>}
              </div>
            </div>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={onPrimary}
              className="btn-chunky rounded-[var(--r-button)] h-12 flex-1 text-[16px] font-extrabold sm:min-w-[200px] sm:flex-none"
            >
              {primary}
            </Button>
          )}
          {aside && (
            <button
              type="button"
              onClick={aside.onClick}
              className="inline-flex min-h-11 shrink-0 items-center px-2 text-[14px] font-bold text-muted-foreground underline decoration-border-strong underline-offset-4 hover:text-foreground hover:decoration-foreground"
            >
              {aside.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
