"use client";

import "@/lib/i18n/today";
import "@/lib/i18n/exam-planner";
import "@/app/design/design.css";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, Loader2, Play, Plus, Settings2 } from "lucide-react";
import { Mascot, type MascotPose } from "@/components/rewards/mascot";
import { fetchPlannerWeek, updateStudyPlan } from "@/lib/api/planner";
import { mistakesApi } from "@/lib/api/mistakes";
import { useStartTask } from "@/components/planner/plan-task";
import { PlanSetupWizard } from "@/components/learn/plan-setup-wizard";
import { AddStudyTime } from "@/components/planner/add-study-time";
import { emptyWeekKind, hasPlanSwitch, nextDays } from "@/lib/week-plan";
import { toastError } from "@/lib/toast";
import { actionCopy, actionMark, funnelKind, splitAtPhrase, type HomeAction, type HomeSubject, type HomeSummary } from "@/lib/home-action";
import { dayState, isEmptyWeek, localYmd, plannedLabel, streakDoneDates, weekCells, type DayState, type WeekCell, type WeekItem } from "@/lib/home-week";
import { FAMILY, hueFamilyFor, resolveSubjectFamily } from "@/lib/subject-family";
import { useStreak } from "@/lib/rewards";
import { mixedRoundSubjects } from "@/lib/mistakes";
import { weekdayNames } from "@/lib/exam-planner-view";
import { track } from "@/lib/funnel";
import { openingSession } from "@/lib/start-handoff";
import { beginMistakesWait } from "@/lib/pending-start";
import { useI18n } from "@/lib/i18n";
import { useDaypart } from "@/lib/use-daypart";
import { useAfterFirstPaint } from "@/lib/use-after-paint";
import { canConnectCalendar, examCountdown } from "@/lib/deferred-load";
import { cn } from "@/lib/utils";
import { startSubjectSession } from "@/lib/start-session";
import { depthToApi, studySessionApi } from "@/lib/api/study-session";
import { subjectPregenKey } from "@/lib/pregen-on-view";
import { pregeneratedOnView, usePregenerateOnView } from "@/components/session/use-pregen-on-view";

/** The cat's pose follows what the action asks for. */
const POSE: Record<Exclude<HomeAction["kind"], "upload">, MascotPose> = {
  mistakes: "think",
  plan: "pencil",
  continue: "book",
  next: "book",
  quick5: "book",
};

/**
 * Home's top card: one picture with the next step written on it. The
 * landscape lit for the student's own time of day (tokens.css picks the file
 * from <html data-daypart>; painted in full from the first frame) fills the
 * whole card. On its sky: one sentence with the thing to study marked in
 * highlighter, how long it takes, the screen's one raised purple button and
 * at most one quiet second choice. The cat (its pose follows the step) stands
 * on the grass in front of the hills, never in front of the words. No second
 * surface under the picture. See design.css (.home-card).
 */
function HomeCard({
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
  alert = false,
}: {
  title: string;
  /** The part of the sentence to mark in highlighter (the topic or subject), if it is in it. */
  mark?: string | null;
  meta?: React.ReactNode;
  pose: MascotPose;
  /** The cat's motion class (design.css); it settles into place once by default. */
  motion?: string;
  cta: string;
  onCta: () => void;
  busy?: boolean;
  icon?: "play" | "none";
  /** One quiet second choice (a link or button with `home-card__second`). */
  second?: React.ReactNode;
  /** The sentence is an error to announce. */
  alert?: boolean;
}) {
  const [before, marked, after] = splitAtPhrase(title, mark);
  return (
    <div className="home-card-wrap">
      <div role={alert ? "alert" : undefined} className="hero-card home-card" data-testid="today-card">
        <div aria-hidden className="hero-field" />
        <div className="home-card__words">
          <h2 id="today-title" title={title} className="home-card__title">
            {before}
            {marked && <span className="hl-mark">{marked}</span>}
            {after}
          </h2>
          {meta && <p className="home-card__meta">{meta}</p>}
          <div className="home-card__actions">
            <button type="button" disabled={busy} onClick={onCta} className="home-card__cta btn-chunky">
              {busy ? <Loader2 className="size-4 shrink-0 animate-spin" /> : icon === "play" ? <Play className="size-4 shrink-0" fill="currentColor" aria-hidden /> : null}
              <span className="min-w-0">{cta}</span>
            </button>
            {second}
          </div>
        </div>
        <div className="home-card__cat" aria-hidden>
          <span className="hero-field__ground" />
          <Mascot pose={pose} className={cn("block h-full", motion)} priority />
        </div>
      </div>
    </div>
  );
}

