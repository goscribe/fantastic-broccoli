"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { ConjugationActivity } from "@/components/session/conjugation-activity";
import { LongAnswerActivity } from "@/components/session/long-answer-activity";
import { SubjectWriting } from "@/components/learn/subject-writing";
import type { ApiWrittenPiece } from "@/lib/api/study-session";
import { markTableLocally } from "@/lib/language-answer";
import type { PartMarking, WorksheetContent } from "@/types";

/**
 * Design preview of the language activities in the session player's shell:
 * a Spanish conjugation table (?view=conjugation), a timed writing task
 * (?view=writing, ?view=timesup), its marked version (?view=marked) and the
 * subject page's "Your writing" list (?view=pieces). The content is what the
 * planner writes for "Spanish -ar, -er, and -ir Verbs"; marking is local.
 * /design is a dev-only route.
 */
const TABLES: WorksheetContent = {
  type: "worksheet",
  format: "conjugation",
  targetLanguage: "es",
  accents: "á é í ó ú ñ ü",
  steps: [
    {
      title: "hablar — to speak (present)",
      intro: "*Hablamos español en clase.* (We speak Spanish in class.)",
      parts: [
        {
          label: "a",
          type: "conjugation",
          prompt: "Conjugate hablar (to speak) in the present.",
          marks: 4,
          table: {
            verb: "hablar",
            meaning: "to speak",
            tense: "present",
            language: "es",
            rows: [
              { pronoun: "yo", answer: "hablo", given: true },
              { pronoun: "tú", answer: "hablas" },
              { pronoun: "él/ella/usted", answer: "habla" },
              { pronoun: "nosotros/nosotras", answer: "hablamos", given: true },
              { pronoun: "vosotros/vosotras", answer: "habláis", optional: true },
              { pronoun: "ellos/ellas/ustedes", answer: "hablan" },
            ],
          },
        },
      ],
    },
    {
      title: "comer — to eat (present)",
      parts: [
        {
          label: "a",
          type: "conjugation",
          prompt: "Conjugate comer (to eat) in the present.",
          table: {
            verb: "comer",
            meaning: "to eat",
            tense: "present",
            language: "es",
            rows: [
              { pronoun: "yo", answer: "como", given: true },
              { pronoun: "tú", answer: "comes" },
              { pronoun: "él/ella/usted", answer: "come" },
              { pronoun: "nosotros/nosotras", answer: "comemos" },
              { pronoun: "vosotros/vosotras", answer: "coméis", optional: true },
              { pronoun: "ellos/ellas/ustedes", answer: "comen" },
            ],
          },
        },
      ],
    },
  ],
};

const WRITING: WorksheetContent = {
  type: "worksheet",
  format: "timed_writing",
  timeLimitMinutes: 8,
  targetLanguage: "es",
  accents: "á é í ó ú ñ ü ¿ ¡",
  writing: { language: "es", languageName: "Spanish", level: "A1", minWords: 50, maxWords: 80 },
  steps: [
    {
      title: "Timed writing",
      parts: [
        {
          label: "a",
          type: "essay",
          prompt: "Write a short message to a new friend about your day.\n\n- what you eat\n- where you live\n- what languages you speak",
          marks: 6,
          answer: "¡Hola! Me llamo Ana y vivo en Sevilla. Por la mañana como pan con tomate y bebo café. En el colegio hablo español e inglés. Mis amigos y yo comemos juntos y hablamos mucho.",
          markScheme: {
            points: [
              { point: 2, requirements: "Task completion: covers what you eat; where you live; what languages you speak, in Spanish, at about the suggested length." },
              { point: 2, requirements: "Range: uses varied vocabulary and more than one verb form or structure from the topic." },
              { point: 2, requirements: "Accuracy: verb endings, agreement and spelling (accents included) are mostly correct." },
            ],
            totalPoints: 6,
          },
        },
      ],
    },
  ],
};

const ANSWER =
  "Hola, me llamo Tom. Yo vivir en Londres con mi familia. Por la mañana yo como cereales y bebo zumo. En el colegio yo hablo ingles y un poco de español. Mi madre esta en casa y mis hermanos comen pizza. Me gusta hablar con mis amigos.";

