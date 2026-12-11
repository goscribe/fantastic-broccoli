"use client";

import { useNewUi } from "@/lib/new-ui";
import { MathText } from "@/components/ui/markdown-text";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import Image from "next/image";
import { ConfettiDots } from "@/components/graphics/floating-decor";
import { SparkleBurst } from "@/components/graphics/sparkle-burst";
import { Skeleton } from "@/components/ui/skeleton";
import { useCountUp } from "@/lib/use-count-up";
import {
  Loader2,
  Play,
  ArrowRight,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { Flame } from "lucide-react";
import { Mascot, type MascotPose } from "@/components/rewards/mascot";
import { restoredDraft } from "@/lib/use-activity-draft";
import { bandCelebrates, questionTrail, resultBand, resultDots, type ResultBand } from "@/lib/session-result";
import type { SessionActivity } from "@/types";
import "@/lib/i18n/finish";
import "@/app/design/design.css";
import { useStreak } from "@/lib/rewards";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { studySessionApi } from "@/lib/api/study-session";
import { createStudySession, fetchStudySessions } from "@/lib/api/study";
import { beginMistakesWait, launchStart, sessionResult } from "@/lib/pending-start";
import { openingSession } from "@/lib/start-handoff";
import type { StartResult, WaitInfo } from "@/lib/session-wait";
import { useFollowOn } from "@/components/session/use-follow-on";
import { autoAdvances, carryOn, carryOnSessions, countdownLeft, FOLLOW_ON_COUNTDOWN_S, FOLLOW_ON_MINUTES, followOnCreateInput, holdsHabitAsk } from "@/lib/follow-on";
import "@/lib/i18n/follow-on";
import { deckEntries } from "@/components/bank/bank-content";
import { remainingMinutes } from "@/components/session/session-progress";
import { practiceStart } from "@/lib/start-step";
import type { StudySession } from "@/types";
import { SESSION_COMPLETED_EVENT, type SessionCompletedDetail } from "@/lib/api/account";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import "@/lib/i18n/session";
import "@/lib/i18n/rewards";
import { InviteCard } from "@/components/growth/invite-card";
import { SoftWallCard } from "@/components/billing/soft-wall-card";
import { HabitPrompt } from "@/components/reminders/habit-prompt";
import "@/lib/i18n/habits";
import "@/lib/i18n/mistakes";
import { catalogTopicForLabel, fixMinutes, masteryRow, practiceHref, sessionMistakesHref } from "@/lib/mistakes";
import { unfinishedSummary } from "@/lib/session-footer";
import { coursesApi } from "@/lib/api/courses";
import { loadCourse } from "@/components/courses/course-picker";
import { notesApi } from "@/lib/api/notes";
import { noteHref } from "@/lib/notes";
import { track, type DebriefNextKind } from "@/lib/funnel";
import "@/lib/i18n/purpose";
import "@/lib/i18n/start-check";
import { confidenceCat, confidenceFace, confidenceResult, type ConfidenceFace, type ConfidenceVerdict } from "@/lib/start-check";
import { difficultyResults, quick5LevelLine, quick5SaidGot } from "@/lib/quick5-confidence";
import "@/lib/i18n/quick5-confidence";
import type { ApiSessionDebrief, ApiSessionStats } from "@/lib/api/study-session";
import { isQuizPathSession, readQuizSession } from "@/lib/quiz-intent";
import "@/lib/i18n/quiz-path";

/** How long the mastery rows get on screen before the study-time sheet opens over them. */
const MASTERY_READ_MS = 4000;

/** Length of the full session a finished Quick 5 carries on into (its follow-on, lib/follow-on.ts). */
const FOLLOW_UP_MINUTES = FOLLOW_ON_MINUTES;

/**
 * One row in the "one more small step" list: what returners did on day 0
 * (flashcards from the same notes, a question to Copilot), one tap each.
 */
function NextStep({
  title,
  sub,
  href,
  onClick,
}: {
  title: string;
  sub: string;
  href?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-ui font-semibold leading-5 text-foreground">{title}</span>
        <span className="block text-caption leading-5 text-muted-foreground">{sub}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </>
  );
  const cls = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

/**
 * Old cached debriefs were headed "Session debrief — <title>", and the
 * server's fallback debrief says the same in the student's language
 * ("Bilan de la séance — <title>"); that's filler in any language.
 */
const FILLER_HEADLINE =
  /^(session debrief|bilan de la séance|resumen de la sesión|rückblick auf die lerneinheit|riepilogo della sessione|resumo da sessão|terugblik op de sessie|ملخص الجلسة|学习小结|セッションのふりかえり|세션 정리|oturum özeti|итоги занятия|podsumowanie sesji|सत्र का सार|buod ng session|tổng kết buổi học|ringkasan sesi)(\s*[—-]|$)/i;
const usefulHeadline = (h: string | undefined) =>
  h && !FILLER_HEADLINE.test(h.trim()) ? h : undefined;

/** One figure on the results slip: the label, then the number. No icon, no card of its own. */
function StatTile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 px-4 py-3.5 text-left first:pl-5 last:pr-5">
      <span className="text-caption font-bold leading-none text-muted-foreground">{label}</span>
      <span className="text-[24px] font-extrabold tabular-nums leading-none text-foreground">{value}</span>
    </div>
  );
}

/** The three figures in one row, split by hairlines; they sit on the page, with no box around them. */
const slipRow = "grid grid-cols-3 divide-x divide-border";

function CountUp({ value, prefix = "" }: { value: number; prefix?: string }) {
  const n = useCountUp(value);
  return <>{`${prefix}${n}`}</>;
}

type MasteryChange = NonNullable<ApiSessionStats["mastery"]>[number];

/**
 * The stats tiles and this session's per-topic mastery change in one card
 * ("Osmosis 48% → 61% +13%"), so the screen gains a few rows rather than
 * another card. The bar shows where the topic was (muted) and what this
 * session added (accent).
 */
