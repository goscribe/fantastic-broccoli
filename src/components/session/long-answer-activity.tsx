"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Loader2, Pause, Play, Timer } from "lucide-react";
import type { PartMarking, WorksheetContent, WritingBrief } from "@/types";
import { markWorksheetAnswer } from "@/lib/api/study";
import { restoredDraft, useActivityDraft } from "@/lib/use-activity-draft";
import { toast } from "@/lib/toast";
import { MarkdownText, MathText } from "@/components/ui/markdown-text";
import { RichAnswerField } from "@/components/ui/rich-answer-field";
import { hasAnswerBlocks } from "@/lib/rich-answer";
import { MarkIcon, PlayPrimary, playLink } from "@/components/session/play-ui";
import { markLabel, markTone } from "@/lib/mark-display";
import { wordCount } from "@/components/session/paper-parts";
import { aimWords, answerSegments, groupPoints, needsReview, promptParts } from "@/lib/long-answer";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/long-answer";
import "@/lib/i18n/written-work";
import "@/lib/i18n/language";
import { accentKeys, insertAtCaret } from "@/lib/language-answer";
import {
  formatClock,
  lengthBand,
  pauseTimer,
  remainingSeconds,
  restoreTimer,
  startTimer,
  timerPhase,
  timingOnSubmit,
  type WritingTimer,
} from "@/lib/writing-timer";
import { cn } from "@/lib/utils";
import { VoiceAnswerButton } from "@/components/session/voice-scribe";

type Marker = typeof markWorksheetAnswer;

interface LongAnswerActivityProps {
  activityId: string;
  content: WorksheetContent;
  draft?: Record<string, unknown>;
  estimatedMinutes?: number;
  onComplete: () => void;
  /** Design previews pass a stand-in marker; the session uses the server's. */
  mark?: Marker;
}

interface LongAnswerDraft {
  answer: string;
  marking: PartMarking | null;
  /** Timed pieces: the timer, and how it went once submitted. */
  timer?: WritingTimer;
  timing?: SubmittedTiming | null;
}

type SubmittedTiming = NonNullable<ReturnType<typeof timingOnSubmit>>;

/**
 * A long-answer question: the command term and marks up top ("Explain … [6]"),
 * a roomy writing area with a word count, "Submit for marking", then the
 * marked answer — the words that earned each mark highlighted, the points hit
 * and missed, and the model answer behind a disclosure. One question, so no
 * card around it; purple only on the main button.
 *
 * Timed pieces (`timeLimitMinutes`: timed writing in a language, timed essay
 * practice) add a timer the student starts and may pause; at zero it says
 * "Time's up — finish your sentence and submit" and locks nothing. Timed
 * writing also shows the suggested length, an accent row for the language,
 * and the marker's corrections; the piece is kept on the subject page.
 */
