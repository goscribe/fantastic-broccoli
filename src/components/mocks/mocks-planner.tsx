"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, BookOpen, CalendarDays, Check, FileText, Loader2, PenLine, RotateCcw, X, Zap } from "lucide-react";
import { CourseFirst } from "@/components/onboarding/course-first";
import { GoogleSignInButton, AuthDivider } from "@/components/auth/google-sign-in-button";
import { SubjectArt } from "@/components/learn/subject-tile";
import { landingPrimary, landingTextLink } from "@/components/design/landing-page";
import type { CourseSummary } from "@/lib/api/courses";
import { useAuthUser } from "@/lib/api/auth";
import { fetchPlanPreview, trackCampaign } from "@/lib/api/campaign";
import { localToday } from "@/lib/api/exam-planner";
import { familyVars, resolveSubjectFamily } from "@/lib/subject-family";
import { FREE_PLAN_DEFAULTS } from "@/lib/wall";
import {
  DATE_PROBLEM_TEXT,
  DEFAULT_MINUTES,
  KIND_LABEL,
  MAX_DAYS_AHEAD,
  MAX_MOCK_SUBJECTS,
  MINUTE_CHOICES,
  MOCKS_BOARDS,
  addDays,
  dateProblem,
  daysBetween,
  keepPendingPlan,
  planMinutes,
  planCoverage,
  planTimeline,
  previewTaskTitle,
  saveOrder,
  shortDay,
  suggestedMockDate,
  type MockPick,
  type MocksBoard,
  type PlanPreview,
  type PreviewTask,
} from "@/lib/mocks-plan";
import { cn } from "@/lib/utils";
import "@/components/onboarding/first-run.css";

type Step = "subjects" | "dates" | "plan";

const KIND_ICON: Record<PreviewTask["kind"], typeof BookOpen> = { learn: BookOpen, practice: PenLine, review: RotateCcw, quick5: Zap, mock: FileText };
/** Days of the plan shown before "Show every day". */
const FIRST_DAYS = 7;

const famOf = (p: Pick<MockPick, "subject" | "title">) => resolveSubjectFamily(null, p.subject || p.title);

function StepHead({ n, title, done, onChange, children }: { n: number; title: string; done?: boolean; onChange?: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[15px] font-extrabold", done ? "bg-[var(--accent-tint)] text-accent" : "bg-accent text-white")} aria-hidden>
        {done ? <Check className="size-4" strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.01em] sm:text-[24px]">{title}</h2>
        {children}
      </div>
      {onChange && (
        <button type="button" onClick={onChange} className="min-h-11 shrink-0 px-1 text-ui font-bold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
          Change
        </button>
      )}
    </div>
  );
}

/** A picked subject as a small chip in its colour. */
function SubjectChip({ pick, onRemove }: { pick: MockPick; onRemove?: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[var(--tile-a)] py-1 pl-3 pr-1.5 text-[13px] font-extrabold text-white" style={familyVars(famOf(pick)) as CSSProperties}>
      <span className="truncate">
        {pick.title}
        {pick.level ? ` ${pick.level}` : ""}
      </span>
      {onRemove ? (
        <button type="button" onClick={onRemove} aria-label={`Remove ${pick.title}`} className="grid size-6 shrink-0 place-items-center rounded-full bg-white/20 hover:bg-white/35">
          <X className="size-3.5" strokeWidth={3} />
        </button>
      ) : (
        <span className="w-1.5" />
      )}
    </span>
  );
}

