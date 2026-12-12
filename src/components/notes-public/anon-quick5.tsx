"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { useAuthUser } from "@/lib/api/auth";
import { anonApi, type AnonQuestion } from "@/lib/api/anon";
import { trackNoteEvent } from "@/lib/api/public-notes";
import { InlineMarkdown } from "@/components/ui/markdown-text";
import { markAutoStarted } from "@/lib/known-course";
import {
  decodePendingQuick5,
  encodePendingQuick5,
  nextUnanswered,
  PENDING_QUICK5_KEY,
  quick5Headline,
  quick5Message,
  quick5RefusalOf,
  quick5Result,
  quick5SignupHref,
  type Quick5Refusal,
} from "@/lib/notes-public/quick5";
import { cn } from "@/lib/utils";

/**
 * The notes page's Quick 5 for a visitor with no account: five checked
 * questions on the topic (server: anon.startNotes, from Scribe's question
 * bank), one at a time with the worked explanation, then the score and what
 * they got wrong, and "sign up to save your mistakes". Signing up (or in)
 * brings them back here, where the attempt is claimed into their account:
 * the course subject, the topic marked, the mistakes in their Mistakes list.
 * A signed-in visitor with nothing to claim starts the in-app Quick 5.
 */

const LETTERS = ["A", "B", "C", "D", "E", "F"];

type State =
  | { kind: "loading" }
  | { kind: "claiming" }
  | { kind: "playing"; attemptId: string; questions: AnonQuestion[]; answers: (number | null)[]; index: number }
  | { kind: "done"; attemptId: string; questions: AnonQuestion[]; answers: (number | null)[] }
  | { kind: "refused"; reason: Quick5Refusal; message: string };

function readPending() {
  try {
    return decodePendingQuick5(window.localStorage.getItem(PENDING_QUICK5_KEY), Date.now());
  } catch {
    return null;
  }
}

function writePending(attemptId: string, courseId: string, topicId: string) {
  try {
    window.localStorage.setItem(PENDING_QUICK5_KEY, encodePendingQuick5({ attemptId, courseId, topicId, at: Date.now() }));
  } catch {
    // Storage blocked: the redirect after signup still comes back here, but this browser can't resume.
  }
}

export function clearPendingQuick5() {
  try {
    window.localStorage.removeItem(PENDING_QUICK5_KEY);
  } catch {
    /* ignore */
  }
}