/** The top of home: the greeting (the page's h1, on the white page) and under it the card. `children` is the card. */
function HomeTopFrame({ greeting, children }: { greeting: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby="today-title" className="flex flex-col">
      <h1 className="page-h1 mb-3 text-balance sm:mb-4">{greeting}</h1>
      {children}
    </section>
  );
}

/** The summary failed: the card says so, with Retry as its one button. */
export function HomeTopError({ greeting, onRetry, retrying }: { greeting: string; onRetry: () => void; retrying: boolean }) {
  const { t } = useI18n();
  return (
    <HomeTopFrame greeting={greeting}>
      <HomeCard
        alert
        title={t("today.loadError")}
        meta={t("today.loadErrorBody")}
        pose="think"
        motion="cat-bob"
        cta={t("today.retry")}
        icon="none"
        busy={retrying}
        onCta={onRetry}
      />
    </HomeTopFrame>
  );
}

/**
 * Home's top: the greeting and the card with today's one action (what to do,
 * where, how long, one button). The action comes from `home.summary` and
 * renders at once. It is the first thing on the page at every width, phones
 * included: the step is where the eye lands, not docked at the bottom of the
 * screen. The week, due counts, the streak and points live further down the
 * page and in the rail, not here.
 */
export function HomeTop({
  greeting,
  summary,
  uploading,
  onUpload,
}: {
  greeting: string;
  summary: HomeSummary;
  uploading: boolean;
  onUpload: () => void;
}) {
  const { t } = useI18n();
  const { action } = summary;

  if (action.kind === "upload") {
    return (
      <HomeTopFrame greeting={greeting}>
        <HomeCard
          title={t("today.uploadTitle")}
          meta={t("today.uploadSub")}
          pose="wave"
          cta={uploading ? t("today.uploading") : t("today.uploadCta")}
          icon="none"
          busy={uploading}
          onCta={() => {
            track("home.today_tapped", { action: "upload" });
            onUpload();
          }}
          second={
            <Link href="/new-subject" className="home-card__second">
              {t("today.uploadAlt")}
            </Link>
          }
        />
      </HomeTopFrame>
    );
  }

  return (
    <HomeTopFrame greeting={greeting}>
      <TodayStep action={action} />
    </HomeTopFrame>
  );
}