const MARKING: PartMarking = {
  points: [
    { point: 2, requirements: WRITING.steps[0].parts[0].markScheme!.points[0].requirements, achievedPoints: 2, quote: "Yo vivir en Londres", feedback: "You covered all three things the task asked for." },
    { point: 2, requirements: WRITING.steps[0].parts[0].markScheme!.points[1].requirements, achievedPoints: 1, quote: "Me gusta hablar con mis amigos", feedback: "Good use of me gusta; add a connective like porque or pero." },
    { point: 2, requirements: WRITING.steps[0].parts[0].markScheme!.points[2].requirements, achievedPoints: 1, quote: "", feedback: "A few verb endings and accents slip." },
  ],
  achievedPoints: 4,
  totalPoints: 6,
  correct: false,
  summary: "Clear and complete at A1. Fix the yo verb endings and the accents to reach full marks.",
  corrections: [
    { original: "Yo vivir", corrected: "Yo vivo", note: "vivir → vivo: yo takes -o" },
    { original: "ingles", corrected: "inglés", note: "Watch the accent: inglés" },
    { original: "Mi madre esta", corrected: "Mi madre está", note: "Watch the accent: está (to be)" },
  ],
};

const PIECES: ApiWrittenPiece[] = [
  {
    activityId: "a1",
    sessionId: "s1",
    title: "Write: Spanish -ar, -er, and -ir Verbs",
    kind: "writing",
    language: "es",
    prompt: "Write a short message to a new friend about your day.",
    answer: ANSWER,
    achieved: 4,
    total: 6,
    summary: MARKING.summary!,
    corrections: MARKING.corrections!,
    points: [],
    timing: { limitSeconds: 480, elapsedSeconds: 432, finishedOnTime: true },
    submittedAt: new Date(Date.now() - 3600_000).toISOString(),
    wordCount: 48,
  },
  {
    activityId: "a2",
    sessionId: "s2",
    title: "Write: Mi casa",
    kind: "writing",
    language: "es",
    prompt: "Describe your house.",
    answer: "Mi casa es grande. Tiene tres dormitorios y un jardín.",
    achieved: 5,
    total: 6,
    summary: "Accurate and clear.",
    corrections: [],
    points: [],
    timing: { limitSeconds: 300, elapsedSeconds: 290, finishedOnTime: true },
    submittedAt: new Date(Date.now() - 3 * 86400_000).toISOString(),
    wordCount: 10,
  },
];

const localMark = async (input: { stepIndex: number; answer: string }): Promise<PartMarking> => {
  await new Promise((r) => setTimeout(r, 300));
  const table = TABLES.steps[input.stepIndex].parts[0].table!;
  const r = markTableLocally(table, (JSON.parse(input.answer) as { cells: Record<string, string> }).cells);
  return { points: [], achievedPoints: r.achieved, totalPoints: r.total, correct: r.achieved >= r.total, cells: r.cells };
};

const writingMark = async (): Promise<PartMarking> => {
  await new Promise((r) => setTimeout(r, 300));
  return MARKING;
};

function Preview() {
  const view = useSearchParams().get("view") ?? "conjugation";
  const body =
    view === "pieces" ? (
      <SubjectWriting workspaceId="design" pieces={PIECES} />
    ) : view === "conjugation" ? (
      <ConjugationActivity activityId="bank-design-conj" content={TABLES} onComplete={() => {}} mark={localMark} />
    ) : (
      <LongAnswerActivity
        activityId={`bank-design-writing-${view}`}
        content={WRITING}
        estimatedMinutes={8}
        onComplete={() => {}}
        mark={writingMark}
        draft={
          view === "timesup"
            ? { answer: ANSWER, marking: null, timer: { limitSeconds: 480, bankedMs: 481_000, runningSince: null, started: true } }
            : view === "marked"
              ? { answer: ANSWER, marking: MARKING, timing: { limitSeconds: 480, elapsedSeconds: 432, finishedOnTime: true } }
              : undefined
        }
      />
    );
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background">
      <div className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-10 sm:pt-4">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-1.5">
          <button type="button" aria-label="Close" className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-faint hover:bg-muted hover:text-foreground">
            <X className="size-[22px]" />
          </button>
          <span className="flex-1 text-small font-bold text-muted-foreground">Spanish -ar, -er, and -ir Verbs · {view === "conjugation" ? "2" : "5"} of 5</span>
        </div>
      </div>
      <div className="px-4 pb-28 pt-4 sm:px-10 sm:pt-6">
        <div className="mx-auto w-full max-w-3xl">{body}</div>
      </div>
    </div>
  );
}

export default function LanguagePreview() {
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}