function MasteryRows({
  mastery,
  className,
  phoneMax = 2,
  hrefFor,
}: {
  mastery: MasteryChange[];
  className?: string;
  phoneMax?: number;
  /** Where each topic row leads (its note, or the topic in its subject). */
  hrefFor?: (m: MasteryChange) => string | null;
}) {
  const { t } = useI18n();
  return (
      <ul className={className} aria-label={t("debrief.masteryTitle")}>
        {mastery.map((m, i) => {
          const { before, after, delta, base, gain } = masteryRow(m);
          const href = hrefFor?.(m) ?? null;
          return (
            // Phones: two rows keep the next step above the fold.
            <li key={m.topic} className={cn(i >= phoneMax && "max-sm:hidden")}>
              <MaybeLink href={href} className={cn("group block", href && "-mx-1 rounded-lg px-1 py-0.5 hover:bg-muted/60 focus-visible:bg-muted/60")}>
              <div className="flex items-baseline justify-between gap-3 text-small">
                <span className={cn("min-w-0 truncate font-semibold", href && "underline decoration-border-strong underline-offset-4 group-hover:decoration-foreground")}>{m.label}</span>
                <span
                  className="shrink-0 tabular-nums text-muted-foreground"
                  aria-label={(before === null ? t("debrief.masteryAriaNew") : t("debrief.masteryAria"))
                    .replace("{topic}", m.label)
                    .replace("{a}", String(before))
                    .replace("{b}", String(after))}
                >
                  {before === null ? (
                    <span className="mr-1.5 text-caption font-semibold">{t("debrief.masteryNew")} ·</span>
                  ) : (
                    <>{before}% → </>
                  )}
                  <span className="font-semibold text-foreground">{after}%</span>
                  {delta !== null && delta !== 0 && (
                    <span className={cn("ml-1.5 font-bold", delta > 0 ? "text-accent-dim" : "text-muted-foreground")}>
                      {delta > 0 ? `+${delta}` : `−${-delta}`}%
                    </span>
                  )}
                </span>
              </div>
              <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span className="h-full bg-border-strong" style={{ width: `${base}%` }} />
                <span
                  className="fill-grow h-full rounded-r-full bg-accent"
                  style={{ width: `${gain}%` }}
                />
              </div>
              </MaybeLink>
            </li>
          );
        })}
      </ul>
  );
}

function StatsWithMastery({ tiles, mastery }: { tiles: ReactNode; mastery: MasteryChange[] }) {
  return (
    <div className="w-full" role="status">
      <div className={slipRow}>{tiles}</div>
      <MasteryRows mastery={mastery} className="mt-1 space-y-3.5 border-t border-border px-1 pb-1 pt-4 text-left" />
    </div>
  );
}

/** The cat's reaction to the result: proud when it went well, at work when it was fine, thoughtful (never sad) when it was hard. */
const BAND_POSE: Record<ResultBand, MascotPose> = { perfect: "trophy", strong: "cheer", okay: "pencil", rough: "think", done: "book" };

/** Confetti in the tile colours and the cat's orange; no purple. */
const CONFETTI_COLORS = ["#f6a53b", "#ffd166", "#34b27b", "#4f8df7", "#ef5d7a", "#ffffff"];

/** Thrown from the cat, once, on a strong result. Positions are fixed, so server and client agree. */
function FinishConfetti({ count = 38 }: { count?: number }) {
  return (
    <span aria-hidden className="finish-confetti">
      {Array.from({ length: count }, (_, i) => {
        // A fan over the top half, biased up and to the left where the words are; lengths vary so it reads as thrown.
        const angle = (-200 + (220 * i) / (count - 1) + ((i * 37) % 17) - 8) * (Math.PI / 180);
        const reach = 110 + ((i * 53) % 150);
        const long = i % 3 !== 0;
        return (
          <span
            key={i}
            style={{
              width: long ? 6 : 8,
              height: long ? 12 : 8,
              borderRadius: long ? 2 : 999,
              background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              ["--x" as string]: `${Math.round(Math.cos(angle) * reach)}px`,
              ["--y" as string]: `${Math.round(Math.sin(angle) * reach)}px`,
              ["--r" as string]: `${((i * 71) % 300) - 150}deg`,
              ["--i" as string]: i,
            }}
          />
        );
      })}
    </span>
  );
}

/** A link when there is somewhere to go, else a plain block with the same layout. */
function MaybeLink({ href, className, children }: { href?: string | null; className?: string; children: ReactNode }) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

/** One dot per answer: a filled green dot for a right one, an open ring for one to fix (shape as well as colour). */
function AnswerDots({ dots, correct, wrong, href }: { dots: boolean[]; correct: number; wrong: number; href?: string }) {
  const { t } = useI18n();
  return (
    <MaybeLink href={wrong > 0 ? href : undefined} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", href && wrong > 0 && "group -mx-1 w-fit rounded-lg px-1 py-1 hover:bg-muted/60")}>
      <ol
        className="flex flex-wrap items-center gap-[7px]"
        aria-label={t("finish.answersAria").replace("{c}", String(correct)).replace("{n}", String(wrong))}
      >
        {dots.map((ok, i) => (
          <li
            key={i}
            aria-hidden
            style={{ ["--i" as string]: i }}
            className={cn("finish-dot size-3.5 rounded-full", ok ? "bg-emerald-500" : "border-[2.5px] border-rose-400")}
          />
        ))}
      </ol>
      {wrong > 0 && (
        <span className={cn("text-small font-bold text-muted-foreground", href && "underline decoration-border-strong underline-offset-4 group-hover:text-foreground group-hover:decoration-foreground")}>
          {t("finish.toFix").replace("{n}", String(wrong))}
        </span>
      )}
    </MaybeLink>
  );
}

/** One side of "You said 3/10 → You got 7/10": the cat's face for that number, then the number. */
function SaidGot({ face, label, value, max = 10, strong = false }: { face: ConfidenceFace; label: string; value: number; max?: number; strong?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <Image src={confidenceCat(face)} alt="" width={336} height={400} unoptimized className="h-[52px] w-auto" />
      <span className="flex flex-col">
        <span className="text-caption font-bold leading-4 text-muted-foreground">{label}</span>
        <span className={cn("text-[22px] font-extrabold leading-6 tabular-nums", strong ? "text-foreground" : "text-muted-foreground")}>
          {value}
          <span className="text-[0.6em]">/{max}</span>
        </span>
      </span>
    </span>
  );
}

/**
 * A Quick 5's harder questions (medium and hard): how many were right and,
 * when some were missed, that they were a step up (a target, not a failure).
 */
function Quick5ExamLine({ exam, fallback, short = false }: { exam: { kind: "harder" | "hard"; right: number; total: number } | null; fallback?: string; /** Just the count: the screen leads on to the next step. */ short?: boolean }) {
  const { t } = useI18n();
  if (!exam) return fallback && !short ? <p className="mt-2 text-ui font-semibold text-muted-foreground">{fallback}</p> : null;
  const key = exam.kind === "harder" ? "quick5Conf.examLevel" : "quick5Conf.hardLine";
  return (
    <p className="mt-2 text-ui font-semibold text-muted-foreground" data-exam-level={`${exam.right}/${exam.total}`} data-level-line={exam.kind}>
      <span className="font-extrabold text-foreground">{t(key).replace("{r}", String(exam.right)).replace("{n}", String(exam.total))}</span>
      {!short && <> {t(`${key}${exam.right < exam.total ? "Missed" : "All"}`)}</>}
    </p>
  );
}

/**
 * "You said 3/10 → You got 7/10" and what that means: the one comparison only
 * the debrief can make. A Quick 5 puts its own score on the right ("3/5",
 * with the cat for the same result out of ten) and its exam-level line below.
 */