export function LongAnswerActivity({ activityId, content, draft, estimatedMinutes, onComplete, mark = markWorksheetAnswer }: LongAnswerActivityProps) {
  const { t } = useI18n();
  const step = content.steps[0];
  const part = step.parts[0];
  const marks = part.marks ?? part.markScheme?.totalPoints ?? 1;
  const restored = restoredDraft(activityId, draft) as Partial<LongAnswerDraft> | undefined;
  const [answer, setAnswer] = useState(restored?.answer ?? "");
  const [marking, setMarking] = useState<PartMarking | null>(restored?.marking ?? null);
  const [inFlight, setInFlight] = useState(false);
  /** Skipped: the model answer is shown before moving on (skipping costs nothing). */
  const [skipped, setSkipped] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const timedMinutes = content.timeLimitMinutes && content.timeLimitMinutes > 0 ? content.timeLimitMinutes : 0;
  const writing: WritingBrief | undefined = content.format === "timed_writing" ? (content.writing ?? {}) : undefined;
  const [timer, setTimer] = useState<WritingTimer>(() => restoreTimer(restored?.timer, timedMinutes || 1));
  const [timing, setTiming] = useState<SubmittedTiming | null>(restored?.timing ?? null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (timer.runningSince === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timer.runningSince]);
  useActivityDraft(activityId, timedMinutes ? { answer, marking, timer, timing } : { answer, marking });
  const keys = writing ? accentKeys(writing.language ?? content.targetLanguage, content.accents) : [];
  const typeAccent = (letter: string) => {
    const el = box.current;
    if (!el) return;
    const next = insertAtCaret(answer, el.selectionStart, el.selectionEnd, letter);
    setAnswer(next.value);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  };

  useEffect(() => {
    if (marking || typeof window === "undefined" || !window.matchMedia("(pointer: fine)").matches) return;
    box.current?.focus({ preventScroll: true });
    // Once, when the question opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const words = wordCount(answer);
  const { term, rest } = promptParts(part);
  const minutes = estimatedMinutes && estimatedMinutes > 0 ? estimatedMinutes : marks + 2;

  const submit = async () => {
    setInFlight(true);
    const at = Date.now();
    const submitted = timedMinutes ? timingOnSubmit(timer, at) : undefined;
    try {
      const result = await mark({ activityId, stepIndex: 0, partIndex: 0, answer, ...(submitted ? { timing: submitted } : {}) });
      setTimer((x) => pauseTimer(x, at));
      setTiming(submitted ?? null);
      setMarking(result);
    } catch {
      toast.error(t("laq.markingFailed"), { id: "laq-marking-failed" });
    } finally {
      setInFlight(false);
    }
  };

  return (
    <div className="space-y-5 pb-2">
      <p data-scroll-line className="text-small font-semibold tabular-nums text-muted-foreground">
        {writing
          ? (writing.minWords && writing.maxWords ? t("writing.eyebrow") : t("writing.eyebrowNoLength"))
              .replace("{min}", String(timedMinutes || minutes))
              .replace("{lo}", String(writing.minWords ?? ""))
              .replace("{hi}", String(writing.maxWords ?? ""))
          : timedMinutes
            ? t("writing.timedEssay").replace("{m}", String(marks)).replace("{min}", String(timedMinutes))
            : t("laq.eyebrow").replace("{m}", String(marks)).replace("{min}", String(minutes))}
      </p>

      {step.intro && (
        <div className="text-read text-foreground">
          <MarkdownText text={step.intro} />
        </div>
      )}

      {writing ? (
        // A writing task: the prompt, then its bullet points as a list.
        <div className="text-[19px] font-semibold leading-[1.4] text-foreground sm:text-[21px] [&_ul]:mt-2 [&_ul]:text-[17px] [&_ul]:font-medium" data-testid="laq-prompt">
          <MarkdownText text={part.prompt} />
        </div>
      ) : (
        <h2 className="text-[20px] font-semibold leading-[1.35] text-foreground sm:text-[22px]" data-testid="laq-prompt">
          {term && <span className="font-extrabold">{term}</span>}
          <MathText text={rest} />
          <span className="ml-1.5 whitespace-nowrap font-extrabold tabular-nums text-muted-foreground">[{marks}]</span>
        </h2>
      )}

      {skipped && !marking ? (
        <div className="life-rise space-y-4" data-testid="laq-skipped">
          <p className="text-small font-semibold text-muted-foreground">{t("written.skippedModel")}</p>
          <div className="text-read text-foreground" data-testid="laq-model">
            <MarkdownText text={part.answer ?? ""} />
          </div>
          <div className="flex sm:justify-end">
            <PlayPrimary onClick={onComplete}>
              {t("laq.continue")}
              <ArrowRight className="ml-1.5 size-4" />
            </PlayPrimary>
          </div>
        </div>
      ) : !marking ? (
        <>
          {timedMinutes > 0 && (
            <TimerBar
              timer={timer}
              now={now}
              minutes={timedMinutes}
              onStart={() => {
                const at = Date.now();
                setNow(at);
                setTimer((x) => startTimer(x, at));
                box.current?.focus({ preventScroll: true });
              }}
              onPause={() => {
                const at = Date.now();
                setNow(at);
                setTimer((x) => pauseTimer(x, at));
              }}
            />
          )}
          <div data-dictation-label={part.label} data-dictation-prompt={part.prompt}>
            <p className="sr-only">{t("laq.yourAnswer")}</p>
            {/* The rich answer box (maths, tables, figures): it grows with the answer; its hidden textarea is the one the voice scribe fills. */}
            <div>
              <RichAnswerField
                textareaRef={box}
                value={answer}
                disabled={inFlight}
                onChange={setAnswer}
                placeholder={t(writing ? "writing.placeholder" : "laq.placeholder")}
                rows={8}
                className="block !min-h-[220px] w-full rounded-[20px] bg-muted px-5 py-4 text-[17px] leading-[1.65] text-foreground ring-inset transition-[background-color,box-shadow] duration-150 focus:bg-card focus:outline-none focus:ring-2 focus:ring-[var(--border-strong)] motion-reduce:transition-none sm:text-[18px]"
              />
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[13.5px] font-semibold tabular-nums text-muted-foreground" aria-live="polite">
              <span data-testid="laq-words">{t(words === 1 ? "laq.word" : "laq.words").replace("{n}", String(words))}</span>
              <span aria-hidden>·</span>
              {writing?.minWords && writing.maxWords ? (
                <span className={cn(lengthBand(words, writing.minWords, writing.maxWords) === "in" && "text-emerald-700 dark:text-emerald-400")}>
                  {t("writing.aim").replace("{lo}", String(writing.minWords)).replace("{hi}", String(writing.maxWords))}
                </span>
              ) : (
                <span>{t("laq.aim").replace("{n}", String(aimWords(marks)))}</span>
              )}
              {/* The mic, right under the box it writes into. */}
              <VoiceAnswerButton className="ml-auto" />
            </p>
            {keys.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5" aria-label={t("conj.accents")}>
                {keys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => typeAccent(k)}
                    disabled={inFlight}
                    className="grid h-9 min-w-9 place-items-center rounded-[10px] border border-border bg-card px-2 text-[16px] font-semibold text-foreground hover:bg-muted"
                    aria-label={`Type ${k}`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={() => (part.answer ? setSkipped(true) : onComplete())} disabled={inFlight} className={cn(playLink, "justify-center text-muted-foreground")}>
              {t("laq.skip")}
            </button>
            <PlayPrimary disabled={!answer.trim() || inFlight} onClick={submit}>
              {inFlight ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  {t("laq.marking")}
                </>
              ) : (
                t("laq.submit")
              )}
            </PlayPrimary>
          </div>
        </>
      ) : (
        <LongAnswerMarked answer={answer} marking={marking} modelAnswer={part.answer} onContinue={onComplete} timing={timing} kept={timedMinutes > 0} />
      )}
    </div>
  );
}

/**
 * The timer: Start (it never starts on its own), the time left with Pause /
 * Resume, and at zero a gentle line — the box stays open and nothing is lost.
 */
function TimerBar({ timer, now, minutes, onStart, onPause }: { timer: WritingTimer; now: number; minutes: number; onStart: () => void; onPause: () => void }) {
  const { t } = useI18n();
  const phase = timerPhase(timer, now);
  const left = remainingSeconds(timer, now);
  if (phase === "ready") {
    return (
      <button
        type="button"
        onClick={onStart}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-[16px] border-2 border-dashed border-border-strong text-ui font-bold text-foreground hover:bg-muted sm:w-auto sm:px-5"
        data-testid="writing-start"
      >
        <Timer className="size-[18px]" aria-hidden />
        {t("writing.start").replace("{min}", String(minutes))}
      </button>
    );
  }
  if (phase === "up") {
    return (
      <div role="status" className="flex items-center gap-3 rounded-[16px] bg-amber-50 px-4 py-3 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100" data-testid="writing-timesup">
        <Timer className="size-5 shrink-0" aria-hidden />
        <p className="text-ui font-semibold">{t("writing.timesUp")}</p>
      </div>
    );
  }
  const low = left <= 60;
  return (
    <div className="flex items-center justify-between gap-3 rounded-[16px] bg-muted px-4 py-2.5" data-testid="writing-timer">
      <p className="flex items-baseline gap-2">
        <Timer className="size-[18px] self-center text-muted-foreground" aria-hidden />
        <span className={cn("text-[26px] font-extrabold leading-none tabular-nums", low ? "text-amber-700 dark:text-amber-400" : "text-foreground")} role="timer" aria-label={`${formatClock(left)} ${t("writing.left")}`}>
          {formatClock(left)}
        </span>
        <span className="text-small font-semibold text-muted-foreground">{phase === "paused" ? t("writing.paused") : t("writing.left")}</span>
      </p>
      <button
        type="button"
        onClick={phase === "paused" ? onStart : onPause}
        className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-card px-3.5 text-small font-bold text-foreground shadow-sm hover:bg-background"
      >
        {phase === "paused" ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        {phase === "paused" ? t("writing.resume") : t("writing.pause")}
      </button>
    </div>
  );
}

export function LongAnswerMarked({ answer, marking, modelAnswer, onContinue, timing, kept }: { answer: string; marking: PartMarking; modelAnswer?: string; onContinue: () => void; timing?: SubmittedTiming | null; kept?: boolean }) {
  const { t } = useI18n();
  const { hit, missed } = groupPoints(marking);
  const segments = answerSegments(answer, marking.points);
  const review = needsReview(marking);
  return (
    <div className="life-rise space-y-6" role="status">
      <div>
        <p className="text-[28px] font-extrabold leading-none tabular-nums text-foreground" data-testid="laq-score" data-score-tone={markTone(marking.achievedPoints, marking.totalPoints)}>
          {markLabel(marking.achievedPoints, marking.totalPoints)}
          <span className="ml-2 text-[16px] font-bold text-muted-foreground">{t("laq.marks")}</span>
        </p>
        {marking.summary && <p className="mt-2.5 text-read text-foreground">{marking.summary}</p>}
        {review && <p className="mt-1.5 text-small font-semibold text-muted-foreground">{t("laq.addedToMistakes")}</p>}
        {timing && (
          <p className="mt-1.5 text-small font-semibold tabular-nums text-muted-foreground" data-testid="writing-timing">
            {timing.finishedOnTime
              ? t("writing.onTime").replace("{t}", formatClock(timing.elapsedSeconds))
              : t("writing.overTime").replace("{t}", formatClock(timing.elapsedSeconds)).replace("{over}", formatClock(timing.elapsedSeconds - timing.limitSeconds))}
          </p>
        )}
        {kept && <p className="mt-1 text-small font-semibold text-muted-foreground">{t("writing.kept")}</p>}
      </div>

      {marking.corrections && marking.corrections.length > 0 && (
        // A few specific corrections, not a wall of text: what you wrote, struck through, and the fix.
        <section data-testid="writing-corrections">
          <p className="text-small font-extrabold text-foreground">
            {t("writing.corrections")} <span className="font-bold tabular-nums text-muted-foreground">{marking.corrections.length}</span>
          </p>
          <ul className="mt-2.5 space-y-2.5">
            {marking.corrections.map((c, i) => (
              <li key={i} className="rounded-[14px] bg-muted px-4 py-3">
                <p className="text-[16px] leading-snug">
                  <s className="text-rose-700 decoration-rose-400 dark:text-rose-300">{c.original}</s>
                  <span className="mx-2 text-muted-foreground" aria-hidden>→</span>
                  <span className="font-bold text-emerald-800 dark:text-emerald-300">{c.corrected}</span>
                </p>
                {c.note && <p className="mt-1 text-small text-muted-foreground">{c.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div>
        <p className="text-small font-extrabold text-foreground">{t("laq.yourAnswer")}</p>
        {hasAnswerBlocks(answer) ? (
          // Tables and figures show as they were written; the quotes that earned marks are listed under each point.
          <div className="mt-2 text-[17px] leading-[1.65] text-foreground sm:text-[18px]" data-testid="laq-answer">
            <MarkdownText text={answer} />
          </div>
        ) : (
        <p className="mt-2 whitespace-pre-wrap text-[17px] leading-[1.65] text-foreground sm:text-[18px]">
          {segments.map((s, i) =>
            s.point === null ? (
              <span key={i}>{s.text}</span>
            ) : (
              <mark key={i} className="rounded-[4px] bg-emerald-100 px-0.5 text-emerald-950 dark:bg-emerald-900/50 dark:text-emerald-50">
                {s.text}
              </mark>
            ),
          )}
        </p>
        )}
        {marking.figureNote && <p className="mt-2 text-small font-semibold text-muted-foreground">{marking.figureNote}</p>}
      </div>

      {hit.length > 0 && (
        <section>
          <p className="text-small font-extrabold text-foreground">
            {t("laq.earned")} <span className="font-bold tabular-nums text-muted-foreground">{hit.length}</span>
          </p>
          <ul className="mt-2.5 space-y-3">
            {hit.map((p, i) => (
              <li key={i} className="flex items-start gap-3">
                <MarkIcon tone="correct" className="mt-0.5" />
                <div className="min-w-0 flex-1 text-ui">
                  <MarkdownText text={p.requirements} />
                  {p.quote && <p className="mt-1 text-ui italic text-muted-foreground">“{p.quote}”</p>}
                </div>
                <span className="shrink-0 text-small font-bold tabular-nums text-muted-foreground">{markLabel(p.achievedPoints, p.point)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {missed.length > 0 && (
        <section>
          <p className="text-small font-extrabold text-foreground">
            {t("laq.missed")} <span className="font-bold tabular-nums text-muted-foreground">{missed.length}</span>
          </p>
          <ul className="mt-2.5 space-y-3">
            {missed.map((p, i) => (
              <li key={i} className="flex items-start gap-3">
                {/* Part of a point (1 of 2) is amber, not a red cross beside a score that says marks were earned. */}
                <MarkIcon tone={markTone(p.achievedPoints, p.point)} className="mt-0.5" />
                <div className="min-w-0 flex-1 text-ui">
                  <MarkdownText text={p.requirements} />
                  {p.feedback && <p className="mt-1 text-ui text-muted-foreground"><MarkdownText text={p.feedback} /></p>}
                  {p.quote && p.achievedPoints > 0 && <p className="mt-1 text-ui italic text-muted-foreground">“{p.quote}”</p>}
                </div>
                <span className="shrink-0 text-small font-bold tabular-nums text-muted-foreground">{markLabel(p.achievedPoints, p.point)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {modelAnswer && (
        <details className="group">
          <summary className={cn(playLink, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <span className="group-open:hidden">{t("laq.showModel")}</span>
            <span className="hidden group-open:inline">{t("laq.hideModel")}</span>
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="mt-3 text-read text-foreground" data-testid="laq-model">
            <MarkdownText text={modelAnswer} />
          </div>
        </details>
      )}

      <div className="flex sm:justify-end">
        <PlayPrimary onClick={onContinue}>
          {t("laq.continue")}
          <ArrowRight className="ml-1.5 size-4" />
        </PlayPrimary>
      </div>
    </div>
  );
}