/** Today's one action on the card: the sentence, how long, one button. */
function TodayStep({ action }: { action: Exclude<HomeAction, { kind: "upload" }> }) {
  const { t } = useI18n();
  const router = useRouter();
  const daypart = useDaypart();
  const starter = useStartTask();
  const [busy, setBusy] = useState(false);
  const copy = actionCopy(action, t);
  // A mixed mistakes round names its subjects (its own small request; the sentence and button never wait for it).
  const mixed = action.kind === "mistakes" && !action.subject;
  const { data: mistakes } = useQuery({
    queryKey: ["mistakes-summary", null],
    queryFn: () => mistakesApi.summary(),
    enabled: mixed,
    retry: 1,
    staleTime: 30_000,
  });
  const names = mixed && mistakes ? mixedRoundSubjects(mistakes.subjects) : "";

  // Today's step is a Quick 5: it is written while Home is read, so the tap opens question 1 (lib/pregen-on-view.ts).
  // The same input as the start below, so that start claims it.
  const quick5Input =
    action.kind === "quick5"
      ? { workspaceId: action.workspaceId, title: action.subject || t("today.quick5Cta"), depth: "light" as const, durationMinutes: 5, quickStart: true, topics: action.topics ?? undefined }
      : null;
  usePregenerateOnView(quick5Input ? subjectPregenKey(quick5Input.workspaceId, quick5Input.title, quick5Input.topics) : null, () =>
    quick5Input ? studySessionApi.pregenerate({ ...quick5Input, depth: depthToApi.light }) : Promise.resolve(null),
  );

  const go = async () => {
    track("home.today_tapped", { action: funnelKind(action) }, ("workspaceId" in action && action.workspaceId) || undefined);
    if (action.kind === "plan") return void starter.start(action.taskId);
    if (action.kind !== "quick5") {
      // An existing session: no spinner, its question's outline while the session page loads.
      if (action.kind === "continue" || action.kind === "next") openingSession(action.sessionId, { title: action.title, likelyReady: true });
      // A mistakes round is built on the one wait from here on (app/mistakes/practice).
      else if (action.kind === "mistakes") beginMistakesWait();
      else setBusy(true);
      return router.push(action.href);
    }
    if (!quick5Input) return;
    // Straight to the one wait (lib/session-wait.ts): no spinning button while it is made.
    // Written ahead on view (pregen): the question's outline instead, then question 1.
    const pregenKey = subjectPregenKey(quick5Input.workspaceId, quick5Input.title, quick5Input.topics);
    startSubjectSession(router, quick5Input, { prepare: true, likelyReady: pregeneratedOnView(pregenKey) });
  };

  return (
    <HomeCard
      title={copy.title}
      mark={actionMark(action, t)}
      meta={`${names ? `${t("home.mixedIn").replace("{list}", names)} · ` : ""}${copy.meta}`}
      // In the small hours the cat is asleep on its feet.
      pose={daypart === "late" ? "sleep" : POSE[action.kind]}
      cta={copy.cta}
      busy={busy || !!starter.startingId}
      onCta={() => void go()}
    />
  );
}

/** A subject's deep colour (the family's `a`, as on its tile), by workspace id. */
function useSubjectColours(subjects: HomeSubject[]): Map<string, string> {
  return useMemo(
    () => new Map(subjects.map((s) => [s.id, FAMILY[hueFamilyFor(resolveSubjectFamily(s.subjectFamily, s.title), s.id)].a])),
    [subjects],
  );
}

/**
 * The week's study plan, on the white page under the card: a line saying
 * how much is planned (and the next exam), then seven days. Every study time
 * is a chip in its subject's colour. Wide: seven day cards in a row, today's
 * outlined in ink; a day the streak counted gets the streak's tick, a day
 * that passed with its plan undone goes grey and dashed, a free day shows the
 * cat asleep. Narrow: seven day pills (a dot per subject, the tick, today
 * dark), with today's times, or the day you tap, listed below. No plan yet:
 * one slim row instead of an empty grid: with "Plan my weeks for me" off (the
 * default) it says nothing is planned and offers to add a study time or to let
 * Scribe plan the week; an older server gets the row to set the week up.
 * Today's one action is not here: it is on the card above.
 *
 * `planner.getWeek` is asked for only after the page has painted, and never
 * holds the action back.
 */
