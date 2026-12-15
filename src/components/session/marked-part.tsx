"use client";

import { useEffect, useRef, useState } from "react";
import { Target } from "lucide-react";
import type { PartMarking } from "@/types";
import { MARK_STYLE, markLabel, markTone } from "@/lib/mark-display";
import { recoveryOpen } from "@/lib/mark-recovery";
import { MarkdownText, MathText } from "@/components/ui/markdown-text";
import { MarkIcon, playLink } from "@/components/session/play-ui";
import {
  MarkedAnswer,
  RecoveryEditor,
  RecoveryOffer,
  RecoveryResult,
  RevealScore,
  SkipReveal,
  useMarkingReveal,
  type MarkReveal,
} from "@/components/session/marking-reveal";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/session";
import "@/lib/i18n/purpose";
import { cn } from "@/lib/utils";

/**
 * A worksheet part once it is marked (redesign): the mark scheme as lines
 * under the answer, a tick or a cross per mark.
 *
 * A marking that has just come back is played in (marking-reveal.tsx): with
 * evidence from the marker the answer is shown with the words that earned
 * each mark lit up; without it (an older server) the lines simply come in one
 * by one, as today's feedback. While a missed mark can be won back
 * (lib/mark-recovery.ts) a missed point shows only what is still needed, not
 * the point itself; "Recover your last mark" opens the answer for editing.
 */
export function MarkedPart({
  answer,
  marking,
  reveal = null,
  played = true,
  highlighted = false,
  rows = 2,
  media = true,
  onPlayed,
  onRecover,
  onRetrying,
  onShowAnswer,
  onWhy,
}: {
  answer: string;
  marking: PartMarking;
  /** A marking that came back on this visit. */
  reveal?: MarkReveal | null;
  /** It has been played in already (or is a restored one). */
  played?: boolean;
  /** The answer is shown here, with its highlights, in place of its box. */
  highlighted?: boolean;
  rows?: number;
  media?: boolean;
  onPlayed?: () => void;
  /** Marks the edited answer again; true once the new marking is back. */
  onRecover?: (answer: string) => Promise<boolean>;
  /** The answer is open for editing again (the part's own box steps aside). */
  onRetrying?: (on: boolean) => void;
  /** "Show the answer": ends the recovery offer. */
  onShowAnswer?: () => void;
  onWhy?: () => void;
}) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const r = useMarkingReveal(root, answer, marking, reveal, { highlight: highlighted, play: !played });
  const offer = !!onRecover && recoveryOpen(marking);
  const [retrying, setRetrying] = useState(false);
  const [busy, setBusy] = useState(false);
  const playing = r.playing;
  useEffect(() => {
    if (!playing && !played) onPlayed?.();
    // When the reveal ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  const editing = (on: boolean) => {
    setRetrying(on);
    onRetrying?.(on);
  };
  const retry = async (next: string) => {
    if (!onRecover) return;
    setBusy(true);
    const ok = await onRecover(next);
    setBusy(false);
    if (ok) editing(false);
  };

  if (retrying) {
    return (
      <div className="mt-3">
        <RecoveryEditor answer={answer} marking={marking} busy={busy} onSubmit={retry} onCancel={() => editing(false)} rows={rows} media={media} />
      </div>
    );
  }
  const tone = markTone(marking.achievedPoints, marking.totalPoints);
  return (
    <div ref={root} onClick={playing ? r.skip : undefined}>
      {highlighted && (
        <MarkedAnswer reveal={r} points={marking.points} className="mt-3 rounded-[20px] bg-muted px-4 py-3.5 text-[16px] leading-relaxed text-foreground" data-testid="ws-marked-answer" />
      )}
      <div className="life-rise mt-4" role="status">
        <p className="text-small font-extrabold text-foreground">
          {t("session.markScheme")}
          <span className={cn("ml-2 font-bold tabular-nums", playing ? "text-foreground" : MARK_STYLE[tone].text)}>
            <RevealScore reveal={r} marking={marking} /> {t("session.marks")}
          </span>
          <SkipReveal reveal={r} className="ml-4 min-h-0 text-[13.5px]" />
        </p>
        <ul className="mt-2 space-y-2.5">
          {marking.points.map((point, j) => {
            // 1 of 2 on a point is amber, not a red cross beside marks that were earned.
            const pointTone = markTone(point.achievedPoints, point.point);
            const earned = pointTone === "correct";
            if (offer && !earned) {
              // A mark still to be won back: what is needed, never the point or the marker's comment (they give it away).
              return (
                <li key={j} className="mark-need mark-step" data-shown={r.needShown(j)} data-mark-row={j} data-mark-point={markLabel(point.achievedPoints, point.point)}>
                  <span className="mark-need-icon">
                    <Target className="size-3.5" strokeWidth={3} aria-hidden />
                  </span>
                  <span className="sr-only">{markLabel(point.achievedPoints, point.point)}</span>
                  <span className="min-w-0 flex-1 pt-px text-ui">
                    <span className="font-extrabold">{t("marking.stillNeeded")}: </span>
                    <MathText text={point.missing ?? ""} />
                  </span>
                </li>
              );
            }
            return (
              <li key={j} className="mark-step flex items-start gap-3" data-shown={r.rowShown(j)} data-mark-row={j} data-mark-point={markLabel(point.achievedPoints, point.point)}>
                <MarkIcon tone={pointTone} className="mt-0.5" />
                <span className="sr-only">{markLabel(point.achievedPoints, point.point)}</span>
                <div className="min-w-0 flex-1 text-ui">
                  <MarkdownText text={point.requirements} />
                  {/* Earned points say why too: error carried forward, or a unit to add. */}
                  {point.feedback && (
                    <p className={cn("mt-0.5 text-muted-foreground", earned ? "text-small" : "text-ui")}>
                      <MarkdownText text={point.feedback} />
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {marking.figureNote && <p className="mt-2 text-small font-semibold text-muted-foreground">{marking.figureNote}</p>}
        <RecoveryResult marking={marking} reveal={reveal} shown={!playing} className="mt-3 space-y-0.5" />
        {offer && (
          <div className="mark-step mt-4" data-shown={!playing} inert={playing}>
            <RecoveryOffer marking={marking} onRecover={() => editing(true)} onShowAnswer={() => onShowAnswer?.()} />
          </div>
        )}
        {/* After the full answer: what went wrong with this answer, from the copilot. */}
        {onWhy && !offer && marking.achievedPoints < marking.totalPoints && (
          <button type="button" onClick={onWhy} className={cn(playLink, "mark-step mt-2 min-h-10 text-[13.5px]")} data-shown={!playing} inert={playing} data-testid="ws-why">
            {t("purpose.why")}
          </button>
        )}
      </div>
    </div>
  );
}
