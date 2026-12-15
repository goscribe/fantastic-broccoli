"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { McqActivity } from "@/components/session/mcq-activity";
import { FlashcardActivity } from "@/components/session/flashcard-activity";
import { SessionDebrief } from "@/components/session/session-debrief";
import { SessionFeel, SessionMomentum, useSessionFeelController } from "@/components/session/session-feel";
import { SessionStepLabel } from "@/components/session/session-progress";
import { REWARDS_KEY } from "@/lib/rewards";
import { POINTS_PER_ACTIVITY, POINTS_PER_SESSION, type RewardsSummary } from "@/lib/api/rewards";
import type { ApiSessionDebrief, ApiSessionStats } from "@/lib/api/study-session";
import type { FlashcardContent, McqContent, SessionActivity } from "@/types";

/**
 * Design preview of how answering feels in a session, with fixture data and
 * no network. /design is a dev-only route.
 *
 *   /design/feel             a three-step session in the player's shell: answer
 *                            the questions, or use the buttons under them to
 *                            play each moment on its own (a right answer, a
 *                            wrong one, "+10" to the counter, the session's "+35")
 *   /design/feel?demo=end    the end screen when written answers lost marks: the
 *                            score counts them, so it agrees with "Fix your 2 mistakes"
 *   /design/feel?demo=end&case=quizzes
 *                            the end screen when mistakes are waiting that the
 *                            score cannot see: the line says what it covers
 */
const q = (question: string, options: string[], correctIndex: number, explanation: string) => ({ question, options, correctIndex, explanation });
const ENZYMES: McqContent = {
  type: "mcq",
  questions: [
    q("What does an enzyme do to a reaction's activation energy?", ["Raises it", "Lowers it", "Leaves it unchanged", "Removes it"], 1, "An enzyme gives the reaction a route with a lower activation energy."),
    q("Where does the substrate bind?", ["The active site", "The cell wall", "The nucleus", "The inhibitor"], 0, "The substrate fits the enzyme's active site."),
    q("Above the optimum temperature the rate falls because the enzyme…", ["runs out", "moves slower", "denatures", "becomes a substrate"], 2, "Bonds holding the active site's shape break."),
  ],
};
const INHIBITORS: McqContent = {
  type: "mcq",
  questions: [
    q("A competitive inhibitor binds…", ["the active site", "the substrate", "the product", "nowhere"], 0, "It competes with the substrate for the active site."),
    q("Adding much more substrate to a competitive inhibitor…", ["has no effect", "overcomes the inhibition", "denatures the enzyme", "stops the reaction"], 1, "Substrate out-competes the inhibitor."),
  ],
};
const CARDS: FlashcardContent = {
  type: "flashcard_review",
  cards: [
    { front: "Active site", back: "The part of an enzyme the substrate binds to.", known: null },
    { front: "Denature", back: "Lose the shape of the active site, so the substrate no longer fits.", known: null },
    { front: "Optimum", back: "The temperature or pH at which the rate is highest.", known: null },
  ],
};
const activity = (id: string, type: SessionActivity["type"], title: string, content: SessionActivity["content"], minutes: number, order: number): SessionActivity => ({
  id,
  sessionId: "feel-demo",
  type,
  title,
  order,
  status: "pending",
  estimatedMinutes: minutes,
  content,
});
const PLAN = (run: number): SessionActivity[] => [
  activity(`feel-${run}-quiz`, "mcq", "Quiz: enzymes", ENZYMES, 3, 0),
  activity(`feel-${run}-cards`, "flashcard_review", "Cards: key terms", CARDS, 2, 1),
  activity(`feel-${run}-quiz-2`, "mcq", "Quiz: inhibitors", INHIBITORS, 2, 2),
];
const REWARDS: RewardsSummary = { balance: 120, earned: 160, spent: 40, freezes: 1, maxFreezes: 2, owned: [], theme: null, outfit: null, catalog: [] };

