"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { CodingActivity } from "@/components/session/coding-activity";
import { StartStepSheet } from "@/components/session/start-step-host";
import { SubjectCoding } from "@/components/learn/subject-coding";
import { LMC_CONTENT, LMC_SAMPLE, LMC_WRONG, RIGHT, SAMPLES, WRONG, WRONG_RUNS, sampleMarking } from "@/lib/coding/samples";
import { localLmcMarking } from "@/components/session/lmc-exercise";
import type { PartMarking } from "@/types";

/**
 * Design preview of coding practice in the session player's shell:
 * the start step's coding question (?view=ask), each question type
 * (?view=write|predict|fix|complete|trace|java) unanswered, or marked
 * (&state=pass|fail), and the subject's coding settings (?view=settings).
 * Marking and the Python run are stand-ins (the session uses the server's
 * marker and Python in a sandboxed frame). /design is a dev-only route.
 */
function Preview() {
  const params = useSearchParams();
  const view = params.get("view") ?? "write";
  const state = params.get("state");

  if (view === "ask") {
    return (
      <div className="flex min-h-dvh items-end justify-center bg-foreground/30 sm:items-center sm:p-4">
        <StartStepSheet
          request={{
            what: "Recursion",
            topicNames: [],
            asks: { length: false, confidence: false, paper: false, coding: true },
            quickStart: false,
            initialMinutes: 25,
            papers: [],
            paperId: null,
            coding: { askProportion: true, askLanguage: params.get("lang") === "1", askDifficulty: true, proportion: null, language: params.get("lang") === "1" ? null : "java", difficulty: null, languageOptions: params.get("lang") === "1" ? ["python", "java", "pseudocode"] : ["java"], why: params.get("lang") === "1" ? "material" : "course" },
          }}
          onAnswer={() => {}}
        />
      </div>
    );
  }

  if (view === "lmc") {
    const answer = state === "pass" ? LMC_SAMPLE.solution : state === "fail" ? LMC_WRONG : undefined;
    const graded = answer ? localLmcMarking(LMC_SAMPLE, answer) : null;
    const feedback = state === "fail" ? "BRZ only jumps when B − A is exactly 0, so for 3 then 8 (B − A = 5) it falls through and outputs A. Use BRP: it jumps whenever B − A is not negative." : LMC_SAMPLE.explanation;
    return (
      <Shell title="OCR A-level Computer Science">
        <CodingActivity
          key={`lmc-${state}`}
          activityId={`bank-design-coding-lmc-${state ?? "new"}`}
          content={LMC_CONTENT}
          onComplete={() => {}}
          mark={async (input) => ({ ...localLmcMarking(LMC_SAMPLE, input.answer).marking, summary: input.answer === LMC_SAMPLE.solution ? LMC_SAMPLE.explanation : feedback })}
          draft={answer && graded ? { index: 0, code: { 0: answer }, lmcResults: { 0: { marking: { ...graded.marking, summary: feedback }, answer, checks: graded.checks } } } : undefined}
        />
      </Shell>
    );
  }

  if (view === "settings") {
    return (
      <Shell title="Computer Science">
        <SubjectCoding
          workspaceId="design"
          settings={{ relevant: true, proportion: "half", language: "python", difficulty: "exam", languageOptions: ["python", "java", "pseudocode"], why: "course" }}
          save={async (input) => ({ relevant: true, proportion: input.proportion ?? "half", language: input.language ?? "python", difficulty: input.difficulty ?? "exam", languageOptions: ["python", "java", "pseudocode"], why: "course" })}
        />
      </Shell>
    );
  }

  const sample = SAMPLES[view] ?? SAMPLES.write;
  const key = SAMPLES[view] ? view : "write";
  const q = sample.question;
  const right = state === "pass";
  const answer = state ? (right ? RIGHT[key] : WRONG[key]) : undefined;
  const run = state && q.runnable ? (right ? q.tests.map(() => ({ passed: true })) : WRONG_RUNS[key]) : undefined;
  const draft = answer
    ? {
        index: 0,
        code: q.kind === "predict" || q.kind === "trace" ? {} : { 0: answer },
        predict: q.kind === "predict" ? { 0: answer } : {},
        trace: q.kind === "trace" ? { 0: JSON.parse(answer).rows } : {},
        results: { 0: { marking: sampleMarking(key, right), answer, ...(run ? { run } : {}) } },
      }
    : undefined;
  const mark = async (input: { answer: string }): Promise<PartMarking> => {
    await new Promise((r) => setTimeout(r, 400));
    return sampleMarking(key, input.answer.replace(/\s+/g, "") === RIGHT[key].replace(/\s+/g, ""));
  };

  return (
    <Shell title={q.language === "java" ? "AP Computer Science A" : q.language === "pseudocode" ? "AQA Computer Science" : "IB Computer Science"}>
      <CodingActivity
        key={`${key}-${state}`}
        activityId={`bank-design-coding-${key}-${state ?? "new"}`}
        content={sample.content}
        onComplete={() => {}}
        mark={mark}
        runTests={async (source) => {
          await new Promise((r) => setTimeout(r, 300));
          const ok = source.replace(/\s+/g, "") === RIGHT[key].replace(/\s+/g, "");
          return ok ? q.tests.map(() => ({ passed: true })) : (WRONG_RUNS[key] ?? q.tests.map(() => ({ passed: false })));
        }}
        draft={draft}
      />
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background" data-coding-ready>
      <div className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-10 sm:pt-4">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-1.5">
          <button type="button" aria-label="Close" className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-faint hover:bg-muted hover:text-foreground">
            <X className="size-[22px]" />
          </button>
          <span className="flex-1 text-small font-bold text-muted-foreground">{title} · 3 of 6</span>
        </div>
      </div>
      <div className="px-4 pb-28 pt-4 sm:px-10 sm:pt-6">
        <div className="mx-auto w-full max-w-3xl">{children}</div>
      </div>
    </div>
  );
}

export default function CodingPreview() {
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}
