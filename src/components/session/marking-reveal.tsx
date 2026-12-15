"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, RotateCcw, Target } from "lucide-react";
import type { MarkedPoint, PartMarking } from "@/types";
import {
  answerPieces,
  evidenceSpans,
  plusLabel,
  revealStepMs,
  revealSteps,
  scoreAfter,
  type AnswerSegment,
} from "@/lib/mark-evidence";
import { MAX_RECOVERY_ATTEMPTS, attemptsLeft, firstTryScore, missedMarks, recoveredMarks } from "@/lib/mark-recovery";
import { hasRichContent } from "@/lib/rich-answer";
import { markLabel } from "@/lib/mark-display";
import { MathText } from "@/components/ui/markdown-text";
import { RichAnswerField } from "@/components/ui/rich-answer-field";
import { PlayPrimary, playLink, playQuiet } from "@/components/session/play-ui";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/marking";
import { cn } from "@/lib/utils";
import "./marking-reveal.css";

/**
 * The animated marking: a written answer comes back marked and the student
 * watches where each mark came from. Their answer stays on screen; the words
 * that earned a mark light up with a "+1" that flies to the score; what is
 * missing gets an amber line; the score counts up; then "Recover your last
 * mark" is offered (lib/mark-recovery.ts).
 *
 * About half a second a mark, about three seconds at most, skipped with a
 * tap. Under prefers-reduced-motion, and for a marking restored from a saved
 * draft, everything is simply there. No sound.
 *
 * Shared by the long-answer question and worksheet parts.
 */

/** A marking to play in: `before` is what each point already had (a recovery re-mark). */
export interface MarkReveal {
  before?: number[];
}

const START_MS = 350;

const reducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Whether a short answer is shown with its highlights in place of its box:
 * plain text (maths, tables and figures keep their own view) in which the
 * marker's evidence was found.
 */
export function showsHighlights(answer: string, marking: PartMarking): boolean {
  return answer.trim() !== "" && !hasRichContent(answer) && evidenceSpans(answer, marking.points).length > 0;
}

/** A "+1" leaves the words that earned it and lands on the score. Decoration only. */
function flyMark(from: Element, to: Element, label: string, ms: number) {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ghost = document.createElement("span");
  if (typeof ghost.animate !== "function" || a.width === 0 || b.width === 0) return;
  ghost.className = "mark-chip mark-fly";
  ghost.textContent = label;
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.left = `${a.left}px`;
  ghost.style.top = `${a.top}px`;
  document.body.appendChild(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const flight = ghost.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 16}px) scale(1.15)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, opacity: 0.15 },
    ],
    { duration: ms, easing: "cubic-bezier(0.45, 0, 0.25, 1)" },
  );
  flight.onfinish = flight.oncancel = () => ghost.remove();
}

export interface RevealState {
  pieces: AnswerSegment[];
  /** Whether any words of the answer are highlighted. */
  highlighted: boolean;
  /** The score on show. */
  score: number;
  /** Still playing. */
  playing: boolean;
  /** A point's words are lit and its "+1" is out. */
  lit: (point: number) => boolean;
  /** A point's row is on show. */
  rowShown: (point: number) => boolean;
  /** What a point still needs is on show. */
  needShown: (point: number) => boolean;
  /** Tap to see it all now. */
  skip: () => void;
}

/**
 * Plays a marking in, step by step, inside `root` (the element that holds the
 * answer, the list and the score: a mark flies between them). `reveal` null
 * (a restored marking) or reduced motion: the end state from the first
 * render. Mount it again (a `key`) for a new marking. `highlight` false: the
 * answer is shown some other
 * way (maths, a table), so no words are lit and the marks fly from the list.
 * `play` false: this marking has been played in already (the part was left
 * and come back to), so it is shown as it ended.
 */
