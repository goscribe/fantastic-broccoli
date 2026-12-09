"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import {
  CORE_GRADES,
  EXAMPLE_STATE,
  IB_FAILURE_TEXT,
  IB_MAX,
  clearCalcState,
  ibGap,
  ibResult,
  matchCourse,
  readCalcState,
  saveCalcState,
  targetResult,
  weakestSubject,
  type CalcCourse,
  type CalcState,
  type CoreGrade,
  type IbFailure,
  type IbLevel,
  type IbSubject,
} from "@/lib/grade-calc";
import { courseSignupHref, rememberCourseIntent } from "@/lib/quiz-intent";
import { cn } from "@/lib/utils";

/** 16px text so iOS doesn't zoom into a field on focus. */
const field =
  "h-11 w-full min-w-0 rounded-xl border border-border-strong bg-white px-3 text-[16px] text-foreground transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15";
const label = "text-small font-bold text-muted-foreground";
const card = "rounded-[var(--r-panel,20px)] border border-border bg-white p-4 sm:p-6";

/** Every check the IB calculator makes, in the order the IB lists them. */
const CHECKED: IbFailure[] = ["under24", "coreE", "grade1", "three2s", "four3s", "hlUnder12", "slUnder9", "slUnder5"];

/** Number fields are edited as text (so "7" can be cleared and retyped) and read as numbers. */
type Draft = { [K in keyof CalcState["need"]]: string } & { ibTarget: string };

const toDraft = (s: CalcState): Draft => ({
  course: s.need.course,
  exam: s.need.exam,
  current: String(s.need.current),
  doneWeight: String(s.need.doneWeight),
  remainingWeight: String(s.need.remainingWeight),
  target: String(s.need.target),
  ibTarget: String(s.ib.target),
});

/** What is saved: the edited text read back as numbers (a cleared field saves as the example's). */
function toState(ib: Omit<CalcState["ib"], "target">, draft: Draft): CalcState {
  const or = (v: string, fallback: number) => (Number.isFinite(n(v)) ? n(v) : fallback);
  const ex = EXAMPLE_STATE;
  return {
    ib: { ...ib, target: or(draft.ibTarget, ex.ib.target) },
    need: {
      course: draft.course,
      exam: draft.exam,
      current: or(draft.current, ex.need.current),
      doneWeight: or(draft.doneWeight, ex.need.doneWeight),
      remainingWeight: or(draft.remainingWeight, ex.need.remainingWeight),
      target: or(draft.target, ex.need.target),
    },
  };
}

const n = (s: string) => (s.trim() === "" ? NaN : Number(s));
const pct = (x: number) => `${Number.isInteger(x) ? x : x.toFixed(1)}%`;

export function GradeCalculator({ courses }: { courses: CalcCourse[] }) {
  const [ib, setIb] = useState<{ subjects: IbSubject[]; tok: CoreGrade; ee: CoreGrade }>(EXAMPLE_STATE.ib);
  const [draft, setDraft] = useState<Draft>(() => toDraft(EXAMPLE_STATE));
  /** The subject the IB call to action is about (index), when the visitor picked one; else the weakest. */
  const [picked, setPicked] = useState<number | null>(null);
  /** Their own numbers came back from this browser. */
  const [restored, setRestored] = useState(false);
  const [touched, setTouched] = useState(false);

  // A returning visitor sees their own numbers (read after mount: the page is prerendered with the example).
  useEffect(() => {
    const saved = readCalcState();
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIb({ subjects: saved.ib.subjects, tok: saved.ib.tok, ee: saved.ib.ee });
    setDraft(toDraft(saved));
    setRestored(true);
  }, []);

  // Kept in this browser only, once they have changed something.
  useEffect(() => {
    if (touched) saveCalcState(toState(ib, draft));
  }, [ib, draft, touched]);

  const edit = <T,>(fn: (v: T) => void) => (v: T) => {
    setTouched(true);
    fn(v);
  };
  const setSubject = edit((p: { i: number; s: Partial<IbSubject> }) => setIb((cur) => ({ ...cur, subjects: cur.subjects.map((x, j) => (j === p.i ? { ...x, ...p.s } : x)) })));
  const setDraftField = edit((p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p })));

  const reset = () => {
    clearCalcState();
    setIb(EXAMPLE_STATE.ib);
    setDraft(toDraft(EXAMPLE_STATE));
    setPicked(null);
    setRestored(false);
    setTouched(false);
  };

  const ibCourses = useMemo(() => courses.filter((c) => c.board === "IB"), [courses]);

  return (
    <>
      <datalist id="gc-ib-courses">
        {ibCourses.map((c) => (
          <option key={c.id} value={c.title} />
        ))}
      </datalist>
      <datalist id="gc-all-courses">
        {courses.map((c) => (
          <option key={c.id} value={c.title} />
        ))}
      </datalist>

      {restored && (
        <p className="mb-4 flex flex-wrap items-center gap-x-3 text-small text-muted-foreground">
          <span>Your numbers from last time, kept in this browser.</span>
          <button type="button" onClick={reset} className="min-h-11 font-bold text-foreground underline decoration-border-strong underline-offset-4">
            Reset to the example
          </button>
        </p>
      )}

      <IbSection
        ib={ib}
        target={draft.ibTarget}
        ibCourses={ibCourses}
        picked={picked}
        onPick={setPicked}
        onSubject={(i, s) => setSubject({ i, s })}
        onCore={edit((p: { tok?: CoreGrade; ee?: CoreGrade }) => setIb((cur) => ({ ...cur, ...p })))}
        onTarget={(v) => setDraftField({ ibTarget: v })}
      />

      <NeedSection draft={draft} courses={courses} onChange={setDraftField} />
    </>
  );
}