export function MocksPlanner({ board }: { board: MocksBoard }) {
  const router = useRouter();
  const { user } = useAuthUser();
  const [step, setStep] = useState<Step>("subjects");
  const [picks, setPicks] = useState<MockPick[]>([]);
  /** Subjects whose suggested date the visitor changed (for `dates_set`). */
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const [minutes, setMinutes] = useState<number>(DEFAULT_MINUTES);
  const [showErrors, setShowErrors] = useState(false);
  const [preview, setPreview] = useState<{ status: "loading" | "ok" | "error"; data?: PlanPreview; key: string } | null>(null);
  const [allDays, setAllDays] = useState(false);
  const [today, setToday] = useState<string | null>(null);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const sectionRef = useRef<Record<Step, HTMLElement | null>>({ subjects: null, dates: null, plan: null });

  useEffect(() => {
    // The visitor's own day (the server render has none).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(localToday());
    trackCampaign("mocks.viewed", { board });
  }, [board]);

  const go = (next: Step) => {
    setStep(next);
    requestAnimationFrame(() => sectionRef.current[next]?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const toggle = (c: Pick<CourseSummary, "id" | "title" | "subject" | "levels">) => {
    setPicks((list) => {
      if (list.some((p) => p.courseId === c.id)) return list.filter((p) => p.courseId !== c.id);
      if (list.length >= MAX_MOCK_SUBJECTS) return list;
      const day = today ?? localToday();
      // The suggested date: the same as the subject picked before it, else the second week of January.
      const date = list[list.length - 1]?.date ?? suggestedMockDate(day);
      return [...list, { courseId: c.id, title: c.title, subject: c.subject, ...(c.levels?.length ? { level: "HL" as const } : {}), date }];
    });
    if (step !== "subjects") setStep("subjects");
  };

  const day = today ?? "";
  const problems = picks.map((p) => (day ? dateProblem(p.date, day) : null));
  const datesOk = picks.length > 0 && problems.every((p) => p === null);
  const previewKey = JSON.stringify([picks.map((p) => [p.courseId, p.level, p.date]), minutes]);

  const build = () => {
    if (!datesOk) {
      setShowErrors(true);
      return;
    }
    const first = saveOrder(picks)[0];
    trackCampaign("mocks.dates_set", { board, subjects: picks.length, daysToFirst: daysBetween(day, first.date), edited: edited.size, minutesPerDay: minutes });
    go("plan");
    if (preview?.key === previewKey && preview.status === "ok") return;
    setPreview({ status: "loading", key: previewKey });
    setAllDays(false);
    fetchPlanPreview({ exams: picks.map((p) => ({ courseId: p.courseId, ...(p.level ? { level: p.level } : {}), date: p.date })), minutesPerDay: minutes })
      .then((data) => {
        setPreview((cur) => (cur?.key === previewKey ? { status: "ok", data, key: previewKey } : cur));
        trackCampaign("mocks.plan_previewed", { board, subjects: picks.length, daysToFirst: daysBetween(day, first.date), minutesPerDay: minutes, planDays: data.days.length });
      })
      .catch(() => setPreview((cur) => (cur?.key === previewKey ? { status: "error", key: previewKey } : cur)));
  };

  /** Keeps the plan in this browser for after signup (home saves it). */
  const keep = (method: "google" | "email" | "login" | "signed_in") => {
    const ok = keepPendingPlan({ board, minutesPerDay: minutes, exams: picks, method });
    setStorageBlocked(!ok);
    if (method !== "signed_in") trackCampaign("mocks.signup_started", { board, subjects: picks.length, method });
    return ok;
  };

  const catalogBoard = MOCKS_BOARDS[board].catalog;
  const pickState = useMemo(() => ({ selected: picks.map((p) => p.courseId), board: catalogBoard, max: MAX_MOCK_SUBJECTS, placeholder: "Search for a course" }), [picks, catalogBoard]);
  const card = "rounded-[var(--r-panel)] border border-border bg-card p-4 shadow-[0_18px_40px_-30px_rgb(22_22_26/0.35)] sm:p-6";
  const freeCap = FREE_PLAN_DEFAULTS.caps.workspaces;

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {/* 1 · Subjects: the onboarding course picker, picking several. */}
      <section ref={(el) => void (sectionRef.current.subjects = el)} aria-labelledby="mocks-subjects" className={cn(card, "scroll-mt-4")} data-step="subjects">
        <div id="mocks-subjects">
          <StepHead n={1} title="Your subjects" done={step !== "subjects" && picks.length > 0} onChange={step !== "subjects" ? () => go("subjects") : undefined}>
            {step === "subjects" ? (
              <p className="mt-1 text-ui text-muted-foreground">Tap every subject you have a mock in (up to {MAX_MOCK_SUBJECTS}).</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {picks.map((p) => (
                  <SubjectChip key={p.courseId} pick={p} />
                ))}
              </div>
            )}
          </StepHead>
        </div>
        {step === "subjects" && (
          <>
            <div className="mt-4">
              <CourseFirst
                lead={[]}
                pick={pickState}
                busyCourseId={null}
                onStartCourse={(c) => toggle(c)}
                onStartTopic={(c) => {
                  if (!picks.some((p) => p.courseId === c.id)) toggle(c);
                }}
                onFreeTopic={() => {}}
              />
            </div>
            {/* Sticky within the step: it never floats over the page's end. */}
            <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-border bg-card/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:-mx-6 sm:px-6">
              {picks.length > 0 && (
                <div className="mb-2.5 flex flex-wrap gap-1.5" aria-live="polite">
                  {picks.map((p) => (
                    <SubjectChip key={p.courseId} pick={p} onRemove={() => toggle({ id: p.courseId, title: p.title, subject: p.subject })} />
                  ))}
                </div>
              )}
              <button
                type="button"
                disabled={picks.length === 0}
                onClick={() => {
                  trackCampaign("mocks.subjects_picked", { board, subjects: picks.length });
                  go("dates");
                }}
                className={cn(landingPrimary, "h-[52px] w-full gap-2 px-6 text-[16px] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto")}
              >
                {picks.length === 0 ? "Pick at least one subject" : `Next: mock dates (${picks.length})`}
                {picks.length > 0 && <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden />}
              </button>
            </div>
          </>
        )}
      </section>

      {/* 2 · Dates and time a day. */}
      {step !== "subjects" && (
        <section ref={(el) => void (sectionRef.current.dates = el)} aria-labelledby="mocks-dates" className={cn(card, "scroll-mt-4")} data-step="dates">
          <div id="mocks-dates">
            <StepHead n={2} title="Your mock dates" done={step === "plan"} onChange={step === "plan" ? () => go("dates") : undefined}>
              {step === "dates" ? (
                <p className="mt-1 text-ui text-muted-foreground">We’ve suggested a date. Change it to the day of each mock.</p>
              ) : (
                <p className="mt-1 text-ui text-muted-foreground">
                  {saveOrder(picks)
                    .map((p) => `${p.title}${p.level ? ` ${p.level}` : ""} ${shortDay(p.date, { day: "numeric", month: "short" })}`)
                    .join(" · ")}{" "}
                  · {minutes} min a day
                </p>
              )}
            </StepHead>
          </div>
          {step === "dates" && (
            <>
              <ul className="mt-4 flex flex-col gap-2.5">
                {picks.map((p, i) => {
                  const problem = showErrors ? problems[i] : null;
                  // A course with levels (IB) was picked with one: SL or HL.
                  const lv = p.level ? ["SL", "HL"] : [];
                  return (
                    <li key={p.courseId} className="subject-tile subject-tile--row relative min-h-0 w-full flex-col !items-stretch gap-2.5 px-4 py-3 sm:flex-row sm:!items-center" style={familyVars(famOf(p)) as CSSProperties}>
                      <SubjectArt family={famOf(p)} />
                      <span className="subject-tile__text relative min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-extrabold leading-snug text-white">{p.title}</span>
                        {lv.length > 1 && (
                          <span className="mt-1.5 inline-flex gap-1 rounded-full bg-black/15 p-1" role="group" aria-label={`${p.title} level`}>
                            {lv.map((l) => (
                              <button
                                key={l}
                                type="button"
                                aria-pressed={p.level === l}
                                onClick={() => setPicks((list) => list.map((x) => (x.courseId === p.courseId ? { ...x, level: l === "SL" ? "SL" : "HL" } : x)))}
                                className={cn("min-h-8 rounded-full px-3 text-[13px] font-extrabold", p.level === l ? "bg-white text-foreground" : "text-white/90 hover:bg-white/15")}
                              >
                                {l}
                              </button>
                            ))}
                          </span>
                        )}
                      </span>
                      <label className="relative flex flex-col gap-1 sm:w-[190px]">
                        <span className="text-[12px] font-extrabold uppercase tracking-[0.04em] text-white/85">
                          Mock date{p.date && !dateProblem(p.date, day || "0000-00-00") ? <span className="normal-case tracking-normal"> · {shortDay(p.date)}</span> : null}
                        </span>
                        <input
                          type="date"
                          value={p.date}
                          min={day ? addDays(day, 1) : undefined}
                          max={day ? addDays(day, MAX_DAYS_AHEAD) : undefined}
                          required
                          aria-invalid={!!problem || undefined}
                          aria-describedby={problem ? `date-err-${p.courseId}` : undefined}
                          onChange={(e) => {
                            const date = e.target.value;
                            setPicks((list) => list.map((x) => (x.courseId === p.courseId ? { ...x, date } : x)));
                            setEdited((s) => new Set(s).add(p.courseId));
                          }}
                          className="h-11 w-full rounded-[12px] border-0 bg-white px-3 text-[16px] font-bold text-foreground"
                        />
                        {problem && (
                          <span id={`date-err-${p.courseId}`} className="rounded-md bg-white px-2 py-0.5 text-[12.5px] font-bold text-rose">
                            {DATE_PROBLEM_TEXT[problem]}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>

              <fieldset className="mt-5">
                <legend className="text-ui font-extrabold">How long can you revise a day?</legend>
                <div className="fr-segment mt-2" role="group" aria-label="Minutes a day">
                  {MINUTE_CHOICES.map((m) => (
                    <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className="fr-segment__item">
                      {m} min
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-small text-muted-foreground">Every day until your last mock. You can change single days later in the planner.</p>
              </fieldset>

              <button type="button" onClick={build} className={cn(landingPrimary, "mt-5 h-[52px] w-full gap-2 px-6 text-[16px] sm:w-auto")}>
                <CalendarDays className="size-[18px]" strokeWidth={2.6} aria-hidden />
                Build my revision plan
              </button>
            </>
          )}
        </section>
      )}

      {/* 3 · The plan, before any signup. */}
      {step === "plan" && (
        <section ref={(el) => void (sectionRef.current.plan = el)} aria-labelledby="mocks-plan" className={cn(card, "scroll-mt-4")} data-step="plan" aria-busy={preview?.status === "loading" || undefined}>
          <div id="mocks-plan">
            <StepHead n={3} title="Your revision plan">
              {preview?.status === "ok" && preview.data && (
                <p className="mt-1 text-ui text-muted-foreground">
                  {preview.data.days.length} days of revision, about {Math.round(planMinutes(preview.data) / 60)} hours in all, mixed across your subjects.
                </p>
              )}
            </StepHead>
          </div>

          {/* Countdown per mock: the server's numbers when it answered, else from the dates alone. */}
          <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {saveOrder(picks).map((p) => {
              const e = preview?.data?.exams.find((x) => x.courseId === p.courseId);
              const left = e?.daysLeft ?? (day ? daysBetween(day, p.date) : 0);
              const coverage = e ? planCoverage(e) : null;
              return (
                <li key={p.courseId} className="subject-tile subject-tile--row relative min-h-[112px] w-full justify-center px-4 py-3" style={familyVars(famOf(p)) as CSSProperties}>
                  <SubjectArt family={famOf(p)} />
                  <span className="subject-tile__text relative block min-w-0">
                    <span className="block truncate text-[15px] font-extrabold leading-snug text-white">{e?.title ?? `${p.title}${p.level ? ` ${p.level}` : ""}`}</span>
                    <span className="mt-0.5 block text-[26px] font-extrabold leading-none tracking-[-0.02em] text-white">
                      {left === 1 ? "1 day" : `${left} days`}
                    </span>
                    <span className="mt-1 block text-[13px] font-bold text-white/90">until the mock, {shortDay(p.date)}</span>
                    {coverage && (
                      <span className="mt-2 block">
                        {/* The whole width of the text, so a full bar reaches the end of the line and reads as full. */}
                        <span className="subject-track block w-full" aria-hidden>
                          <span className="fill-grow" style={{ width: `${coverage.percent}%` }} />
                        </span>
                        <span className="mt-1 block text-[12.5px] font-bold text-white/90">{coverage.label}</span>
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          {preview?.status === "loading" && (
            <div className="mt-5 flex items-center gap-2 text-ui font-bold text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Planning every day up to your mocks…
            </div>
          )}
          {preview?.status === "error" && (
            <div className="mt-5 rounded-[var(--r-card)] bg-muted p-4 text-ui" role="status">
              <p className="font-bold">We couldn’t show the day-by-day plan just now.</p>
              <p className="mt-1 text-muted-foreground">Save it below and Scribe builds it in your planner, or</p>
              <button type="button" onClick={() => { setPreview(null); build(); }} className="mt-2 min-h-11 font-extrabold underline underline-offset-4">
                try again
              </button>
            </div>
          )}
          {preview?.status === "ok" && preview.data && <PlanDays preview={preview.data} picks={picks} all={allDays} onAll={() => setAllDays(true)} />}

          {/* Save: signup keeps the plan; signed in, it goes straight to the planner. */}
          <div className="mt-6 rounded-[var(--r-card)] bg-[var(--accent-tint)] p-4 sm:p-6">
            <h3 className="text-[19px] font-extrabold leading-tight sm:text-[21px]">{user ? "Save it to your planner" : "Save this plan and start today’s first session"}</h3>
            <p className="mt-1.5 text-ui text-foreground/80">
              {user
                ? "Your subjects and mock dates are added, and today’s first task opens."
                : "Your subjects and mock dates come with you, so there’s nothing to type again. Free to start, no card needed."}
            </p>
            {!user && picks.length > freeCap && (
              <p className="mt-2 text-small text-foreground/75">
                The free plan includes {freeCap} subject, so a free account saves the plan for your earliest mock ({saveOrder(picks)[0].title}). A paid plan adds the others.
              </p>
            )}
            <div className="mt-4 flex max-w-[420px] flex-col gap-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    if (keep("signed_in")) router.push("/");
                  }}
                  className={cn(landingPrimary, "h-[52px] w-full gap-2 px-6 text-[16px]")}
                >
                  Save and start
                  <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden />
                </button>
              ) : (
                <>
                  <GoogleSignInButton newAccount prominent label="Save with Google" onStart={() => keep("google")} />
                  <AuthDivider />
                  <Link href="/signup" onClick={() => keep("email")} className={cn(landingPrimary, "h-[52px] w-full gap-2 px-6 text-[16px]")}>
                    Sign up with email
                  </Link>
                  <Link href="/login" onClick={() => keep("login")} className={cn(landingTextLink, "justify-center")}>
                    I already have an account
                  </Link>
                </>
              )}
            </div>
            {storageBlocked && <p className="mt-3 text-small font-bold text-rose">This browser is blocking storage, so the plan can’t come with you. You can add your mocks in the planner after signing up.</p>}
          </div>
        </section>
      )}
    </div>
  );
}

/** The plan day by day: the first week, then every day on request. */
function PlanDays({ preview, picks, all, onAll }: { preview: PlanPreview; picks: MockPick[]; all: boolean; onAll: () => void }) {
  const timeline = useMemo(() => planTimeline(preview), [preview]);
  const shown = all ? timeline : timeline.slice(0, FIRST_DAYS);
  const pickOf = (courseId: string) => picks.find((p) => p.courseId === courseId);
  return (
    <div className="mt-6">
      <h3 className="text-[17px] font-extrabold">{all ? "Every day until your mocks" : "Your first week"}</h3>
      <ol className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
        {shown.map((d) => (
          <li key={d.date} className={cn("min-w-0 rounded-[var(--r-card)] border p-3 sm:p-3.5", d.mocks.length ? "border-accent bg-[var(--accent-tint)]" : "border-border bg-white")}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-ui font-extrabold">{d.date === preview.today ? `Today · ${shortDay(d.date, { day: "numeric", month: "short" })}` : shortDay(d.date)}</span>
              {d.tasks.length > 0 && <span className="text-small font-bold text-muted-foreground">{d.tasks.reduce((n, t) => n + t.minutes, 0)} min</span>}
            </div>
            <ul className="mt-2 flex flex-col gap-1.5">
              {d.mocks.map((m) => (
                <li key={m.courseId} className="flex items-center gap-2.5 text-ui font-extrabold text-accent">
                  <CalendarDays className="size-4 shrink-0" strokeWidth={2.6} aria-hidden />
                  <span className="min-w-0 truncate">Mock: {m.title}</span>
                </li>
              ))}
              {d.tasks.map((t, i) => {
                const Icon = KIND_ICON[t.kind];
                const p = pickOf(t.courseId);
                return (
                  <li key={i} className="flex items-center gap-2.5" style={familyVars(p ? famOf(p) : "general") as CSSProperties}>
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--tile-a)] text-white" aria-hidden>
                      <Icon className="size-3.5" strokeWidth={2.6} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-ui font-bold">{previewTaskTitle(t)}</span>
                      <span className="block truncate text-small text-muted-foreground">
                        {KIND_LABEL[t.kind]} · {p ? `${p.title}${p.level ? ` ${p.level}` : ""}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-small font-bold text-muted-foreground">{t.minutes} min</span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {!all && timeline.length > FIRST_DAYS && (
        <button type="button" onClick={onAll} className="fr-showall mt-3">
          Show every day ({timeline.length})
        </button>
      )}
    </div>
  );
}