export function WeekPlan({ subjects, nextExam }: { subjects: HomeSubject[]; nextExam: HomeSummary["nextExam"] }) {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const router = useRouter();
  // The week waits for the top of the page to paint: home's first paint never waits on, or competes with, the planner.
  const afterPaint = useAfterFirstPaint();
  const week = useQuery({ queryKey: ["planner", undefined], queryFn: () => fetchPlannerWeek(), retry: 1, enabled: afterPaint });
  // The rail's own streak request (same key): which days counted. The card never waits for it.
  const { data: streak } = useStreak();
  const colours = useSubjectColours(subjects);
  // `?setup=1` (back from connecting Google Calendar) opens the week's setup, as the timetable on home always did.
  const [setupOpen, setSetupOpen] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("setup") === "1");
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [turningOn, setTurningOn] = useState(false);
  const today = localYmd(new Date());
  const cells = weekCells(today, week.data?.days);
  const done = streakDoneDates(streak?.week);
  const empty = isEmptyWeek(week.data?.days);
  const names = weekdayNames(locale, "short");
  const narrow = weekdayNames(locale, "narrow");
  // The countdown comes with home.summary; home no longer loads the exam planner for it.
  const countdown = examCountdown(nextExam, t);
  const closeSetup = () => {
    setSetupOpen(false);
    if (new URLSearchParams(window.location.search).get("setup")) router.replace("/");
  };

  const summaryRest = [
    // An empty week says so in its own row below, not here as well.
    week.data && week.data.plannedMinutes > 0 ? t("week.planned").replace("{h}", plannedLabel(week.data.plannedMinutes)) : null,
    countdown,
  ]
    .filter(Boolean)
    .join(" · ");
  const summaryLine = [t("week.title"), summaryRest].filter(Boolean).join(" · ");
  const quietLink = "text-small font-extrabold text-foreground underline decoration-foreground/30 underline-offset-[3px] hover:decoration-foreground";
  const openPlanner = (
    <Link href="/planner" onClick={() => track("home.today_tapped", { action: "planner" })} className={cn(quietLink, "flex min-h-11 shrink-0 items-center rounded-[var(--r-control)] px-1.5")}>
      {t("week.open")}
    </Link>
  );
  const wizard = setupOpen && week.data && (
    <PlanSetupWizard
      plan={week.data.plan}
      onClose={closeSetup}
      onSaved={() => {
        closeSetup();
        void qc.invalidateQueries({ queryKey: ["planner"] });
      }}
    />
  );

  const adder = adding && week.data && (
    <AddStudyTime days={nextDays(today)} windowStart={week.data.plan.windowStart} subjects={subjects} onClose={() => setAdding(false)} />
  );
  const addLink = (
    <button type="button" onClick={() => setAdding(true)} className={cn(quietLink, "min-h-11 rounded-[var(--r-control)] px-0.5 text-left")}>
      {t("week.add")}
    </button>
  );
  // "Let Scribe plan it" turns "Plan my weeks for me" on; the week then fills in from the planner.
  const letScribe = async () => {
    setTurningOn(true);
    try {
      await updateStudyPlan({ autoPlan: true });
      await qc.invalidateQueries({ queryKey: ["planner"] });
    } catch (e) {
      toastError(e, t("week.letScribeFailed"));
    } finally {
      setTurningOn(false);
    }
  };

  if (empty) {
    const kind = emptyWeekKind(week.data ?? {});
    const title = kind === "legacy" ? t("week.emptyTitle") : t("week.nothingTitle");
    // No plan yet: one slim row instead of an empty grid, with the planner a tap away.
    return (
      <section aria-label={title} className="life-card flex items-start gap-3 px-4 py-3.5 sm:items-center">
        <CalendarDays className="mt-0.5 size-6 shrink-0 text-muted-foreground sm:mt-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-ui font-extrabold">{title}</h2>
          {kind !== "own" && <p className="mt-0.5 text-caption leading-snug text-muted-foreground">{t(kind === "auto" ? "week.autoBody" : "week.emptyBody")}</p>}
          <div className="-mb-1.5 mt-0.5 flex flex-wrap items-center gap-x-4">
            {kind !== "legacy" && addLink}
            {kind === "own" ? (
              <button type="button" disabled={turningOn} onClick={() => void letScribe()} className={cn(quietLink, "inline-flex min-h-11 items-center gap-1.5 rounded-[var(--r-control)] px-0.5 text-left disabled:opacity-60")}>
                {turningOn && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                {t("week.letScribe")}
              </button>
            ) : (
              <button type="button" onClick={() => setSetupOpen(true)} className={cn(quietLink, "min-h-11 rounded-[var(--r-control)] px-0.5 text-left")}>
                {t("week.setup")}
              </button>
            )}
            {openPlanner}
            {canConnectCalendar(week.data?.calendar) && (
              <Link href="/planner?connect=1" className="inline-flex min-h-11 items-center gap-1.5 text-small font-bold text-muted-foreground hover:underline">
                <Image src="/design/gcal.svg" alt="" width={16} height={16} className="size-4" />
                {t("week.connect")}
              </Link>
            )}
          </div>
        </div>
        {wizard}
        {adder}
      </section>
    );
  }

  const todayCell = cells.find((c) => c.isToday);
  const pickedCell = picked ? cells.find((c) => c.date === picked && !c.isToday) : undefined;

  return (
    <section aria-labelledby="week-title" className="@container">
      <div className="flex items-center justify-between gap-2">
        {/* Narrow: the count and the countdown go on their own line, never cut short. */}
        <div className="min-w-0 @2xl:flex @2xl:items-baseline @2xl:gap-2">
          <h2 id="week-title" className="text-[20px] font-extrabold">
            {t("week.title")}
          </h2>
          {summaryRest && <p className="text-small font-semibold text-muted-foreground @2xl:truncate @2xl:text-ui">{summaryRest}</p>}
        </div>
        <div className="-mr-1.5 flex shrink-0 items-center">
          {/* The calendar's own icon; an empty week offers it in words in its row instead. */}
          {canConnectCalendar(week.data?.calendar) && (
            <Link href="/planner?connect=1" title={t("week.connect")} aria-label={t("week.connect")} className="grid size-11 place-items-center rounded-full hover:bg-muted">
              <Image src="/design/gcal.svg" alt="" width={18} height={18} className="size-[18px]" />
            </Link>
          )}
          {/* An older server places every study time itself: adding one comes with the switch. */}
          {week.data && hasPlanSwitch(week.data) && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              aria-label={t("week.add")}
              title={t("week.add")}
              className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Plus className="size-[18px]" />
            </button>
          )}
          {week.data && (
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              aria-label={t("week.settings")}
              title={t("week.settings")}
              className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Settings2 className="size-[18px]" />
            </button>
          )}
          {openPlanner}
        </div>
      </div>

      {/* The planner could not answer: the line above (and the way into the planner) is all there is. */}
      {!week.isError && (
        <ol className="mt-2 grid grid-cols-7 gap-1 @2xl:mt-3 @2xl:gap-1.5" aria-label={summaryLine}>
          {cells.map((c) => (
            <DayCell
              key={c.date}
              cell={c}
              state={dayState(c, done)}
              colours={colours}
              name={names[c.dow]}
              letter={narrow[c.dow]}
              loading={!week.data}
              picked={c.isToday ? !pickedCell : picked === c.date}
              onPick={() => setPicked(c.isToday || picked === c.date ? null : c.date)}
            />
          ))}
          {/* Narrow: the day you tapped, or today's own times, under the pills. */}
          {pickedCell ? (
            <li className="col-span-full mt-1 @2xl:hidden">
              <PickedDay cell={pickedCell} state={dayState(pickedCell, done)} colours={colours} heading={`${names[pickedCell.dow]} ${pickedCell.day}`} />
            </li>
          ) : (
            todayCell &&
            todayCell.items.length > 0 && (
              <li className="col-span-full mt-1 @2xl:hidden">
                <AlsoToday cell={todayCell} colours={colours} />
              </li>
            )
          )}
        </ol>
      )}
      {wizard}
      {adder}
    </section>
  );
}

