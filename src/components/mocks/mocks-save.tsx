"use client";

/**
 * After signup (or login) from /mocks: the plan the visitor built there is
 * saved with nothing typed again, then today's first task opens. Home shows
 * this instead of the first run while a plan is kept in this browser
 * (lib/mocks-plan), so it works for email signup, Google's round trip and a
 * login alike.
 *
 * Saving is the onboarding's own path: `course.enroll` makes each course a
 * subject (as "Pick your course" does), `planner.saveExam` adds its mock, and
 * `planner.setWeekdayMinutes` the time a day; the planner then builds the
 * same plan the preview showed. Only as many new subjects as the plan's caps
 * allow are made (lib/mocks-plan `planSubjects`), so this never opens the
 * upgrade wall; the rest are named, honestly, with where to add them.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { Cat } from "@/components/design/landing-mocks";
import { SubjectArt } from "@/components/learn/subject-tile";
import { useStartTask } from "@/components/planner/plan-task";
import { landingPrimary, landingTextLink } from "@/components/design/landing-page";
import { coursesApi } from "@/lib/api/courses";
import { fetchPlanCaps } from "@/lib/api/account";
import { fetchPlanToday, saveExam, setWeekdayMinutes, type PlanTask } from "@/lib/api/exam-planner";
import { trackCampaign } from "@/lib/api/campaign";
import { emitTreeChanged } from "@/lib/tree-events";
import { familyVars, resolveSubjectFamily } from "@/lib/subject-family";
import { clearPendingPlan, planSubjects, shortDay, type MockPick, type PendingMocksPlan } from "@/lib/mocks-plan";
import { cn } from "@/lib/utils";

/** sessionStorage key the signup conversion sets (lib/gtag): this tab just made an account. */
const SIGNUP_SENT_KEY = "scribe_signup_conversion_sent";
/** One save per kept plan, even if home mounts twice (React's dev double effects, a fast back). */
const running = new Set<number>();

type State =
  | { phase: "saving"; done: string[] }
  | { phase: "saved"; saved: MockPick[]; skipped: MockPick[]; first: PlanTask | null }
  | { phase: "failed" };

function justSignedUp(): boolean {
  try {
    return window.sessionStorage.getItem(SIGNUP_SENT_KEY) === "1";
  } catch {
    return false;
  }
}

async function save(plan: PendingMocksPlan, onDone: (courseId: string) => void) {
  const [caps, mine, today] = await Promise.all([
    fetchPlanCaps().catch(() => null),
    coursesApi.mine().catch(() => []),
    fetchPlanToday().catch(() => null),
  ]);
  const { save: toSave, skip } = planSubjects(plan.exams, {
    caps: caps?.caps && typeof caps.caps.workspaces === "number" ? caps.caps : null,
    used: caps?.used ?? null,
    owned: mine.map((c) => c.courseId),
  });
  const saved: MockPick[] = [];
  for (const e of toSave) {
    const { workspaceId } = await coursesApi.enroll(e.courseId, e.level);
    // The same mock already in the planner (a second visit to the page): not twice.
    if (!today?.exams.some((x) => x.workspaceId === workspaceId && x.date === e.date)) {
      await saveExam({ workspaceId, date: e.date, kind: "exam", topics: [], confidence: {} });
    }
    saved.push(e);
    onDone(e.courseId);
  }
  await setWeekdayMinutes(Array.from({ length: 7 }, () => plan.minutesPerDay));
  // The plan is rebuilt on this read; today's first planned task is where they start.
  const after = await fetchPlanToday().catch(() => null);
  const first = after?.tasks.find((t) => t.status === "planned") ?? after?.next ?? null;
  return { saved, skipped: skip, first };
}