export function SaidGotRow({
  said,
  got,
  of = 10,
  gotFace = confidenceFace(got),
  verdict,
  spoken,
  children,
  className,
  style,
}: {
  said: number;
  got: number;
  /** What `got` is out of, when it is not ten. */
  of?: number;
  gotFace?: ConfidenceFace;
  verdict: ConfidenceVerdict;
  /** The sentence a screen reader hears; "You said a/10, you got b/10" by default. */
  spoken?: string;
  /** The line under the cats; the verdict by default. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const { t } = useI18n();
  return (
    <div className={className} style={style} data-confidence-result={verdict}>
      <p className="sr-only">{spoken ?? t("finish.saidGot").replace("{a}", String(said)).replace("{b}", String(got))}</p>
      <div className="flex items-center gap-3" aria-hidden>
        <SaidGot face={confidenceFace(said)} label={t("finish.said")} value={said} />
        <ArrowRight className="size-5 shrink-0 text-faint" />
        <SaidGot face={gotFace} label={t("finish.got")} value={got} max={of} strong />
      </div>
      {children ?? <p className="mt-2 text-ui font-semibold text-muted-foreground">{t(`finish.verdict.${verdict}`)}</p>}
    </div>
  );
}

/** A secondary action at the end of a session: words on the page, underlined, with a quiet note after them. */
function TextAction({
  title,
  sub,
  href,
  onClick,
  disabled,
  i,
}: {
  title: ReactNode;
  sub?: ReactNode;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  i: number;
}) {
  const body = (
    <>
      <span className="font-bold text-foreground underline decoration-border-strong underline-offset-4 group-hover:decoration-foreground">{title}</span>
      {sub && <span className="text-small text-muted-foreground">{sub}</span>}
    </>
  );
  const cls = "group flex min-h-11 w-full flex-wrap items-center gap-x-2.5 gap-y-0 py-1.5 text-left text-[14.5px] leading-5 focus-visible:outline-none focus-visible:[&>span:first-child]:decoration-foreground disabled:opacity-60";
  return (
    <li className="life-rise" style={{ ["--i" as string]: i }}>
      {href ? (
        <Link href={href} className={cls}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onClick} disabled={disabled} className={cls}>
          {body}
        </button>
      )}
    </li>
  );
}

/**
 * End of session, in the shape learning apps converge on: one character,
 * one title, a few hard numbers, one next step. The model-written report is
 * a line under the title plus an optional "full report" below.
 */
export function SessionDebrief({
  onBack,
  sessionId,
  workspaceId,
  subjectTitle,
  sessionTitle,
  quickStart = false,
  sessionBonus = 0,
  streakLitDays = null,
  onAskCopilot,
  activities,
  confidenceBefore = null,
  studySession,
}: {
  /**
   * Set for a "Just study the topic" session: it had no questions, so the end
   * screen shows no score and no said-vs-got row, and its one next step is
   * "Ready for practice questions?" (a practice session on the same topics).
   */
  studySession?: StudySession;
  /** The learner's own 0-10 confidence from the start check; null when it was not asked. */
  confidenceBefore?: number | null;
  /** The session's activities: their saved answers draw the row of answer dots. */
  activities?: SessionActivity[];
  onBack: () => void;
  /** Opens Copilot with this text in the input (the learner sends it). */
  onAskCopilot?: (prompt: string) => void;
  sessionId: string;
  /** Lets a finished Quick 5 hand off to today's full session. */
  workspaceId?: string;
  subjectTitle?: string;
  /** This session's own title (a Quick 5's topic): what its follow-on is on. */
  sessionTitle?: string;
  quickStart?: boolean;
  /** Points for finishing the whole session (shown until the server's count arrives). */
  sessionBonus?: number;
  /** Streak length when a completion in this visit made today count; null otherwise. */
  streakLitDays?: number | null;
}) {
  const { t } = useI18n();
  const newUi = useNewUi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showReport, setShowReport] = useState(false);
  const handOff = quickStart && !!workspaceId;
  const studyOnly = !!studySession;
  // The first quiz of the "quiz from my notes" path (lib/quiz-intent): the full session is offered as being on these notes.
  const [quizPath] = useState(() => handOff && isQuizPathSession(readQuizSession(), sessionId));

  // Each next step goes straight to the one wait (lib/session-wait.ts) on the tap: no spinning button while it is made.
  const [launched, setLaunched] = useState(false);
  const launch = (info: WaitInfo, run: () => Promise<StartResult | null>) => {
    if (launched) return;
    setLaunched(true);
    launchStart(router, { ...info, workspaceId }, async () => {
      const out = await run();
      queryClient.invalidateQueries({ queryKey: ["study-sessions", workspaceId] });
      return out;
    });
  };

  // "Ready for practice questions?": a full practice session on what was just read.
  const startPractice = {
    isPending: launched,
    mutate: () =>
      launch({ title: studySession?.title, quickStart: false }, async () => {
        const next = practiceStart(studySession!);
        if (next.kind === "topic") return coursesApi.startTopic({ courseId: next.courseId, topicId: next.topicId, mode: "session" });
        if (next.kind === "topics") return coursesApi.startTopics({ courseId: next.courseId, topicIds: next.topicIds });
        const created = await createStudySession({ ...next.input, examBoard: studySession!.examBoard });
        return sessionResult(created?.workspaceId ?? next.input.workspaceId, created);
      }),
  };

  const { data: subjectSessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ["study-sessions", workspaceId],
    queryFn: () => fetchStudySessions(workspaceId!),
    enabled: handOff,
  });
  // Only a recent unfinished session on this Quick 5's topic is resumed; an unrelated one is a secondary link (lib/follow-on.ts).
  const [mountedAt] = useState(() => Date.now());
  const { resume: fullSession, other: otherUnfinished } = subjectSessions ? carryOnSessions(subjectSessions, sessionId, mountedAt) : {};
  const fullMinutes = fullSession
    ? fullSession.generating
      ? fullSession.durationMinutes
      : remainingMinutes(fullSession.activities) || fullSession.durationMinutes
    : FOLLOW_UP_MINUTES;
  /** An existing session: its question's outline (or its wait, still being written) while the page loads. */
  const openSession = (s: { id: string; title?: string; generating?: boolean }) => {
    openingSession(s.id, { title: s.title, quickStart: false, likelyReady: !s.generating });
    router.push(`/workspace/${workspaceId}/session/${s.id}`);
  };
  // The follow-on: written while the Quick 5 was answered (session page), asked again here until it is ready.
  const { data: followOn } = useFollowOn(sessionId, handOff && !studyOnly && !!subjectSessions && !fullSession);
  const carry = carryOn({ sessionsLoaded: !!subjectSessions, fullSession, followOn });
  // "Keep going": the follow-on on this Quick 5's material (claimed when it was pregenerated: then it opens on question 1,
  // no wait). An older server ignores `followOn` and starts the same 15-minute session as before; at the free limit the
  // wall opens, as before.
  const startFull = {
    isPending: launched,
    mutate: () => {
      const input = followOnCreateInput({ workspaceId: workspaceId!, quick5Id: sessionId, fallbackTitle: subjectTitle || t("session.defaultTitle") });
      launch({ title: sessionTitle || input.title, quickStart: false, likelyReady: carry.kind === "follow-on" && carry.ready }, async () =>
        sessionResult(workspaceId!, await createStudySession(input)),
      );
    },
  };

  /** The one next step was tapped (funnel: which kind gets taken). */
  const nextTapped = (kind: DebriefNextKind) => track("debrief.next_tapped", { kind }, workspaceId);
  const keepGoing = () => {
    nextTapped("session");
    if (fullSession) openSession(fullSession);
    else startFull.mutate();
  };
  // A ready next step starts by itself after a short, visible countdown, unless the student touches the screen or stays.
  const [stayed, setStayed] = useState(false);
  const [ticked, setTicked] = useState<number | null>(null);
  const keepGoingRef = useRef(keepGoing);
  useEffect(() => {
    keepGoingRef.current = keepGoing;
  });
  const counting = handOff && !studyOnly && autoAdvances(carry, { cancelled: stayed, busy: startFull.isPending });
  useEffect(() => {
    if (!counting) return;
    const from = Date.now();
    const timer = window.setInterval(() => {
      const left = countdownLeft(from, Date.now());
      setTicked(left);
      if (left > 0) return;
      window.clearInterval(timer);
      // Once: a failed start (shown as usual) does not count down again.
      setStayed(true);
      keepGoingRef.current();
    }, 250);
    // Any tap or key elsewhere on the screen means they are doing something here: stop counting.
    const stop = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.("[data-keep-going]")) return;
      setStayed(true);
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") setStayed(true);
    };
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("keydown", stop, true);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("keydown", stop, true);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [counting]);
  const secondsLeft = counting ? (ticked ?? FOLLOW_ON_COUNTDOWN_S) : null;
  // The study-time ask waits for the follow-on's own end screen, so its sheet never covers "Keep going".
  const holdHabit = handOff && holdsHabitAsk(carry, { quickStart, studyOnly });
  const carrySub =
    quizPath && !fullSession
      ? t("quizPath.fullSub").replace("{n}", String(fullMinutes))
      : carry.kind === "open-full"
        ? t("followOn.subOpen").replace("{n}", String(fullMinutes)).replace("{topic}", fullSession?.title ?? "")
        : t(carry.kind === "follow-on" && !carry.ready ? "followOn.subWriting" : "followOn.sub")
            .replace("{n}", String(fullMinutes))
            .replace("{topic}", sessionTitle || subjectTitle || t("session.defaultTitle"));

  // "Next: <weakest topic>": a session on the subject's weakest topic.
  const startWeakest = {
    isPending: launched,
    mutate: (topic: string) =>
      launch({ title: topic, quickStart: false }, async () =>
        sessionResult(
          workspaceId!,
          await createStudySession({ workspaceId: workspaceId!, title: topic, topics: topic, depth: "moderate", durationMinutes: FOLLOW_UP_MINUTES }),
        ),
      ),
  };

  // After a Quick 5: flashcards from the same notes, one tap away.
  const { data: deck } = useQuery({
    queryKey: ["bank", workspaceId, "FLASHCARD_DECK"],
    queryFn: () => studySessionApi.listBank({ workspaceId: workspaceId!, kind: "FLASHCARD_DECK" }),
    enabled: quickStart && !!workspaceId,
    select: (items) =>
      items
        .map((item) => ({ id: item.id, cards: deckEntries(item)?.entries.length ?? 0 }))
        .sort((a, b) => b.cards - a.cards)
        .find((d) => d.cards > 0),
  });

  const { data: streak } = useStreak();
  const { data: stats, isError: statsError } = useQuery({
    queryKey: ["session-stats", sessionId],
    queryFn: () => studySessionApi.getStats(sessionId),
    retry: 1,
  });
  const { data: debrief, isLoading: debriefLoading } = useQuery({
    queryKey: ["session-debrief", sessionId],
    queryFn: () => studySessionApi.getDebrief(sessionId),
    staleTime: Infinity,
    retry: 1,
  });

  useEffect(() => {
    // `quickStart`: a Quick 5's end screen (conversion tracking reads it; the soft upgrade card never shows there).
    const detail: SessionCompletedDetail = { sessionId, quickStart };
    window.dispatchEvent(new CustomEvent(SESSION_COMPLETED_EVENT, { detail }));
  }, [sessionId, quickStart]);

  // Mastery rows link to their topic: the catalog course (if the subject has one) and which topics have a note.
  const { data: topicLinks } = useQuery({
    queryKey: ["debrief-topic-links", workspaceId],
    enabled: !!workspaceId && (stats?.mastery?.length ?? 0) > 0,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      // Only the course's id is needed, and most subjects follow no course: the student's course subjects say which do.
      const courseId = (await coursesApi.mine().catch(() => [])).find((c) => c.workspaceId === workspaceId)?.courseId;
      if (!courseId) return null;
      const [course, notes] = await Promise.all([
        loadCourse(courseId).catch(() => null),
        notesApi.listForCourse(courseId).catch(() => []),
      ]);
      return course ? { course, withNotes: new Set(notes.map((n) => n.topicId)) } : null;
    },
  });
  const topicHref = (m: MasteryChange): string | null => {
    if (!workspaceId) return null;
    const topic = topicLinks ? catalogTopicForLabel(topicLinks.course.units, m.label) : null;
    if (topic && topicLinks) {
      return topicLinks.withNotes.has(topic.id)
        ? noteHref(topicLinks.course.id, topic.id)
        : `/workspace/${encodeURIComponent(workspaceId)}?topic=${encodeURIComponent(topic.id)}`;
    }
    // Not a catalog topic: the subject, where its topics are listed.
    return `/workspace/${encodeURIComponent(workspaceId)}`;
  };

  const verdict = usefulHeadline(debrief?.headline) ?? debrief?.summary;
  const hasReport = !!debrief && (debrief.sections.length > 0 || !!usefulHeadline(debrief.headline));
  const streakDays = streakLitDays ?? (streak?.todayDone ? streak.current : null);
  const points = Math.max(stats?.points ?? 0, sessionBonus);
  const wrong = stats ? Math.max(0, stats.answered - stats.correct) : 0;
  const ask = !stats
    ? null
    : wrong > 0
      ? {
          title: t("habit.askWrongTitle"),
          sub: (wrong === 1 ? t("habit.askWrongSubOne") : t("habit.askWrongSub")).replace("{n}", String(wrong)),
          prompt: t("habit.askWrongPrompt"),
        }
      : stats.answered > 0
        ? { title: t("habit.askDeeperTitle"), sub: t("habit.askDeeperSub"), prompt: t("habit.askDeeperPrompt") }
        : { title: t("habit.askRecapTitle"), sub: t("habit.askRecapSub"), prompt: t("habit.askRecapPrompt") };
  const mistakes = stats?.mistakes ?? 0;
  // A Quick 5 touches a topic or two; its debrief also asks for a study time, so keep it to two rows.
  const mastery = (stats?.mastery ?? []).slice(0, quickStart ? 2 : 3);
  const weakest = !quickStart && !studyOnly && workspaceId ? stats?.weakest : null;
  // Fixing mistakes is the practice returners did; it takes the Copilot row's place.
  const askRow = mistakes > 0 && ask && wrong > 0 ? null : ask;
  // "Fix N mistakes" sits right under the main button; the rest are optional extras further down.
  const showSteps = (!!deck && !!workspaceId) || (!!askRow && !!onAskCopilot);

  const primary = studyOnly ? (
    <Button
      size="lg"
      data-practice-cta
      className="btn-chunky rounded-[var(--r-button)] h-[52px] w-full text-[16px] font-extrabold"
      disabled={startPractice.isPending}
      onClick={() => {
        nextTapped("session");
        startPractice.mutate();
      }}
    >
      {startPractice.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4 fill-current" />}
      <span className="min-w-0 truncate">{t("studyDone.cta")}</span>
    </Button>
  ) : handOff ? (
    <Button
      size="lg"
      data-keep-going
      className="btn-chunky rounded-[var(--r-button)] h-[52px] w-full text-[16px] font-extrabold"
      disabled={sessionsLoading || startFull.isPending}
      onClick={keepGoing}
    >
      {startFull.isPending || sessionsLoading ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <Play className="mr-2 h-4 w-4 fill-current" />
      )}
      <span className="min-w-0 truncate">{t("followOn.cta")}</span>
      <ArrowRight className="ml-1.5 h-4 w-4" />
    </Button>
  ) : quickStart ? (
    <Button
      size="lg"
      className="btn-chunky rounded-[var(--r-button)] h-[52px] w-full text-[16px] font-extrabold"
      onClick={() => {
        nextTapped("home");
        onBack();
      }}
    >
      {t("debrief.continue")}
      <ArrowRight className="ml-1.5 h-4 w-4" />
    </Button>
  ) : weakest ? (
    <Button
      size="lg"
      className="btn-chunky rounded-[var(--r-button)] h-[52px] w-full text-[16px] font-extrabold"
      disabled={startWeakest.isPending}
      onClick={() => {
        nextTapped("topic");
        startWeakest.mutate(weakest.label);
      }}
    >
      {startWeakest.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4 fill-current" />}
      <span className="min-w-0 truncate">{t("debrief.nextTopic").replace("{topic}", weakest.label)}</span>
    </Button>
  ) : (
    // Nothing else to suggest: back to the subject, never "review due cards"
    // (flashcard reviews are optional, on the Flashcards page).
    <Button
      size="lg"
      className="btn-chunky rounded-[var(--r-button)] h-[52px] w-full text-[16px] font-extrabold"
      onClick={() => {
        nextTapped("home");
        onBack();
      }}
    >
      {t("debrief.continue")}
      <ArrowRight className="ml-1.5 h-4 w-4" />
    </Button>
  );

  const statTiles = (stats: ApiSessionStats) => (
    <>
      <StatTile
        value={<CountUp value={points} prefix="+" />}
        label={t("debrief.points")}
      />
      {stats.accuracy !== null ? (
        <StatTile
          value={`${Math.round(stats.accuracy * 100)}%`}
          label={t("debrief.accuracy")}
        />
      ) : (
        <StatTile
          value={`${stats.activitiesDone}/${stats.activitiesTotal}`}
          label={t("debrief.done")}
        />
      )}
      <StatTile
        value={t("debrief.minutes").replace("{n}", String(stats.minutes))}
        label={t("debrief.time")}
      />
    </>);

  if (newUi) {
    // A study session has no questions: never a score band, whatever the stats say.
    const band = studyOnly ? "done" : resultBand(stats?.accuracy);
    const celebrate = !!stats && bandCelebrates(band);
    // Today's streak day beats the pencil: the flame is the reward the student just earned.
    const pose: MascotPose = band === "okay" && streakLitDays ? "flame" : BAND_POSE[band];
    const pct = !studyOnly && stats && stats.accuracy !== null ? Math.round(stats.accuracy * 100) : null;
    const dots = stats ? resultDots(stats.answered, stats.correct, activities ? questionTrail(activities, restoredDraft) : []) : null;
    // Mistakes to fix come first; a Quick 5 keeps its hand-off to the full session as the main step.
    const fixFirst = mistakes > 0 && !handOff && !studyOnly;
    const fixTitle = (mistakes === 1 ? t("habit.fixTitleOne") : t("habit.fixTitle")).replace("{n}", String(mistakes));
    const fixSub = t("habit.fixSub").replace("{m}", String(fixMinutes(mistakes)));
    // Asked "how confident?" at the start: their number beside the result, on the same scale.
    const said = stats && !studyOnly ? confidenceResult(confidenceBefore, stats.correct, stats.answered) : null;
    // "You got 3/5": the same count as the headline, and (a Quick 5) how the harder questions went.
    const quick = stats && !studyOnly ? quick5SaidGot(confidenceBefore, stats.correct, stats.answered) : null;
    const levels = quickStart && activities ? difficultyResults(activities, restoredDraft) : null;
    // Medium + hard after an easy first question; with no easy one (the standard mix), the hard ones only.
    const exam = quick5LevelLine(levels);
    const mainButton = "btn-chunky rounded-[var(--r-button)] h-[52px] w-full text-[16px] font-extrabold sm:w-auto sm:min-w-[300px]";
    // What the main button would have been, as a text link under "Fix N mistakes".
    const demoted = !fixFirst ? null : quickStart ? (
      <TextAction i={8} title={t("debrief.continue")} onClick={onBack} />
    ) : weakest ? (
      <TextAction
        i={0}
        title={t("debrief.nextTopic").replace("{topic}", weakest.label)}
        onClick={() => startWeakest.mutate(weakest.label)}
        disabled={startWeakest.isPending}
      />
    ) : (
      <TextAction i={8} title={t("debrief.continue")} onClick={onBack} />
    );
    return (
      <div className="@container mx-auto flex w-full max-w-2xl flex-col pb-10 text-left" data-debrief data-band={stats ? band : undefined}>
        {/*
          One moment, in the home banner's own language: the scene for the student's time of day, the cat reacting to the result, the score.
          The hero lays itself out from ITS OWN width (@container above), not the viewport's: with Copilot docked beside it the column can be
          ~330px on a 768px screen, where the side-by-side layout put the cat over the score.
        */}
        <section
          className="hero-card finish-hero relative isolate w-full overflow-hidden rounded-[var(--r-panel)] border border-border pt-[var(--banner-band)] @[520px]:flex @[520px]:min-h-[var(--banner-min)] @[520px]:items-center @[520px]:p-4"
          aria-labelledby="finish-title"
        >
          {/* The scene, whole: a band above the words when narrow, the whole banner when wide. Nothing is faded over it. */}
          <div aria-hidden className="hero-field pointer-events-none absolute inset-x-0 top-0 -z-10 h-[var(--banner-band)] @[520px]:inset-0 @[520px]:h-auto">
            <div className="absolute bottom-[10px] left-1/2 h-[92px] -translate-x-1/2 @[520px]:bottom-[7%] @[520px]:left-auto @[520px]:right-[8%] @[520px]:h-[78%] @[520px]:max-h-[190px] @[520px]:translate-x-0">
              <span className="hero-field__ground" />
              {celebrate && <FinishConfetti />}
              {stats && band === "okay" && <SparkleBurst burst={1} count={10} distance={64} />}
              <Mascot pose={stats ? pose : "book"} key={stats ? pose : "wait"} className={cn("relative h-full", celebrate ? "cat-cheer" : "cat-peek")} priority />
            </div>
          </div>
          {/* The words: under the band when narrow; on one solid card over the scene when wide. */}
          <div className="hero-copy relative px-5 pb-5 pt-4 @max-[520px]:rounded-none @max-[520px]:border-0 @max-[520px]:bg-transparent @max-[520px]:shadow-none @[520px]:w-[58%] @[520px]:px-6 @[520px]:py-5">
          <p className="hero-eyebrow line-clamp-2 break-words text-small font-extrabold">
            {[subjectTitle, t(studyOnly ? "studyDone.eyebrow" : quickStart ? "debrief.quick5Complete" : "debrief.complete")].filter(Boolean).join(" · ")}
          </p>
          <h2 id="finish-title" className="mt-1 text-balance text-[28px] font-extrabold leading-[1.08] tracking-tight @[520px]:text-[32px]">
            {studyOnly ? t("studyDone.title") : stats ? t(band === "done" ? (quickStart ? "debrief.quick5Complete" : "debrief.complete") : `finish.${band}`) : statsError ? t(quickStart ? "debrief.quick5Complete" : "debrief.complete") : <span className="skeleton inline-block h-9 w-52 rounded-full align-middle" />}
          </h2>
          <div className="mt-1 min-h-[22px] text-ui font-semibold text-foreground/75 line-clamp-2">
            {studyOnly ? (
              t("studyDone.sub")
            ) : verdict ? (
              <MathText text={verdict} />
            ) : debriefLoading ? (
              <span className="skeleton inline-block h-4 w-44 rounded-full align-middle" />
            ) : stats ? (
              t(`finish.${band}Sub`)
            ) : null}
          </div>
          {stats ? (
            <p className="mt-3 flex items-baseline gap-3 @[520px]:mt-4" role="status">
              <span className="finish-score text-[52px] font-extrabold leading-[0.9] tracking-tight tabular-nums @[520px]:text-[60px]">
                {pct !== null ? (
                  <>
                    <CountUp value={pct} />
                    <span className="text-[0.55em]">%</span>
                  </>
                ) : (
                  `${stats.activitiesDone}/${stats.activitiesTotal}`
                )}
              </span>
              <span className="text-ui font-bold leading-tight text-foreground/75">
                {pct !== null
                  ? t("finish.rightOf").replace("{c}", String(stats.correct)).replace("{n}", String(stats.answered))
                  : t(studyOnly ? "studyDone.read" : "debrief.done")}
              </span>
            </p>
          ) : statsError ? null : (
            <div className="mt-3 @[520px]:mt-4" role="status">
              <span className="skeleton block h-[47px] w-40 rounded-2xl @[520px]:h-[54px]" />
            </div>
          )}
          </div>
        </section>

        {/* What they said beside what they got: only when a rating was asked (none is by default, so no "You said" row). */}
        {quick ? (
          <SaidGotRow
            said={quick.said}
            got={quick.got}
            of={quick.of}
            gotFace={confidenceFace(said?.got ?? quick.said)}
            verdict={quick.verdict}
            spoken={t("quick5Conf.saidGot").replace("{a}", String(quick.said)).replace("{b}", String(quick.got)).replace("{n}", String(quick.of))}
            className="life-rise mt-5 px-1"
            style={{ ["--i" as string]: 2 }}
          >
            {/* Missed a harder one: they were meant to stretch, not a verdict on the student. */}
            <Quick5ExamLine exam={exam} fallback={t(`finish.verdict.${quick.verdict}`)} short={handOff} />
          </SaidGotRow>
        ) : said ? (
          <SaidGotRow said={said.said} got={said.got} verdict={said.verdict} className="life-rise mt-5 px-1" style={{ ["--i" as string]: 2 }} />
        ) : exam ? (
          <div className="life-rise mt-5 px-1" style={{ ["--i" as string]: 2 }}>
            <Quick5ExamLine exam={exam} />
          </div>
        ) : null}

        {/* One next step. */}
        <div className="life-rise mt-6 w-full px-1" style={{ ["--i" as string]: 4 }}>
          {fixFirst ? (
            <>
              <Link href={practiceHref({ sessionId })} className="block w-full sm:w-fit" onClick={() => {
                nextTapped("mistakes");
                beginMistakesWait();
              }}>
                <Button size="lg" className={mainButton}>
                  <Play className="mr-2 h-4 w-4 fill-current" />
                  {fixTitle}
                </Button>
              </Link>
              <p className="mt-2.5 text-small text-muted-foreground">{fixSub}</p>
            </>
          ) : (
            <div className="[&_button]:sm:w-auto [&_button]:sm:min-w-[300px] [&>a]:sm:w-fit">{primary}</div>
          )}
          {handOff && !fixFirst && (
            <p className="mt-2.5 text-small text-muted-foreground" data-carry={carry.kind}>
              {carrySub}
            </p>
          )}
          {secondsLeft !== null && secondsLeft > 0 && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-small font-bold text-foreground" data-countdown={secondsLeft}>
              <span aria-hidden>{t("followOn.countdown").replace("{s}", String(secondsLeft))}</span>
              <span className="sr-only" aria-live="polite">{t("followOn.countdown").replace("{s}", String(FOLLOW_ON_COUNTDOWN_S))}</span>
              <button
                type="button"
                onClick={() => setStayed(true)}
                className="min-h-11 text-muted-foreground underline decoration-border-strong underline-offset-4 hover:text-foreground"
              >
                {t("followOn.stay")}
              </button>
            </p>
          )}
          {studySession && (
            <p className="mt-2.5 text-small text-muted-foreground">
              {t(studySession.courseTopic?.includes(",") ? "studyDone.ctaSubTopics" : "studyDone.ctaSub").replace("{n}", String(studySession.courseTopic && !studySession.courseTopic.includes(",") ? 30 : studySession.durationMinutes))}
            </p>
          )}
        </div>
        {/* At most two other ways on, then everything else behind one disclosure. */}
        <ul className="mt-3 w-full px-1">
          {demoted}
          {mistakes > 0 && !fixFirst && (
            <TextAction i={5} title={fixTitle} sub={fixSub} href={practiceHref({ sessionId })} />
          )}
          {/* An older, unrelated unfinished session: still one tap away, never the main step. */}
          {handOff && otherUnfinished && (
            <TextAction
              i={6}
              title={t("followOn.unfinished").replace("{title}", otherUnfinished.title)}
              sub={t("followOn.unfinishedSub").replace("{n}", String(remainingMinutes(otherUnfinished.activities) || otherUnfinished.durationMinutes))}
              href={`/workspace/${workspaceId}/session/${otherUnfinished.id}`}
            />
          )}
          {(handOff || !quickStart) && (
            <TextAction i={6} title={t("session.backToWorkspace")} onClick={onBack} />
          )}
          <li className="life-rise" style={{ ["--i" as string]: 7 }}>
            <button
              type="button"
              onClick={() => setShowReport((v) => !v)}
              aria-expanded={showReport}
              aria-controls="finish-details"
              className="group flex min-h-11 items-center gap-1 py-1.5 text-[14.5px] font-bold text-muted-foreground hover:text-foreground"
            >
              {t(showReport ? "finish.hideDetails" : "finish.seeDetails")}
              <ChevronDown className={cn("size-4 transition-transform", showReport && "rotate-180")} />
            </button>
          </li>
        </ul>

        {/* Free plan: the dismissible upgrade card after a full session that counts against the cap (never on a Quick 5). */}
        <SoftWallCard sessionId={sessionId} quickStart={quickStart} className="mt-6" />

        {showReport && (
          <div id="finish-details" className="mt-2 flex w-full flex-col gap-7 border-t border-border px-1 pt-6 animate-fade-up">
            {stats && (
              <section aria-labelledby="finish-earned">
                <h3 id="finish-earned" className="text-small font-extrabold text-muted-foreground">{t("finish.detailsEarned")}</h3>
                <ul className="mt-2.5 flex flex-wrap items-baseline gap-x-7 gap-y-2">
                  <li className="flex items-baseline gap-1.5">
                    <span className="text-[24px] font-extrabold leading-none tabular-nums">+{points}</span>
                    <span className="text-small font-bold text-muted-foreground">{t("debrief.points").toLowerCase()}</span>
                  </li>
                  {streakDays !== null && streakDays > 0 && (
                    <li className="flex items-baseline gap-1.5">
                      <Flame aria-hidden className="size-[22px] shrink-0 self-center text-[var(--flame)]" fill="currentColor" strokeWidth={1.5} />
                      <span className="text-small font-bold text-foreground">{t("rewards.streakDays").replace("{n}", String(streakDays))}</span>
                    </li>
                  )}
                  <li className="flex items-baseline gap-1.5">
                    <span className="text-[24px] font-extrabold leading-none tabular-nums">{stats.minutes}</span>
                    <span className="text-small font-bold text-muted-foreground">{t("debrief.minutes").replace("{n}", "").trim()}</span>
                  </li>
                </ul>
              </section>
            )}
            {dots && stats && !studyOnly && (
              <section aria-labelledby="finish-answers">
                <h3 id="finish-answers" className="text-small font-extrabold text-muted-foreground">{t("finish.detailsAnswers")}</h3>
                <div className="mt-2.5">
                  <AnswerDots dots={dots.dots} correct={stats.correct} wrong={wrong} href={sessionMistakesHref(workspaceId, sessionId)} />
                </div>
              </section>
            )}
            {stats && mastery.length > 0 && (
              <section aria-labelledby="finish-mastery">
                <h3 id="finish-mastery" className="text-small font-extrabold text-muted-foreground">{t("debrief.masteryTitle")}</h3>
                <MasteryRows mastery={mastery} className="mt-3 space-y-3" phoneMax={3} hrefFor={topicHref} />
              </section>
            )}
            {((deck && workspaceId) || (askRow && onAskCopilot)) && (
              <section aria-labelledby="finish-more">
                <h3 id="finish-more" className="text-small font-extrabold text-muted-foreground">{t("finish.detailsMore")}</h3>
                <ul className="mt-1">
                  {deck && workspaceId && (
                    <TextAction
                      i={0}
                      title={t("habit.flashcardsTitle")}
                      sub={t("habit.flashcardsSub")
                        .replace("{n}", String(deck.cards))
                        .replace("{m}", String(Math.max(1, Math.min(10, Math.ceil(deck.cards / 6)))))}
                      href={`/flashcards/${deck.id}?ws=${workspaceId}&mode=learn`}
                    />
                  )}
                  {askRow && onAskCopilot && (
                    <TextAction i={0} title={askRow.title} sub={askRow.sub} onClick={() => onAskCopilot(askRow.prompt)} />
                  )}
                  <InviteCard variant="link" />
                </ul>
              </section>
            )}
            {hasReport && debrief && (
              <section aria-labelledby="finish-report">
                <h3 id="finish-report" className="text-small font-extrabold text-muted-foreground">{t("finish.detailsReport")}</h3>
                <DebriefReport debrief={debrief} bare />
              </section>
            )}
          </div>
        )}
        {/* After any finished session: "When do you want to study tomorrow?", then the push offer. A Quick 5 that carries on asks at the follow-on's end. */}
        {stats && !holdHabit && (
          <HabitPrompt
            sessionId={sessionId}
            accuracy={stats.accuracy}
            activitiesDone={stats.activitiesDone}
            subjectTitle={subjectTitle}
            // Let the mastery gains fill and be read before the sheet slides over them.
            showAfterMs={mastery.length > 0 ? MASTERY_READ_MS : undefined}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center pb-10 pt-0 text-center animate-fade-up sm:pt-2">
      <>
        <div className="relative" aria-hidden>
          <Image src="/illustrations/props/trophy.png" alt="" width={160} height={160} className="w-24" />
          <ConfettiDots />
        </div>
        <h2 className="mt-3 text-[30px] font-extrabold tracking-tight sm:mt-5 sm:text-[36px]">
          {t(quickStart ? "debrief.quick5Complete" : "debrief.complete")}
        </h2>
        <div className="mt-1 min-h-6 text-ui text-muted-foreground line-clamp-2 sm:mt-1.5">
          {verdict ? (
            <MathText text={verdict} />
          ) : debriefLoading ? (
            <span className="inline-block h-4 w-56 animate-pulse rounded-full bg-muted align-middle" />
          ) : null}
        </div>
      </>

      {stats && mastery.length > 0 ? (
        <div className="mt-4 w-full sm:mt-6">
          <StatsWithMastery tiles={statTiles(stats)} mastery={mastery} />
        </div>
      ) : statsError ? null : (
      <div className={cn("mt-4 w-full sm:mt-6", slipRow)} role="status">
        {stats ? (
          statTiles(stats)
        ) : (
          [0, 1, 2].map((i) => (
            <div key={i} className="px-4 py-3.5">
              <Skeleton className="h-[42px] w-full" />
            </div>
          ))
        )}
      </div>
      )}

      {streakDays !== null && streakDays > 0 && (
        <p className="mt-3 w-full px-1 text-left text-small font-bold text-foreground">
          {t("rewards.streakDays").replace("{n}", String(streakDays))}
        </p>
      )}

      <div className="mt-4 w-full space-y-3 sm:mt-7">
        {primary}
        {handOff && <p className="text-left text-small text-muted-foreground">{carrySub}</p>}
        {/* The second step sits right under the first, so both are visible without scrolling. */}
        {mistakes > 0 && (
          <div className="life-press overflow-hidden rounded-[22px] bg-muted text-left">
            <NextStep
              title={(mistakes === 1 ? t("habit.fixTitleOne") : t("habit.fixTitle")).replace("{n}", String(mistakes))}
              sub={t("habit.fixSub").replace("{m}", String(fixMinutes(mistakes)))}
              href={practiceHref({ sessionId })}
            />
          </div>
        )}
        {(handOff || !quickStart) && (
          <Button size="md" variant="ghost" className="h-11 w-full text-muted-foreground" onClick={onBack}>
            {t("session.backToWorkspace")}
          </Button>
        )}
      </div>

      {showSteps && (
        <section className="mt-6 w-full text-left animate-fade-up" aria-labelledby="debrief-next-steps">
          <h3 id="debrief-next-steps" className="mb-2 px-1 text-[12.5px] font-semibold text-muted-foreground">
            {t("habit.nextSmallStep")}
          </h3>
          <div className="divide-y divide-border border-y border-border">
            {deck && workspaceId && (
              <NextStep
                title={t("habit.flashcardsTitle")}
                sub={t("habit.flashcardsSub")
                  .replace("{n}", String(deck.cards))
                  .replace("{m}", String(Math.max(1, Math.min(10, Math.ceil(deck.cards / 6)))))}
                href={`/flashcards/${deck.id}?ws=${workspaceId}&mode=learn`}
              />
            )}
            {askRow && onAskCopilot && (
              <NextStep
                title={askRow.title}
                sub={askRow.sub}
                onClick={() => onAskCopilot(askRow.prompt)}
              />
            )}
          </div>
        </section>
      )}
      <SoftWallCard sessionId={sessionId} quickStart={quickStart} className="mt-4" />
      <InviteCard variant="compact" className="mt-4" />
      {/* After any finished session: "When do you want to study tomorrow?", then the push offer. A Quick 5 that carries on asks at the follow-on's end. */}
      {stats && !holdHabit && (
        <HabitPrompt
          sessionId={sessionId}
          accuracy={stats.accuracy}
          activitiesDone={stats.activitiesDone}
          subjectTitle={subjectTitle}
          // Let the mastery gains fill and be read before the sheet slides over them.
          showAfterMs={mastery.length > 0 ? MASTERY_READ_MS : undefined}
        />
      )}

      {hasReport && (
        <div className="mt-4 w-full text-left">
          <button
            type="button"
            onClick={() => setShowReport((v) => !v)}
            aria-expanded={showReport}
            className="mx-auto flex min-h-11 items-center gap-1 text-[13px] font-semibold text-foreground underline decoration-border-strong underline-offset-4"
          >
            {t(showReport ? "debrief.hideReport" : "debrief.seeReport")}
            <ChevronDown className={cn("size-4 transition-transform", showReport && "rotate-180")} />
          </button>
          {showReport && debrief && <DebriefReport debrief={debrief} />}
        </div>
      )}
    </div>
  );
}

/** The model-written report, opened from "See your full report". */
function DebriefReport({ debrief, bare = false }: { debrief: ApiSessionDebrief; /** Inside the details: no rule or inset of its own. */ bare?: boolean }) {
  return (
            <div className={bare ? "mt-2.5 space-y-5" : "mt-2 space-y-5 border-t border-border px-1 pt-5 animate-fade-up"}>
              {usefulHeadline(debrief.headline) && debrief.summary && (
                <p className="text-ui text-foreground">
                  <MathText text={debrief.summary} />
                </p>
              )}
              {debrief.sections.map((section) => (
                <section key={section.heading}>
                  <h3 className="mb-1.5 text-sm font-semibold">{section.heading}</h3>
                  {section.body && (
                    <p className="text-ui text-muted-foreground">
                      <MathText text={section.body} />
                    </p>
                  )}
                  {section.bullets && (
                    <ul className="space-y-2">
                      {section.bullets.map((b) => (
                        <li key={b.text} className="flex gap-2.5">
                          <span
                            className={cn(
                              "mt-2 h-1.5 w-1.5 shrink-0 rounded-full",
                              section.tone === "good" ? "bg-success" : section.tone === "improve" ? "bg-red-500" : "bg-accent",
                            )}
                          />
                          <div>
                            <p className="text-ui font-medium">
                              <MathText text={b.text} />
                            </p>
                            {b.detail && (
                              <p className="text-ui text-muted-foreground">
                                <MathText text={b.detail} />
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
  );
}

/**
 * The summary for a session left before the end (purpose audit, finding 3):
 * no cheer, no points, no streak day — what is left and one way back in.
 */
export function SessionUnfinished({
  activities,
  onResume,
  onLeave,
}: {
  activities: SessionActivity[];
  onResume: (activityId: string) => void;
  onLeave: () => void;
}) {
  const { t } = useI18n();
  const { left, minutes, resumeId } = unfinishedSummary(activities);
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center pb-10 pt-6 text-center sm:pt-12" data-debrief="unfinished">
      <Mascot pose="book" className="h-[104px]" />
      <h2 className="mt-5 text-[26px] font-extrabold leading-tight tracking-tight">{t("purpose.unfinishedTitle")}</h2>
      <p className="mt-2 text-ui text-muted-foreground">
        {(left === 1 ? t("purpose.unfinishedSubOne") : t("purpose.unfinishedSub")).replace("{n}", String(left)).replace("{m}", String(minutes))}
      </p>
      {resumeId && (
        <Button size="lg" className="mt-6 w-full sm:w-auto sm:min-w-[260px]" onClick={() => onResume(resumeId)}>
          {t("purpose.keepGoing")}
        </Button>
      )}
      <button type="button" onClick={onLeave} className="mt-3 flex min-h-11 items-center text-[14.5px] font-bold text-muted-foreground hover:text-foreground">
        {t("purpose.leaveForNow")}
      </button>
    </div>
  );
}