// ---------- IB ----------

function IbSection({
  ib,
  target,
  ibCourses,
  picked,
  onPick,
  onSubject,
  onCore,
  onTarget,
}: {
  ib: { subjects: IbSubject[]; tok: CoreGrade; ee: CoreGrade };
  target: string;
  ibCourses: CalcCourse[];
  picked: number | null;
  onPick: (i: number) => void;
  onSubject: (i: number, s: Partial<IbSubject>) => void;
  onCore: (p: { tok?: CoreGrade; ee?: CoreGrade }) => void;
  onTarget: (v: string) => void;
}) {
  const result = ibResult(ib);
  const gap = ibGap(result.total, n(target));
  const weakest = weakestSubject(ib.subjects);
  const focus = picked ?? weakest;
  const focusSubject = focus >= 0 ? ib.subjects[focus] : null;
  const focusCourse = focusSubject ? matchCourse(focusSubject.name, ibCourses, "IB") : null;
  const hl = ib.subjects.filter((s) => s.level === "HL").length;

  return (
    <section id="ib" aria-labelledby="ib-title" className="scroll-mt-20">
      <h2 id="ib-title" className="text-[24px] font-extrabold leading-tight tracking-[-0.01em] sm:text-[30px]">
        IB Diploma points
      </h2>
      <p className="mt-1.5 text-ui text-muted-foreground">Your six subjects (1 to 7), plus Theory of Knowledge and the Extended Essay.</p>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-8">
        <div className={card}>
          <div className="grid grid-cols-[minmax(0,1fr)_76px_64px] gap-x-2 gap-y-2.5 sm:grid-cols-[minmax(0,1fr)_88px_76px]">
            <span className={label}>Subject</span>
            <span className={label}>Level</span>
            <span className={label}>Grade</span>
            {ib.subjects.map((s, i) => (
              <SubjectRow key={i} i={i} subject={s} onChange={(p) => onSubject(i, p)} />
            ))}
          </div>
          {(hl < 3 || hl > 4) && <p className="mt-3 text-small text-muted-foreground">A standard diploma has 3 or 4 subjects at HL, so the HL and SL point rules aren&rsquo;t checked for this mix.</p>}

          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-border pt-5">
            <label className="flex min-w-0 flex-col gap-1">
              <span className={label}>TOK</span>
              <select className={field} value={ib.tok} onChange={(e) => onCore({ tok: e.target.value as CoreGrade })}>
                {CORE_GRADES.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className={label}>Extended Essay</span>
              <select className={field} value={ib.ee} onChange={(e) => onCore({ ee: e.target.value as CoreGrade })}>
                {CORE_GRADES.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className={label}>Your target</span>
              <input className={field} type="number" inputMode="numeric" min={1} max={IB_MAX} value={target} onChange={(e) => onTarget(e.target.value)} />
            </label>
          </div>
        </div>

        <div id="ib-result" className={cn(card, "scroll-mt-20 lg:sticky lg:top-24")} aria-live="polite" data-gc-ib-result>
          <div className="flex items-baseline gap-2">
            <span className="text-[52px] font-black leading-none tracking-[-0.03em]">{result.total}</span>
            <span className="text-[20px] font-extrabold text-muted-foreground">/ {IB_MAX}</span>
          </div>
          <p className="mt-1.5 text-ui text-muted-foreground">
            {result.subjectPoints} subject points + {result.core} core {result.core === 1 ? "point" : "points"} (TOK {ib.tok}, EE {ib.ee})
          </p>

          <p className="mt-4 text-[19px] font-extrabold leading-snug">
            {gap.kind === "short" && (
              <>
                {gap.points} more {gap.points === 1 ? "point" : "points"} to reach {Math.round(n(target))}
              </>
            )}
            {gap.kind === "met" && <>That reaches your target of {Math.round(n(target))}{gap.over > 0 ? `, with ${gap.over} to spare` : ""}</>}
            {gap.kind === "invalid" && <>Set a target between 1 and {IB_MAX} to see the gap</>}
          </p>

          <Conditions failures={result.failures} levelsChecked={result.levelsChecked} />

          {focusSubject && (
            <div className="mt-5 border-t border-border pt-5" data-gc-cta="ib">
              <p className="text-ui">
                {picked === null ? "Your lowest grade is " : "You picked "}
                <strong>
                  {focusSubject.name || `Subject ${focus + 1}`} {focusSubject.level}
                </strong>{" "}
                at {focusSubject.grade}.{" "}
                {gap.kind === "short" ? `Each grade up there is a point toward ${Math.round(n(target))}.` : "Each grade up there is a point more."}
              </p>
              <label className="mt-2 flex items-center gap-2 text-small text-muted-foreground">
                <span className="shrink-0">Practise</span>
                <select className={cn(field, "h-10 text-[15px]")} value={focus} onChange={(e) => onPick(Number(e.target.value))}>
                  {ib.subjects.map((s, i) => (
                    <option key={i} value={i}>
                      {(s.name || `Subject ${i + 1}`) + ` ${s.level} (${s.grade})`}
                    </option>
                  ))}
                </select>
              </label>
              <div className="mt-4">
                <CourseCta course={focusCourse} name={focusSubject.name} />
              </div>
            </div>
          )}
          {!focusSubject && <p className="mt-5 border-t border-border pt-5 text-ui">A 7 in every subject. Nothing left to win on the grades.</p>}
        </div>
      </div>
      <PhoneSummary
        total={result.total}
        line={gap.kind === "short" ? `${gap.points} more to reach ${Math.round(n(target))}` : gap.kind === "met" ? "Target reached" : ""}
        failing={result.failures.length > 0}
      />
    </section>
  );
}

/**
 * On a phone the result card sits under six rows of inputs: while the inputs
 * are on screen and the card isn't, a bar at the bottom shows the total and
 * the gap live, and takes them to the card.
 */
function PhoneSummary({ total, line, failing }: { total: number; line: string; failing: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const section = document.getElementById("ib");
    const result = document.querySelector("[data-gc-ib-result]");
    if (!section || !result || typeof IntersectionObserver === "undefined") return;
    let inSection = false;
    let resultSeen = false;
    const update = () => setShow(inSection && !resultSeen);
    const a = new IntersectionObserver(([e]) => {
      inSection = e.isIntersecting;
      update();
    });
    const b = new IntersectionObserver(([e]) => {
      // "Seen" once its top is on screen or above it.
      resultSeen = e.isIntersecting || e.boundingClientRect.top < 0;
      update();
    });
    a.observe(section);
    b.observe(result);
    return () => {
      a.disconnect();
      b.disconnect();
    };
  }, []);
  return (
    <a
      href="#ib-result"
      aria-hidden={!show}
      tabIndex={show ? 0 : -1}
      className={cn(
        "fixed inset-x-3 bottom-3 z-30 flex items-center justify-between gap-3 rounded-2xl border border-border-strong bg-white px-4 py-3 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.35)] transition lg:hidden",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <span className="text-[22px] font-black leading-none">
        {total}
        <span className="text-[15px] font-extrabold text-muted-foreground"> / {IB_MAX}</span>
      </span>
      <span className={cn("min-w-0 truncate text-ui font-bold", failing && "text-rose")}>{failing ? "Failing condition: see result" : line}</span>
      <span className="shrink-0 text-small font-bold text-accent">See result</span>
    </a>
  );
}

function SubjectRow({ i, subject, onChange }: { i: number; subject: IbSubject; onChange: (p: Partial<IbSubject>) => void }) {
  return (
    <>
      <input
        className={field}
        list="gc-ib-courses"
        aria-label={`Subject ${i + 1}`}
        placeholder={`Subject ${i + 1}`}
        value={subject.name}
        maxLength={80}
        onChange={(e) => onChange({ name: e.target.value })}
      />
      <select className={field} aria-label={`Subject ${i + 1} level`} value={subject.level} onChange={(e) => onChange({ level: e.target.value as IbLevel })}>
        <option>HL</option>
        <option>SL</option>
      </select>
      <select className={field} aria-label={`Subject ${i + 1} grade`} value={subject.grade} onChange={(e) => onChange({ grade: Number(e.target.value) })}>
        {[7, 6, 5, 4, 3, 2, 1].map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
    </>
  );
}

/** Which failing conditions were checked, and which of them these grades trip. */
function Conditions({ failures, levelsChecked }: { failures: IbFailure[]; levelsChecked: boolean }) {
  const checked = CHECKED.filter((f) => levelsChecked || !["hlUnder12", "slUnder9", "slUnder5"].includes(f));
  return (
    <div className="mt-4">
      {failures.length === 0 ? (
        <p className="flex items-start gap-2 text-ui font-bold text-success">
          <Check className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden />
          Clear of the failing conditions checked here
        </p>
      ) : (
        <div>
          <p className="text-ui font-bold text-rose">The diploma isn&rsquo;t awarded with these grades:</p>
          <ul className="mt-1.5 space-y-1">
            {failures.map((f) => (
              <li key={f} className="flex items-start gap-2 text-ui">
                <X className="mt-0.5 size-4 shrink-0 text-rose" strokeWidth={3} aria-hidden />
                {IB_FAILURE_TEXT[f]}
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="mt-2 text-small text-muted-foreground">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold">What&rsquo;s checked</summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {checked.map((f) => (
            <li key={f}>{IB_FAILURE_TEXT[f]}</li>
          ))}
        </ul>
        <p className="mt-2">Not checked here: CAS, an N in any part, and academic misconduct. Your coordinator has the final word.</p>
      </details>
    </div>
  );
}

// ---------- What do I need? ----------

function NeedSection({ draft, courses, onChange }: { draft: Draft; courses: CalcCourse[]; onChange: (p: Partial<Draft>) => void }) {
  const r = targetResult({ current: n(draft.current), doneWeight: n(draft.doneWeight), remainingWeight: n(draft.remainingWeight), target: n(draft.target) });
  const exam = draft.exam.trim() || "what's left";
  const course = matchCourse(draft.course, courses);
  const target = n(draft.target);

  return (
    <section id="need" aria-labelledby="need-title" className="mt-14 scroll-mt-20 sm:mt-20">
      <h2 id="need-title" className="text-[24px] font-extrabold leading-tight tracking-[-0.01em] sm:text-[30px]">
        What do I need on my last exam?
      </h2>
      <p className="mt-1.5 text-ui text-muted-foreground">For any course: your average so far, what it&rsquo;s worth, and the overall percentage you want.</p>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-8">
        <div className={cn(card, "grid grid-cols-2 gap-x-3 gap-y-4")}>
          <label className="col-span-2 flex min-w-0 flex-col gap-1">
            <span className={label}>Course</span>
            <input className={field} list="gc-all-courses" maxLength={80} value={draft.course} placeholder="e.g. AP Calculus AB" onChange={(e) => onChange({ course: e.target.value })} />
          </label>
          <NumField label="Your average so far (%)" value={draft.current} onChange={(v) => onChange({ current: v })} />
          <NumField label="Worth (% of the grade)" value={draft.doneWeight} onChange={(v) => onChange({ doneWeight: v })} />
          <label className="flex min-w-0 flex-col gap-1">
            <span className={label}>What&rsquo;s left</span>
            <input className={field} maxLength={80} value={draft.exam} placeholder="e.g. Paper 2" onChange={(e) => onChange({ exam: e.target.value })} />
          </label>
          <NumField label="Worth (% of the grade)" value={draft.remainingWeight} onChange={(v) => onChange({ remainingWeight: v })} />
          <NumField label="Target overall (%)" value={draft.target} onChange={(v) => onChange({ target: v })} />
          <p className="col-span-2 text-small text-muted-foreground">
            Use the percentage your school or board needs for the grade you want. Boundaries change by subject and year, so this page doesn&rsquo;t guess them.
          </p>
        </div>

        <div className={cn(card, "lg:sticky lg:top-24")} aria-live="polite" data-gc-need-result>
          {r.kind === "invalid" && (
            <p className="text-[19px] font-extrabold leading-snug">
              {r.reason === "noRemaining" ? "Give what's left a weight above 0%." : "Enter percentages from 0 to 100."}
            </p>
          )}
          {r.kind === "need" && (
            <>
              <p className="text-ui text-muted-foreground">To finish on {pct(target)} you need at least</p>
              <p className="mt-1 text-[44px] font-black leading-none tracking-[-0.03em]">{pct(r.needed)}</p>
              <p className="mt-2 text-[19px] font-extrabold leading-snug">on {exam}</p>
            </>
          )}
          {r.kind === "impossible" && (
            <>
              <p className="text-[19px] font-extrabold leading-snug">{pct(target)} is out of reach</p>
              <p className="mt-2 text-ui">
                You&rsquo;d need {pct(r.needed)} on {exam}. Even 100% there brings you to {pct(r.max)} overall. Worth checking whether a resit, a retake or coursework still counts.
              </p>
            </>
          )}
          {r.kind === "secured" && (
            <>
              <p className="text-[19px] font-extrabold leading-snug">{pct(target)} is already yours</p>
              <p className="mt-2 text-ui">Even 0% on {exam} leaves you on {pct(r.min)} overall. Every mark there now goes on top.</p>
            </>
          )}
          {r.kind !== "invalid" && (
            <p className="mt-3 text-small text-muted-foreground">
              Your final lands between {pct(r.min)} and {pct(r.max)}.
              {r.totalWeight !== 100 && ` The weights add up to ${pct(r.totalWeight)}, so they're treated as the whole grade.`}
            </p>
          )}

          <div className="mt-5 border-t border-border pt-5" data-gc-cta="need">
            <CourseCta course={course} name={draft.course} />
          </div>
        </div>
      </div>
    </section>
  );
}

function NumField({ label: text, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className={label}>{text}</span>
      <input className={field} type="number" inputMode="decimal" min={0} max={100} step="any" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

// ---------- the call to action ----------

/**
 * Google first, email second. With a catalogue course, the course rides
 * through signup (and the Google round trip) and the first run starts its
 * Quick 5; without one, the usual first run asks.
 */
function CourseCta({ course, name }: { course: CalcCourse | null; name: string }) {
  const keep = () => {
    if (course) rememberCourseIntent(course.id);
  };
  const typed = name.trim();
  return (
    <div>
      <p className="text-[18px] font-extrabold leading-snug">{course ? `Start a free 5-question check on ${course.title}` : "Start a free 5-question check"}</p>
      <p className="mt-1 text-small text-muted-foreground">
        {course
          ? "Make an account and your first 5 questions start straight away, with the reason behind each answer."
          : typed
            ? `Scribe doesn't have a ready-made course for ${typed} yet. After signing up, pick another course or upload your own notes.`
            : "After signing up, pick your course or upload your own notes."}
      </p>
      <GoogleSignInButton newAccount prominent label="Sign up with Google" onStart={keep} className="mt-3" />
      <p className="mt-1.5 flex flex-wrap items-center gap-x-4 text-small text-muted-foreground">
        <span>Free to start · No card needed</span>
        <Link href={courseSignupHref(course?.id)} onClick={keep} className="inline-flex min-h-11 items-center font-bold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
          Sign up with email
        </Link>
      </p>
    </div>
  );
}