export function MocksSave({ plan }: { plan: PendingMocksPlan }) {
  const router = useRouter();
  const starter = useStartTask();
  const [state, setState] = useState<State>({ phase: "saving", done: [] });
  const [attempt, setAttempt] = useState(0);
  const tracked = useRef(false);

  useEffect(() => {
    if (running.has(plan.at + attempt)) return;
    running.add(plan.at + attempt);
    if (!tracked.current && attempt === 0) {
      tracked.current = true;
      if (plan.method !== "signed_in") trackCampaign("mocks.signup_completed", { board: plan.board, subjects: plan.exams.length, method: plan.method, newAccount: justSignedUp() });
    }
    save(plan, (id) => setState((s) => (s.phase === "saving" ? { ...s, done: [...s.done, id] } : s)))
      .then(({ saved, skipped, first }) => {
        clearPendingPlan();
        emitTreeChanged();
        trackCampaign("mocks.plan_saved", { board: plan.board, saved: saved.length, skipped: skipped.length, newAccount: justSignedUp() });
        setState({ phase: "saved", saved, skipped, first });
        // Everything fit: straight into today's first session. Something didn't: say so first.
        if (skipped.length === 0) {
          if (first) starter.start(first.id, first.label);
          else router.replace("/planner");
        }
      })
      .catch(() => {
        trackCampaign("mocks.plan_saved", { board: plan.board, failed: true });
        setState({ phase: "failed" });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, attempt]);

  const done = state.phase === "saving" ? state.done : state.phase === "saved" ? state.saved.map((s) => s.courseId) : [];
  const skippedIds = state.phase === "saved" ? state.skipped.map((s) => s.courseId) : [];

  return (
    <div className="design-root app-brand flex flex-1 items-start justify-center bg-white px-4 py-8 sm:py-14">
      <div className="w-full max-w-[520px]">
        <Cat pose={state.phase === "failed" ? "think" : "pencil"} eager className="h-[96px]" />
        <h1 className="mt-4 text-[26px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[30px]" aria-live="polite">
          {state.phase === "failed" ? "We couldn’t save your plan" : state.phase === "saved" ? "Your revision plan is saved" : "Saving your revision plan…"}
        </h1>
        <ul className="mt-5 flex flex-col gap-2">
          {plan.exams.map((e) => {
            const ok = done.includes(e.courseId);
            const skipped = skippedIds.includes(e.courseId);
            return (
              <li key={e.courseId} className={cn("subject-tile subject-tile--row relative min-h-[68px] w-full justify-center px-4 py-2.5", skipped && "opacity-60")} style={familyVars(resolveSubjectFamily(null, e.subject || e.title)) as CSSProperties}>
                <SubjectArt family={resolveSubjectFamily(null, e.subject || e.title)} eager />
                <span className="subject-tile__text relative block min-w-0">
                  <span className="block truncate text-[16px] font-extrabold text-white">
                    {e.title}
                    {e.level ? ` ${e.level}` : ""}
                  </span>
                  <span className="block text-[13px] font-bold text-white/90">{skipped ? "Not added on the free plan" : `Mock ${shortDay(e.date)}`}</span>
                </span>
                {!skipped && (
                  <span className="absolute right-4 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white text-[var(--tile-a)] shadow-sm" role="img" aria-label={ok ? "Saved" : "Saving"}>
                    {ok ? <Check className="size-4" strokeWidth={3} /> : <Loader2 className="size-4 animate-spin" />}
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        {state.phase === "saved" && state.skipped.length > 0 && (
          <div className="mt-5">
            <p className="text-ui text-foreground/80">
              On the free plan, your plan is saved for {state.saved.map((s) => s.title).join(", ")}, your earliest mock{state.saved.length > 1 ? "s" : ""}. A paid plan adds {state.skipped.map((s) => s.title).join(", ")} with their mocks.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
              <button
                type="button"
                onClick={() => (state.first ? starter.start(state.first.id, state.first.label) : router.replace("/planner"))}
                className={cn(landingPrimary, "h-[52px] gap-2 px-6 text-[16px]")}
              >
                {state.first ? "Start today’s session" : "Open my planner"}
                <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden />
              </button>
              <Link href="/pricing" className={cn(landingTextLink, "justify-center")}>
                See plans
              </Link>
            </div>
          </div>
        )}
        {state.phase === "saved" && state.skipped.length === 0 && (
          <p className="mt-5 flex items-center gap-2 text-ui font-bold text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Opening today’s first session…
          </p>
        )}
        {state.phase === "failed" && (
          <div className="mt-5">
            <p className="text-ui text-foreground/80">Your subjects and dates are still here. Check your connection and try again.</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
              <button type="button" onClick={() => { setState({ phase: "saving", done: [] }); setAttempt((a) => a + 1); }} className={cn(landingPrimary, "h-[52px] px-6 text-[16px]")}>
                Try again
              </button>
              <button
                type="button"
                onClick={() => {
                  clearPendingPlan();
                  window.location.assign("/");
                }}
                className={cn(landingTextLink, "justify-center")}
              >
                Skip for now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