function Play() {
  const queryClient = useQueryClient();
  // Seeded before the first render, so nothing is fetched.
  useState(() => {
    queryClient.setQueryData(REWARDS_KEY, REWARDS);
    return true;
  });
  const [run, setRun] = useState(0);
  const [activities, setActivities] = useState(() => PLAN(0));
  const [open, setOpen] = useState(0);
  const [extra, setExtra] = useState(0);
  const active = activities[open];
  const last = open === activities.length - 1;
  const feel = useSessionFeelController({ quietClean: last });

  /** Finishing a step earns its points once; finishing the last one earns the session's too. */
  const finish = (id: string) => {
    const a = activities.find((x) => x.id === id);
    if (!a || a.status === "completed") return;
    const next = activities.map((x) => (x.id === id ? { ...x, status: "completed" as const } : x));
    setActivities(next);
    feel.api.earn(POINTS_PER_ACTIVITY + (next.every((x) => x.status === "completed") ? POINTS_PER_SESSION : 0));
  };
  const advance = () => {
    if (active) finish(active.id);
    feel.api.settle();
    setOpen((i) => i + 1);
  };
  const restart = () => {
    setRun((r) => r + 1);
    setActivities(PLAN(run + 1));
    setOpen(0);
  };
  const demoAnswer = (outcome: "right" | "wrong") => {
    setExtra((n) => n + 1);
    feel.api.answer({ activityId: "feel-demo-buttons", item: extra, outcome });
  };
  const pill = "inline-flex h-10 items-center rounded-full bg-muted px-4 text-[14px] font-bold text-foreground hover:bg-[var(--edge)]";

  return (
    <SessionFeel value={feel}>
      <div className="flex h-dvh min-h-0 flex-col bg-background">
        <div data-session-bar className="shrink-0 border-b border-border bg-background px-4 sm:px-10">
          <div className="mx-auto flex h-[calc(3.5rem-1px)] w-full max-w-3xl items-center gap-1.5">
            <Link href="/design" aria-label="Back to the design index" className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-faint hover:bg-muted hover:text-foreground">
              <X className="size-[22px]" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col justify-center pr-1">
              <SessionStepLabel activities={activities} activeIndex={open} className="min-h-[13px]" />
            </div>
          </div>
        </div>
        {active && (
          <div className="relative z-10 shrink-0 bg-background px-4 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-3 after:bg-gradient-to-b after:from-background after:to-transparent sm:px-10">
            <SessionMomentum activities={activities} activeIndex={open} onSelect={(i) => setOpen(i)} className="mx-auto w-full max-w-3xl" />
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-16 pt-4 sm:px-10 sm:pt-6">
          <div className="mx-auto w-full max-w-3xl">
            {active ? (
              <>
                <h1 className="mb-4 text-[20px] font-bold leading-[1.3] sm:mb-[18px] sm:text-[23px]">{active.title}</h1>
                {active.type === "mcq" ? (
                  <McqActivity key={active.id} activityId={active.id} content={active.content as McqContent} onAnswer={() => {}} onAllAnswered={() => finish(active.id)} onComplete={advance} hideBack />
                ) : (
                  <FlashcardActivity key={active.id} activityId={active.id} content={active.content as FlashcardContent} onCardResult={() => {}} onComplete={advance} />
                )}
              </>
            ) : (
              <div className="pt-6">
                <p className="text-[24px] font-extrabold leading-tight">That was the session</p>
                <p className="mt-1 text-ui font-semibold text-muted-foreground">The end screen comes next. Its two cases are on their own pages.</p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button type="button" onClick={restart} className={pill}>
                    Play it again
                  </button>
                  <Link href="/design/feel?demo=end" className={pill}>
                    End screen
                  </Link>
                  <Link href="/design/feel?demo=end&case=quizzes" className={pill}>
                    End screen, mistakes the score cannot see
                  </Link>
                </div>
              </div>
            )}
            {active && (
              <section aria-label="Demo controls" className="mt-10 border-t border-border pt-4" data-feel-demo>
                <p className="text-small font-extrabold text-muted-foreground">Play one moment (demo only)</p>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  <button type="button" onClick={() => demoAnswer("right")} className={pill}>
                    Right answer
                  </button>
                  <button type="button" onClick={() => demoAnswer("wrong")} className={pill}>
                    Wrong answer
                  </button>
                  <button type="button" onClick={() => feel.api.earn(POINTS_PER_ACTIVITY)} className={pill}>
                    Activity finished: +{POINTS_PER_ACTIVITY}
                  </button>
                  <button type="button" onClick={() => feel.api.earn(POINTS_PER_ACTIVITY + POINTS_PER_SESSION)} className={pill}>
                    Session finished: +{POINTS_PER_ACTIVITY + POINTS_PER_SESSION}
                  </button>
                  <button type="button" onClick={restart} className={pill}>
                    Start again
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </SessionFeel>
  );
}

const DONE = (a: SessionActivity, draft: Record<string, unknown>): SessionActivity => ({ ...a, status: "completed", draft });
const marking = (achievedPoints: number, totalPoints: number) => ({ points: [], achievedPoints, totalPoints, correct: achievedPoints >= totalPoints });
const WRITTEN: SessionActivity = {
  ...activity("feel-end-worksheet", "worksheet", "Explain: enzymes and pH", { type: "worksheet", steps: [] }, 6, 1),
  status: "completed",
  // Two parts lost marks, one earned them all.
  draft: { markings: { "0-0": marking(2, 4), "0-1": marking(1, 3), "1-0": marking(2, 2) } },
};
const END_ACTIVITIES: Record<string, SessionActivity[]> = {
  // All five quiz answers right; the worksheet lost marks on two parts.
  written: [DONE(activity("feel-end-quiz", "mcq", "Quiz: enzymes", { type: "mcq", questions: [...ENZYMES.questions, ...INHIBITORS.questions] }, 5, 0), { answersByQ: [1, 0, 2, 0, 1] }), WRITTEN],
  // All five right, and two mistakes from work the score does not count (a gap-fill).
  quizzes: [DONE(activity("feel-end-quiz", "mcq", "Quiz: enzymes", { type: "mcq", questions: [...ENZYMES.questions, ...INHIBITORS.questions] }, 5, 0), { answersByQ: [1, 0, 2, 0, 1] })],
};
const END_STATS: Record<string, ApiSessionStats> = {
  written: { activitiesDone: 2, activitiesTotal: 2, answered: 5, correct: 5, accuracy: 1, minutes: 11, points: 45, mistakes: 2, mastery: [] },
  quizzes: { activitiesDone: 1, activitiesTotal: 1, answered: 5, correct: 5, accuracy: 1, minutes: 5, points: 35, mistakes: 2, mastery: [] },
};
const DEBRIEF: ApiSessionDebrief = { headline: "", summary: "", sections: [] };

function End({ which }: { which: "written" | "quizzes" }) {
  const queryClient = useQueryClient();
  const sessionId = `feel-end-${which}`;
  useState(() => {
    queryClient.setQueryData(["session-stats", sessionId], END_STATS[which]);
    queryClient.setQueryData(["session-debrief", sessionId], DEBRIEF);
    queryClient.setQueryData(REWARDS_KEY, REWARDS);
    return true;
  });
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-10">
      <SessionDebrief activities={END_ACTIVITIES[which]} sessionId={sessionId} subjectTitle="Biology" sessionBonus={POINTS_PER_SESSION} onFinish={() => {}} />
    </main>
  );
}

function View() {
  const params = useSearchParams();
  if (params.get("demo") === "end") return <End which={params.get("case") === "quizzes" ? "quizzes" : "written"} />;
  return <Play />;
}

export default function FeelDesignPage() {
  return (
    <Suspense>
      <View />
    </Suspense>
  );
}