export function useMarkingReveal(
  root: React.RefObject<HTMLElement | null>,
  answer: string,
  marking: PartMarking,
  reveal: MarkReveal | null | undefined,
  { highlight = true, play = true }: { highlight?: boolean; play?: boolean } = {},
): RevealState {
  const spans = useMemo(() => (highlight ? evidenceSpans(answer, marking.points) : []), [answer, marking.points, highlight]);
  const pieces = useMemo(() => answerPieces(answer, spans), [answer, spans]);
  const steps = useMemo(() => revealSteps(marking.points, spans, reveal?.before), [marking.points, spans, reveal]);
  const [animate] = useState(() => !!reveal && play && !reducedMotion());
  // `shown`: steps started. `landed`: steps whose mark has reached the score.
  const [at, setAt] = useState(() => ({ shown: animate ? 0 : steps.length, landed: animate ? 0 : steps.length }));
  const stepMs = revealStepMs(steps.length);
  const flightMs = Math.round(stepMs * 0.7);
  const shown = Math.min(at.shown, steps.length);
  const landed = Math.min(at.landed, steps.length);

  useEffect(() => {
    if (landed >= steps.length) return;
    if (landed < shown) {
      // The mark is in the air (or the amber line has just come in): a beat, then it counts.
      const id = window.setTimeout(() => setAt((s) => ({ ...s, landed: s.shown })), flightMs);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => setAt((s) => ({ ...s, shown: s.shown + 1 })), shown === 0 ? START_MS : stepMs - flightMs);
    return () => window.clearTimeout(id);
  }, [shown, landed, steps.length, stepMs, flightMs]);

  // The mark in the air: from its chip in the answer (or its row in the list) to the score.
  useEffect(() => {
    if (!animate || shown === 0 || landed >= shown) return;
    const step = steps[shown - 1];
    const el = root.current;
    if (step.kind !== "earned" || !el) return;
    const from = el.querySelector(`[data-mark-chip="${step.point}"]`) ?? el.querySelector(`[data-mark-row="${step.point}"]`);
    const to = el.querySelector("[data-mark-score]");
    if (from && to) flyMark(from, to, plusLabel(step.marks), flightMs);
  }, [root, animate, shown, landed, steps, flightMs]);

  const pending = steps.slice(shown);
  const start = reveal?.before ? reveal.before.reduce((n, m) => n + m, 0) : 0;
  const playing = landed < steps.length;
  return {
    pieces,
    highlighted: spans.length > 0,
    score: playing ? scoreAfter(steps, landed, start) : marking.achievedPoints,
    playing,
    lit: (point) => marking.points[point]?.achievedPoints > 0 && !pending.some((s) => s.kind === "earned" && s.point === point),
    rowShown: (point) => !steps.some((s) => s.point === point) || steps.slice(0, shown).some((s) => s.point === point),
    needShown: (point) => !pending.some((s) => s.kind === "missing" && s.point === point),
    skip: () => setAt({ shown: steps.length, landed: steps.length }),
  };
}

/** "+1" beside the words that earned it: a tick and the marks, so green is not the only signal. */
function MarkChip({ index, point, on }: { index: number; point: MarkedPoint; on: boolean }) {
  const { t } = useI18n();
  return (
    <span data-mark-chip={index} data-on={on} className="mark-chip" aria-hidden={!on}>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {plusLabel(point.achievedPoints)}
      {(point.recovered ?? 0) > 0 && <span className="ml-1 font-bold">{t("marking.recoveredTag")}</span>}
    </span>
  );
}

/** The student's answer as they wrote it, with the words that earned each mark lit up as the reveal reaches them. */
export function MarkedAnswer({ reveal, points, className, ...rest }: { reveal: RevealState; points: MarkedPoint[]; className?: string } & React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("whitespace-pre-wrap", className)} {...rest}>
      {reveal.pieces.map((s, i) =>
        s.point === null ? (
          <span key={i}>{s.text}</span>
        ) : (
          <span key={i}>
            <mark className="mark-ev" data-lit={reveal.lit(s.point)}>
              {s.text}
            </mark>
            <MarkChip index={s.point} point={points[s.point]} on={reveal.lit(s.point)} />
          </span>
        ),
      )}
    </p>
  );
}