/**
 * One study time as a chip in its subject's colour (a session opens itself,
 * review the flashcards, the rest the planner). Review blocks and times with
 * no subject are neutral; on a missed day every chip is. `inline`: the time
 * and title on one line (today's other times, a picked day on phones).
 *
 * In a day card the chip is narrow, so a word is never split: the title
 * wraps only between words, a word too wide for the chip ends in an
 * ellipsis instead of breaking, and the title stops at two lines. A review block says "Cards" there. The full title is in the
 * tooltip and the accessible name.
 */
function ItemChip({ item, colour, muted = false, inline = false }: { item: WeekItem; colour?: string; muted?: boolean; inline?: boolean }) {
  const { t, locale } = useI18n();
  const plain = muted || !colour;
  const label = !inline && item.kind === "review" ? t("week.cardsShort") : item.title;
  const full = `${item.time} ${item.title}`;
  return (
    <Link
      href={item.href}
      // A study time on the week is a way into today's work too (funnel: which way in gets taken).
      onClick={() => track("home.today_tapped", { action: "week_item" }, item.workspaceId)}
      title={full}
      aria-label={full}
      className={cn("week-chip min-w-0 text-left", plain && "week-chip--plain", inline ? "inline-flex min-h-11 max-w-full items-center gap-1.5 px-3 py-1" : "block px-1.5 py-1.5", muted && "text-muted-foreground")}
      style={plain ? undefined : ({ ["--chip" as string]: colour } as React.CSSProperties)}
    >
      <span className={cn("shrink-0 font-bold tabular-nums", inline ? "text-caption" : "block text-[10px] leading-tight")}>{item.time}</span>
      {inline ? (
        <span className="truncate text-caption font-extrabold">{label}</span>
      ) : (
        <span lang={locale} className="week-chip__title line-clamp-2 text-caption font-extrabold leading-[1.2]">
          {label.split(/\s+/).filter(Boolean).map((w, i) => (
            <span key={i}>
              {i > 0 && " "}
              <span className="week-chip__word">{w}</span>
            </span>
          ))}
        </span>
      )}
    </Link>
  );
}