export function AnonQuick5({
  courseId,
  topicId,
  level,
  topicName,
  topicHref,
  backHref,
  legacySignupHref,
}: {
  courseId: string;
  topicId: string;
  level?: "SL" | "HL";
  topicName: string;
  /** The topic's notes page. */
  topicHref: string;
  /** This page (signup and login come back to it). */
  backHref: string;
  /** Where "Start a Quick 5" used to go: used when this server can't start one. */
  legacySignupHref: string;
}) {
  const { user, loading } = useAuthUser();
  const [state, setState] = useState<State>({ kind: "loading" });
  const started = useRef(false);

  const start = useCallback(
    async (fresh: boolean) => {
      const pending = fresh ? null : readPending();
      if (pending && pending.courseId === courseId && pending.topicId === topicId) {
        try {
          const a = await anonApi.get(pending.attemptId);
          if (!a.claimed) {
            const answers = a.questions.map((_, i) => a.answers[i] ?? null);
            setState(
              a.finished
                ? { kind: "done", attemptId: a.id, questions: a.questions, answers }
                : { kind: "playing", attemptId: a.id, questions: a.questions, answers, index: Math.min(nextUnanswered(answers, a.questions.length), a.questions.length - 1) },
            );
            return;
          }
        } catch {
          // Expired or from another browser: start a new one.
        }
      }
      try {
        const s = await anonApi.startNotes({ courseId, topicId, ...(level ? { level } : {}), locale: navigator.language?.slice(0, 8) });
        writePending(s.attemptId, courseId, topicId);
        trackNoteEvent("notes.quick5_started", courseId, topicId, { viewportWidth: window.innerWidth });
        setState({ kind: "playing", attemptId: s.attemptId, questions: s.questions, answers: s.questions.map(() => null), index: 0 });
      } catch (err) {
        const message = err instanceof Error ? err.message : "";
        const reason = quick5RefusalOf(message);
        trackNoteEvent("notes.quick5_refused", courseId, topicId, { reason: reason ?? "error" });
        // Anything but a cap (an older server, a network failure): the old way in, signup.
        if (!reason || reason === "anon_captcha_required") {
          window.location.replace(legacySignupHref);
          return;
        }
        setState({ kind: "refused", reason, message: quick5Message(message) });
      }
    },
    [courseId, topicId, level, legacySignupHref],
  );

  useEffect(() => {
    if (loading || started.current) return;
    started.current = true;
    if (!user) {
      // start() only sets state once the server answers.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void start(false);
      return;
    }
    // Signed in: claim what this browser took before signing up, else the in-app Quick 5.
    const pending = readPending();
    (async () => {
      if (pending) {
        try {
          const { workspaceId, sessionId } = await anonApi.claim(pending.attemptId);
          clearPendingQuick5();
          // Home must not start a second Quick 5 by itself: this one is their first.
          markAutoStarted();
          window.location.replace(`/workspace/${workspaceId}/session/${sessionId}`);
          return;
        } catch {
          clearPendingQuick5();
        }
      }
      try {
        const { coursesApi } = await import("@/lib/api/courses");
        const { workspaceId, sessionId } = await coursesApi.startTopic({ courseId, topicId, ...(level ? { level } : {}), mode: "quick5" });
        window.location.replace(`/workspace/${workspaceId}/session/${sessionId}`);
      } catch {
        window.location.replace(topicHref);
      }
    })();
  }, [loading, user, start, courseId, topicId, level, topicHref]);

  // Signed in, this page only claims (or starts the in-app Quick 5) and moves on.
  if (state.kind === "loading" || state.kind === "claiming" || (!loading && user)) {
    return (
      <div className="flex flex-col items-center py-16 text-center" aria-live="polite">
        <Image src="/design/cat3-think.webp" alt="" width={383} height={400} unoptimized className="h-[96px] w-auto" />
        <p className="mt-4 text-read font-extrabold text-foreground">
          {user ? "Saving your Quick 5 to your account…" : "Picking five questions…"}
        </p>
      </div>
    );
  }

  if (state.kind === "refused") {
    return (
      <SaveCard
        title={state.reason === "anon_locked" ? "This topic comes with a plan" : "That's today's free Quick 5s"}
        body={state.message}
        cta="Create a free account"
        href={quick5SignupHref(courseId, topicId, backHref)}
        loginHref={quick5SignupHref(courseId, topicId, backHref, true)}
        onClick={() => trackNoteEvent("notes.quick5_signup_clicked", courseId, topicId, { placement: "quick5_results" })}
        topicHref={topicHref}
      />
    );
  }

  if (state.kind === "playing") {
    return (
      <Player
        key={state.attemptId}
        state={state}
        onAnswer={(answers) => {
          setState({ ...state, answers });
          void anonApi.submit(state.attemptId, answers, false).catch(() => undefined);
        }}
        onNext={async () => {
          if (state.index + 1 < state.questions.length) {
            setState({ ...state, index: state.index + 1 });
            return;
          }
          const result = quick5Result(state.questions, state.answers);
          trackNoteEvent("notes.quick5_finished", courseId, topicId, { score: result.correct, answered: state.answers.filter((a) => a !== null).length });
          setState({ kind: "done", attemptId: state.attemptId, questions: state.questions, answers: state.answers });
          void anonApi.submit(state.attemptId, state.answers, true).catch(() => undefined);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  const result = quick5Result(state.questions, state.answers);
  return (
    <Results
      questions={state.questions}
      answers={state.answers}
      correct={result.correct}
      total={result.total}
      wrong={result.wrong}
      topicName={topicName}
      signupHref={quick5SignupHref(courseId, topicId, backHref)}
      loginHref={quick5SignupHref(courseId, topicId, backHref, true)}
      onSignup={() => trackNoteEvent("notes.quick5_signup_clicked", courseId, topicId, { score: result.correct, placement: "quick5_results" })}
      onAgain={() => {
        clearPendingQuick5();
        setState({ kind: "loading" });
        void start(true);
      }}
      topicHref={topicHref}
    />
  );
}

/* ------------------------------- one question ------------------------------- */

function Player({
  state,
  onAnswer,
  onNext,
}: {
  state: Extract<State, { kind: "playing" }>;
  onAnswer: (answers: (number | null)[]) => void;
  onNext: () => void;
}) {
  const { questions, answers, index } = state;
  const q = questions[index];
  const chosen = answers[index];
  const answered = chosen !== null && chosen !== undefined;
  const right = answered && chosen === q.correctIndex;
  const last = index === questions.length - 1;
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (answered) nextRef.current?.focus({ preventScroll: true });
  }, [answered]);

  return (
    <div>
      <div className="flex items-center gap-3">
        <p className="text-ui font-extrabold tabular-nums text-foreground">
          Question {index + 1} <span className="text-muted-foreground">of {questions.length}</span>
        </p>
        <ol className="ml-auto flex items-center gap-1.5" aria-label="Progress">
          {questions.map((qq, i) => {
            const a = answers[i];
            const done = a !== null && a !== undefined;
            return (
              <li
                key={i}
                aria-label={`Question ${i + 1}${done ? (a === qq.correctIndex ? ": right" : ": wrong") : ""}`}
                className={cn(
                  "size-2.5 rounded-full",
                  !done ? (i === index ? "bg-foreground" : "bg-[var(--border-strong)]") : a === qq.correctIndex ? "bg-[var(--ok)]" : "bg-[var(--no)]",
                )}
              />
            );
          })}
        </ol>
      </div>

      <div className="nl-q !pt-5" key={index}>
        <div className="text-[19px] font-extrabold leading-snug text-foreground sm:text-[21px]">
          <InlineMarkdown text={q.question} />
        </div>
        <ol className="mt-4 flex flex-col gap-2.5" aria-label="Options">
          {q.options.map((o, i) => {
            const isKey = i === q.correctIndex;
            const isChosen = chosen === i;
            const st = !answered ? "idle" : isKey ? "right" : isChosen ? "wrong" : "dim";
            return (
              <li key={i}>
                <button
                  type="button"
                  data-option
                  data-state={st}
                  aria-disabled={answered}
                  aria-pressed={isChosen}
                  onClick={() => {
                    if (answered) return;
                    const next = [...answers];
                    next[index] = i;
                    onAnswer(next);
                  }}
                  className={cn("nl-opt", isChosen && (isKey ? "nl-pop" : "nl-shake"))}
                >
                  <span className="nl-letter" aria-hidden="true">
                    {st === "right" ? <Check className="size-4" strokeWidth={3.5} /> : st === "wrong" ? <X className="size-4" strokeWidth={3.5} /> : LETTERS[i]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <InlineMarkdown text={o} />
                  </span>
                  {answered && isKey && <span className="sr-only"> (correct answer)</span>}
                  {answered && isChosen && !isKey && <span className="sr-only"> (your answer)</span>}
                </button>
              </li>
            );
          })}
        </ol>

        <div aria-live="polite">
          {answered && (
            <div className="nl-up mt-5">
              <div className="flex items-center gap-3">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-white", right ? "bg-[var(--ok)]" : "bg-[var(--no)]")} aria-hidden="true">
                  {right ? <Check className="size-6" strokeWidth={3.5} /> : <X className="size-6" strokeWidth={3.5} />}
                </span>
                <p className={cn("min-w-0 flex-1 text-[20px] font-extrabold leading-tight", right ? "text-[var(--ok-ink)]" : "text-[var(--no-ink)]")}>
                  {right ? "Correct!" : `Not quite. The answer is ${LETTERS[q.correctIndex]}.`}
                </p>
              </div>
              {q.explanation && (
                <div className="mt-3 text-read text-foreground">
                  <InlineMarkdown text={q.explanation} />
                </div>
              )}
              <button ref={nextRef} type="button" onClick={onNext} className="nl-btn mt-5 w-full sm:w-auto">
                {last ? "See your score" : "Next question"} <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- results --------------------------------- */

function Results({
  questions,
  answers,
  correct,
  total,
  wrong,
  topicName,
  signupHref,
  loginHref,
  onSignup,
  onAgain,
  topicHref,
}: {
  questions: AnonQuestion[];
  answers: (number | null)[];
  correct: number;
  total: number;
  wrong: number[];
  topicName: string;
  signupHref: string;
  loginHref: string;
  onSignup: () => void;
  onAgain: () => void;
  topicHref: string;
}) {
  return (
    <div>
      <section className="nl-panel relative overflow-hidden px-5 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-8" aria-labelledby="h-score">
        <Image
          src={correct === total ? "/design/cat3-cheer.webp" : "/design/cat3-think.webp"}
          alt=""
          width={363}
          height={400}
          unoptimized
          className="absolute right-3 top-4 h-[84px] w-auto sm:right-7 sm:h-[120px]"
        />
        <p className="pr-[84px] text-ui font-extrabold text-muted-foreground sm:pr-[120px]">Your Quick 5 on {topicName}</p>
        <h2 id="h-score" className="mt-1 pr-[84px] text-[30px] font-black leading-[1.05] text-foreground sm:pr-[120px] sm:text-[38px]">
          {quick5Headline(correct, total)}
        </h2>
        <p className="mt-3 text-[44px] font-black tabular-nums leading-none text-foreground" aria-label={`${correct} out of ${total} right`}>
          {correct}
          <span className="text-[24px] text-muted-foreground">/{total}</span>
        </p>
        <p className="mt-2 text-read font-semibold text-foreground/75">
          {wrong.length === 0
            ? "No mistakes this time."
            : `${wrong.length} ${wrong.length === 1 ? "mistake" : "mistakes"} to fix. They're below.`}
        </p>
      </section>

      <SaveCard
        title={wrong.length ? "Save your mistakes" : "Keep your progress"}
        body={
          wrong.length
            ? `Create a free account and these ${wrong.length === 1 ? "mistake goes" : `${wrong.length} mistakes go`} into your Mistakes list to practise again, with this topic marked as done.`
            : "Create a free account to keep this score, mark the topic as done and pick up the next topic tomorrow."
        }
        cta={wrong.length ? "Sign up to save your mistakes" : "Sign up to save your progress"}
        href={signupHref}
        loginHref={loginHref}
        onClick={onSignup}
      />

      {wrong.length > 0 && (
        <section className="mt-10" aria-labelledby="h-wrong">
          <h2 id="h-wrong" className="text-[22px] font-black leading-tight sm:text-[26px]">
            What you got wrong
          </h2>
          <div className="mt-2 flex flex-col">
            {wrong.map((i) => {
              const q = questions[i];
              const a = answers[i];
              return (
                <div key={i} className="nl-q">
                  <p className="text-small font-extrabold text-muted-foreground">Question {i + 1}</p>
                  <div className="mt-1 text-read font-extrabold text-foreground">
                    <InlineMarkdown text={q.question} />
                  </div>
                  <dl className="mt-3 flex flex-col gap-2 text-read">
                    <div className="flex items-start gap-2.5">
                      <dt className="sr-only">Your answer</dt>
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-[var(--no)] text-white" aria-hidden="true">
                        <X className="size-3.5" strokeWidth={3.5} />
                      </span>
                      <dd className="min-w-0 text-[var(--no-ink)]">
                        <span className="font-extrabold">You: </span>
                        {a === null || a === undefined ? "No answer" : <InlineMarkdown text={q.options[a] ?? ""} />}
                      </dd>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <dt className="sr-only">Right answer</dt>
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-[var(--ok)] text-white" aria-hidden="true">
                        <Check className="size-3.5" strokeWidth={3.5} />
                      </span>
                      <dd className="min-w-0 text-[var(--ok-ink)]">
                        <span className="font-extrabold">Answer: </span>
                        <InlineMarkdown text={q.options[q.correctIndex] ?? ""} />
                      </dd>
                    </div>
                  </dl>
                  {q.explanation && (
                    <div className="nl-well mt-3 px-4 py-3 text-read text-foreground">
                      <InlineMarkdown text={q.explanation} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link href={topicHref} className="nl-btn-ghost">
          Back to the notes
        </Link>
        <button type="button" onClick={onAgain} className="nl-btn-ghost sm:ml-auto">
          Try another five
        </button>
      </div>
    </div>
  );
}

function SaveCard({
  title,
  body,
  cta,
  href,
  loginHref,
  onClick,
  topicHref,
}: {
  title: string;
  body: string;
  cta: string;
  href: string;
  loginHref: string;
  onClick: () => void;
  topicHref?: string;
}) {
  return (
    <section className="nl-card mt-4 px-5 py-5 sm:px-7 sm:py-6" aria-label={title}>
      <h2 className="text-[22px] font-black leading-tight text-foreground sm:text-[26px]">{title}</h2>
      <p className="mt-2 max-w-[520px] text-read font-semibold text-foreground/75">{body}</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link href={href} onClick={onClick} className="nl-btn w-full sm:w-auto">
          {cta} <span aria-hidden="true">→</span>
        </Link>
        <p className="text-ui font-semibold text-muted-foreground">
          Have an account?{" "}
          <Link href={loginHref} className="font-extrabold text-accent hover:text-accent-dim">
            Log in
          </Link>
        </p>
      </div>
      {topicHref && (
        <p className="mt-4 text-ui">
          <Link href={topicHref} className="font-extrabold text-accent hover:text-accent-dim">
            Back to the notes
          </Link>
        </p>
      )}
    </section>
  );
}