/** The score that counts up: it bumps as each mark lands. Screen readers get the final score once. */
export function RevealScore({ reveal, marking }: { reveal: RevealState; marking: PartMarking }) {
  return (
    <>
      <span data-mark-score key={reveal.score} className={cn("inline-block", reveal.playing && reveal.score > 0 && "life-pop")} aria-hidden>
        {markLabel(reveal.score, marking.totalPoints)}
      </span>
      <span className="sr-only">{markLabel(marking.achievedPoints, marking.totalPoints)}</span>
    </>
  );
}

/** What each missed point still needs, in amber with an icon: the goal of a recovery, never the model answer. */
export function MissingHints({ marking, shown = () => true, className }: { marking: PartMarking; shown?: (point: number) => boolean; className?: string }) {
  const { t } = useI18n();
  const rows = marking.points.map((p, i) => ({ p, i })).filter(({ p }) => p.achievedPoints < p.point && (p.missing ?? "").trim() !== "");
  if (rows.length === 0) return null;
  return (
    <section className={className} data-testid="mark-needed">
      <p className="mark-step text-small font-extrabold text-foreground" data-shown={rows.some(({ i }) => shown(i))}>
        {t("marking.stillNeeded")}
      </p>
      <ul className="mt-2 space-y-2">
        {rows.map(({ p, i }) => (
          <li key={i} className="mark-need mark-step" data-shown={shown(i)}>
            <span className="mark-need-icon">
              <Target className="size-3.5" strokeWidth={3} aria-hidden />
            </span>
            <span className="min-w-0 flex-1 pt-px text-ui">
              <MathText text={p.missing ?? ""} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "1 try left" is only said once a try has been used. */
function TriesLeft({ marking }: { marking: PartMarking }) {
  const { t } = useI18n();
  const left = attemptsLeft(marking);
  if (left >= MAX_RECOVERY_ATTEMPTS || left <= 0) return null;
  return <span className="text-small font-semibold text-muted-foreground">{left === 1 ? t("marking.tryOne") : t("marking.tries").replace("{n}", String(left))}</span>;
}

/** "Recover your last mark" / "Recover 2 marks", and the way out: "Show the answer" (which ends the offer). */
export function RecoveryOffer({ marking, onRecover, onShowAnswer, primary = false, className }: { marking: PartMarking; onRecover: () => void; onShowAnswer: () => void; primary?: boolean; className?: string }) {
  const { t } = useI18n();
  const missed = missedMarks(marking);
  const label = (
    <>
      <RotateCcw className="size-4" strokeWidth={2.75} aria-hidden />
      {missed <= 1 ? t("marking.recoverOne") : t("marking.recoverMany").replace("{n}", String(missed))}
    </>
  );
  return (
    <div className={cn("life-rise flex flex-col gap-x-5 gap-y-1.5 sm:flex-row sm:items-center", className)} data-testid="mark-recover">
      {primary ? (
        <PlayPrimary onClick={onRecover} className="gap-2">
          {label}
        </PlayPrimary>
      ) : (
        <button type="button" onClick={onRecover} className={playQuiet}>
          {label}
        </button>
      )}
      <div className="flex items-center justify-center gap-4 sm:justify-start">
        <button type="button" onClick={onShowAnswer} className={playLink}>
          {t("marking.showAnswer")}
        </button>
        <TriesLeft marking={marking} />
      </div>
    </div>
  );
}

/**
 * The recovery itself: the student's own answer open for editing again, what
 * is still needed above it as the goal, "Mark it again". Nothing is changed
 * until the new answer comes back marked; Cancel uses no try.
 */
export function RecoveryEditor({
  answer,
  marking,
  busy,
  onSubmit,
  onCancel,
  rows = 4,
  media = true,
  primary = false,
}: {
  answer: string;
  marking: PartMarking;
  busy: boolean;
  onSubmit: (answer: string) => void;
  onCancel: () => void;
  rows?: number;
  media?: boolean;
  primary?: boolean;
}) {
  const { t } = useI18n();
  const [text, setText] = useState(answer);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  const unchanged = text.trim() === answer.trim();
  const submit = (
    <>
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {t(busy ? "marking.remarking" : "marking.remark")}
    </>
  );
  return (
    <div className="life-rise space-y-3" data-testid="mark-recovery-editor">
      <MissingHints marking={marking} />
      <p className="text-small font-semibold text-muted-foreground">{t("marking.goal")}</p>
      <RichAnswerField
        textareaRef={box}
        value={text}
        onChange={setText}
        disabled={busy}
        rows={rows}
        media={media}
        className="w-full resize-none rounded-[20px] bg-muted px-4 py-3.5 text-[16px] leading-relaxed text-foreground ring-inset transition-[background-color,box-shadow] duration-150 focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent motion-reduce:transition-none"
      />
      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-center gap-4 sm:justify-start">
          <button type="button" onClick={onCancel} disabled={busy} className={playLink}>
            {t("marking.cancel")}
          </button>
          <TriesLeft marking={marking} />
        </div>
        {primary ? (
          <PlayPrimary disabled={busy || unchanged || !text.trim()} onClick={() => onSubmit(text)} className="gap-2">
            {submit}
          </PlayPrimary>
        ) : (
          <button type="button" disabled={busy || unchanged || !text.trim()} onClick={() => onSubmit(text)} className={playQuiet}>
            {submit}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * What a recovery did, once its marking has played in: "Mark recovered" (or
 * that nothing new was earned), and always the first try beside what was won
 * back, so a recovered mark never reads as a first-try one.
 */
export function RecoveryResult({ marking, reveal, shown = true, className }: { marking: PartMarking; reveal?: MarkReveal | null; shown?: boolean; className?: string }) {
  const { t } = useI18n();
  const recovered = recoveredMarks(marking);
  const attempts = marking.recovery?.attempts ?? 0;
  if (attempts === 0) return null;
  const before = reveal?.before?.reduce((n, m) => n + m, 0);
  const gained = before === undefined ? null : Math.round((marking.achievedPoints - before) * 100) / 100;
  const spent = attempts >= MAX_RECOVERY_ATTEMPTS && marking.achievedPoints < marking.totalPoints;
  return (
    // Its place is kept while the new marking plays in, so nothing below it jumps.
    <div className={cn("mark-step", className)} data-shown={shown} data-testid="mark-recovered">
      {gained !== null && (
        <p className="text-ui font-extrabold text-foreground">
          {gained > 0 ? (gained === 1 ? t("marking.recoveredOne") : t("marking.recoveredMany").replace("{n}", String(gained))) : t("marking.noNew")}
        </p>
      )}
      {recovered > 0 && (
        <p className="text-small font-semibold tabular-nums text-muted-foreground">
          {t("marking.firstTry").replace("{first}", String(firstTryScore(marking))).replace("{total}", String(marking.totalPoints)).replace("{n}", String(recovered))}
        </p>
      )}
      {spent && gained !== null && <p className="text-small font-semibold text-muted-foreground">{t("marking.fullAnswer")}</p>}
    </div>
  );
}

/** While the marking plays in: tap anywhere on it, or this, to see it all now. */
export function SkipReveal({ reveal, className }: { reveal: RevealState; className?: string }) {
  const { t } = useI18n();
  if (!reveal.playing) return null;
  return (
    <button type="button" onClick={reveal.skip} className={cn(playLink, "text-muted-foreground", className)} data-testid="mark-skip">
      {t("marking.showAll")}
    </button>
  );
}
