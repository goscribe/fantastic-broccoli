"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { ScribeLogo } from "@/components/graphics/logo";
import { Mascot } from "@/components/rewards/mascot";
import { buttonClass } from "@/components/ui/button";
import { textareaClass } from "@/components/ui/input";
import { useAuthUser } from "@/lib/api/auth";
import { whyInactiveApi } from "@/lib/api/feedback";
import { COMMENT_MAX, WHY_INACTIVE_LABELS, WHY_INACTIVE_PROMPTS, cleanComment, parseWhyLink, pickCourseHref } from "@/lib/why-inactive";
import { cn } from "@/lib/utils";
import "@/app/design/design.css";

type State = { kind: "saving" } | { kind: "saved"; firstName: string | null } | { kind: "done" } | { kind: "error"; message: string };

/**
 * Where a "Why didn't you use Scribe?" answer lands. Opening the link records
 * the answer (no sign-in: the link's signed token says who). Then one
 * optional box ("say more") and a thank-you, with "Pick your course" back
 * into the app.
 */
function WhyInactive() {
  const params = useSearchParams();
  const link = parseWhyLink(params.toString());
  const { user } = useAuthUser();
  const [state, setState] = useState<State>(link.ok ? { kind: "saving" } : { kind: "error", message: "This link isn't complete. Try the one in your email again." });
  const [comment, setComment] = useState("");
  const [contactOk, setContactOk] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const recorded = useRef(false);

  const token = link.ok ? link.token : "";
  const answer = link.ok ? link.answer : null;

  useEffect(() => {
    if (!token || !answer || recorded.current) return;
    recorded.current = true;
    whyInactiveApi
      .answer({ token, answer })
      .then((out) => setState({ kind: "saved", firstName: out.firstName }))
      .catch((err: unknown) => setState({ kind: "error", message: err instanceof Error && err.message ? err.message : "We couldn't save that. Try the link again." }));
  }, [token, answer]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = cleanComment(comment);
    if (!text || !answer) return;
    setSending(true);
    setSendError(null);
    try {
      await whyInactiveApi.answer({ token, answer, comment: text, contactOk });
      setState({ kind: "done" });
    } catch (err) {
      setSendError(err instanceof Error && err.message ? err.message : "Couldn't send that.");
    } finally {
      setSending(false);
    }
  };

  const pick = (
    <Link href={pickCourseHref(!!user)} className={buttonClass({ size: "lg", className: "w-full sm:w-auto sm:px-8" })}>
      Pick your course
    </Link>
  );

  if (state.kind === "saving") {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-ui text-muted-foreground" aria-busy="true">
        <Loader2 className="size-4 animate-spin" />
        Saving your answer…
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="text-center">
        <Mascot pose="think" outfit={null} className="mx-auto h-[96px]" />
        <h1 className="mt-4 text-[24px] font-extrabold leading-tight tracking-tight">Hmm, that didn&apos;t work</h1>
        <p className="mx-auto mt-1.5 max-w-sm text-ui text-muted-foreground" role="alert">
          {state.message}
        </p>
        <div className="mt-6">{pick}</div>
      </div>
    );
  }

  if (state.kind === "done") {
    return (
      <div className="text-center" data-why-state="done">
        <Mascot pose="cheer" outfit={null} className="mx-auto h-[100px]" />
        <h1 className="mt-4 text-[26px] font-extrabold leading-tight tracking-tight">Thank you!</h1>
        <p className="mx-auto mt-1.5 max-w-sm text-ui text-muted-foreground">We read every answer ourselves.</p>
        <p className="mx-auto mt-0.5 max-w-sm text-ui text-muted-foreground">Want to try it now? It&apos;s one tap.</p>
        <div className="mt-6">{pick}</div>
      </div>
    );
  }

  return (
    <div data-why-state="saved">
      <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-tint)] px-3 py-1 text-small font-bold text-accent-dim">
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
        Saved: {answer ? WHY_INACTIVE_LABELS[answer] : ""}
      </p>
      <h1 className="mt-4 text-[26px] font-extrabold leading-tight tracking-tight">Thanks{state.firstName ? `, ${state.firstName}` : ""}!</h1>
      <p className="mt-1 text-ui text-muted-foreground">That helps a lot. Want to say more?</p>
      <form onSubmit={send} className="mt-5">
        <label htmlFor="why-comment" className="text-small font-bold">
          {answer ? WHY_INACTIVE_PROMPTS[answer] : "What happened?"} <span className="font-semibold text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="why-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={4}
          maxLength={COMMENT_MAX}
          className={cn(textareaClass, "mt-1.5 min-h-28 text-[16px]")}
        />
        <label className="mt-3 flex min-h-11 items-center gap-2.5 text-small text-muted-foreground">
          <input type="checkbox" checked={contactOk} onChange={(e) => setContactOk(e.target.checked)} className="size-4 rounded border-border accent-[var(--accent)]" />
          You can email me back about this
        </label>
        {sendError && (
          <p role="alert" className="mt-2 text-small text-rose">
            {sendError}
          </p>
        )}
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          {pick}
          <button type="submit" disabled={sending || !cleanComment(comment)} className={buttonClass({ variant: "secondary", size: "lg", className: "w-full sm:w-auto sm:px-6" })}>
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function WhyInactivePage() {
  return (
    <div className="design-root app-brand min-h-dvh bg-white text-foreground">
      <header className="mx-auto flex w-full max-w-xl items-center px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <Link href="/landing" aria-label="Scribe">
          <ScribeLogo />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-xl px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-8 sm:px-6 sm:pt-14">
        <Suspense fallback={null}>
          <WhyInactive />
        </Suspense>
      </main>
    </div>
  );
}