const colourOf = (item: WeekItem, colours: Map<string, string>) => (item.kind === "review" || !item.workspaceId ? undefined : colours.get(item.workspaceId));

/** The streak's tick on a day that counted. */
function DoneTick({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span role="img" aria-label={t("week.dayDone")} className={cn("week-tick grid shrink-0 place-items-center rounded-full", className)}>
      <Check className="size-[65%]" strokeWidth={3.5} />
    </span>
  );
}

/** A free day: the word, and on a free day still to come the cat asleep (one nap, not a row of them on a past week). */
function FreeDay({ nap, className }: { nap: boolean; className?: string }) {
  const { t } = useI18n();
  return (
    <div className={cn("flex flex-col items-center", className)}>
      <span className="self-start pl-1 text-caption font-bold text-muted-foreground">{t("week.free")}</span>
      {nap && <Image src="/design/cat3-sleep.webp" alt="" width={401} height={400} unoptimized className="mt-auto h-10 w-auto pt-1" />}
    </div>
  );
}

/** Phones: the day you tapped, its times as chips. */
function PickedDay({ cell, state, colours, heading }: { cell: WeekCell; state: DayState; colours: Map<string, string>; heading: string }) {
  const { t } = useI18n();
  return (
    <div className={cn("week-cell rounded-[var(--r-control)] px-3.5 py-2.5", state === "missed" && "week-cell--missed")}>
      <div className="flex items-center justify-between gap-2 text-small font-extrabold">
        <span className="flex items-center gap-1.5">
          {heading}
          {state === "done" && <DoneTick className="size-4" />}
          {state === "missed" && <span className="text-caption font-bold text-muted-foreground">· {t("week.dayMissed")}</span>}
        </span>
        {cell.minutes > 0 && <span className="text-caption font-bold text-muted-foreground">{plannedLabel(cell.minutes)}</span>}
      </div>
      {cell.items.length === 0 ? (
        <p className="mt-0.5 text-caption font-bold text-muted-foreground">{t("week.free")}</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {cell.items.map((s) => (
            <li key={s.id} className="min-w-0 max-w-full">
              <ItemChip item={s} colour={colourOf(s, colours)} muted={state === "missed"} inline />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Narrow: today's study times under the pills, as chips ("Also today: 17:00 Cell transport, 18:00 Flashcards"); the action itself is on the card. */
function AlsoToday({ cell, colours }: { cell: WeekCell; colours: Map<string, string> }) {
  const { t } = useI18n();
  if (cell.items.length === 0) return null;
  return (
    <div className="week-cell flex flex-wrap items-center gap-1.5 rounded-[var(--r-control)] px-3.5 py-2.5">
      <p className="mr-0.5 text-caption font-bold text-muted-foreground">{t("week.alsoToday")}</p>
      <ul className="contents">
        {cell.items.map((s) => (
          <li key={s.id} className="min-w-0 max-w-full">
            <ItemChip item={s} colour={colourOf(s, colours)} inline />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A day of the week. Narrow: a pill (letter, date, a dot per subject, the
 * streak's tick on a day that counted) that shows the day's times below the
 * row; today's pill is the dark one. Wide: a hairline card with the day's
 * times as chips, today's outlined in ink with its name on a dark label.
 */
function DayCell({
  cell,
  state,
  colours,
  name,
  letter,
  loading,
  picked,
  onPick,
}: {
  cell: WeekCell;
  state: DayState;
  colours: Map<string, string>;
  name: string;
  letter: string;
  loading: boolean;
  picked: boolean;
  onPick: () => void;
}) {
  const { t } = useI18n();
  const missed = state === "missed";
  // One dot per subject that day (review blocks share one neutral dot), at most three.
  const dots = [...new Set(cell.items.map((s) => (missed ? "" : colourOf(s, colours) ?? "")))].slice(0, 3);
  const shown = cell.items.slice(0, 2);
  return (
    <li
      className={cn(
        // Narrow: the li dissolves, the pill carries the look.
        "week-day contents @2xl:relative @2xl:flex @2xl:min-h-[132px] @2xl:min-w-0 @2xl:flex-col @2xl:rounded-[var(--r-control)] @2xl:p-1.5 @2xl:pt-2",
        missed && "week-day--missed",
        cell.isToday && "week-day--today",
      )}
    >
      {/* Narrow pill. */}
      <button
        type="button"
        onClick={onPick}
        aria-pressed={picked}
        aria-label={`${name} ${cell.day}${cell.minutes ? ` · ${plannedLabel(cell.minutes)}` : ""}${state === "done" ? ` · ${t("week.dayDone")}` : missed ? ` · ${t("week.dayMissed")}` : ""}`}
        className={cn(
          "week-pill relative flex h-[58px] flex-col items-center justify-center rounded-xl text-[11px] font-bold @2xl:hidden",
          cell.isToday ? "week-pill--today" : "week-cell",
          missed && "week-cell--missed",
          picked && !cell.isToday && "outline outline-2 outline-offset-1 outline-foreground",
        )}
      >
        <span className={cn(!cell.isToday && "text-muted-foreground")}>{letter}</span>
        <span className={cn("text-ui font-extrabold leading-tight", missed && "text-muted-foreground")}>{cell.day}</span>
        <span className="mt-1 flex h-1.5 items-center gap-[3px]">
          {dots.map((c) => (
            <span
              key={c || "plain"}
              className={cn("size-1.5 rounded-full", !c && "bg-current opacity-45", cell.isToday && c && "ring-[1.5px] ring-current")}
              style={c ? { background: c } : undefined}
            />
          ))}
        </span>
        {state === "done" && <DoneTick className="absolute -right-1 -top-1 size-[17px]" />}
      </button>
      {/* Wide card header. */}
      <div className="hidden pl-1 @2xl:block">
        <span className={cn("inline-block max-w-full truncate align-top text-caption font-extrabold", missed && "text-muted-foreground", cell.isToday && "week-today -ml-1 rounded-md px-1.5 py-px")}>
          {name} {cell.day}
        </span>
        {/* A sticker on the card's corner, so the day's name keeps its room. */}
        {state === "done" && <DoneTick className="absolute -right-1.5 -top-1.5 size-5" />}
      </div>
      <div className="hidden min-w-0 flex-1 flex-col @2xl:mt-1.5 @2xl:flex">
        {loading ? (
          <>
            <span className="block h-9 rounded-[10px] bg-muted" />
            <span className="mt-1.5 block h-9 w-4/5 rounded-[10px] bg-muted/60" />
          </>
        ) : cell.items.length === 0 ? (
          <FreeDay nap={!cell.past && !cell.isToday} className="flex-1" />
        ) : (
          <>
            {missed && <span className="-mt-1 mb-1 pl-1 text-caption font-bold text-muted-foreground">{t("week.dayMissed")}</span>}
            <ul className="flex flex-col gap-1.5">
              {shown.map((s) => (
                <li key={s.id}>
                  <ItemChip item={s} colour={colourOf(s, colours)} muted={missed} />
                </li>
              ))}
            </ul>
            {cell.items.length > shown.length && (
              <Link href="/planner" onClick={() => track("home.today_tapped", { action: "planner" })} className="mt-1 block rounded-md px-0.5 text-caption font-extrabold text-muted-foreground hover:text-foreground hover:underline">
                {t("week.more").replace("{n}", String(cell.items.length - shown.length))}
              </Link>
            )}
          </>
        )}
      </div>
    </li>
  );
}
