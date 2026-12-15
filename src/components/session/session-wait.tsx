"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { WaitScreen, type WaitStep } from "@/components/ui/wait-screen";
import { useI18n } from "@/lib/i18n";
import { usePendingStart, waitStorage } from "@/lib/pending-start";
import { expectedWaitMs, startQuietUntil, startWaitView, waitHint, waitLine, waitProgress, waitStartedAt, waitStartId, waitTitle, type WaitInfo } from "@/lib/session-wait";
import { activeWait } from "@/lib/start-handoff";
import { startStepAnsweredAt, useStartStepRequest } from "@/lib/start-step-client";
import "@/lib/i18n/session";
import "@/lib/i18n/first-run";
import "@/lib/i18n/mistakes";
import "@/lib/i18n/quick5-confidence";
import "@/lib/i18n/session-wait";

/**
 * The bar of the wait under `waitKey`: from when that wait began (kept in
 * sessionStorage, so it carries on from the start route to the session page),
 * or further when the server says it is further.
 */
export function useWaitPct(waitKey: string, info: WaitInfo, server = 0, startedAtFallback?: number): number {
  const [startedAt] = useState(() => waitStartedAt(waitStorage(), waitKey, Date.now(), startedAtFallback));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(tick);
  }, []);
  return waitProgress(now - startedAt, expectedWaitMs(info), server);
}

/**
 * The one wait from a start to question 1 (lib/session-wait.ts): the cat,
 * the topic, one line ("Writing your 5 questions on …"), one bar, one hint.
 * The start route, the routes' loading fallbacks and the session page all
 * show this, so moving between them changes nothing on screen.
 */
export function SessionWait({
  waitKey,
  info,
  server = 0,
  startedAtFallback,
  stalled = false,
  line,
  hint,
  steps,
  stepsLabel,
  children,
}: {
  /** "start:<id>" or "session:<id>": whose clock the bar runs on. */
  waitKey: string;
  info: WaitInfo;
  /** The server's own progress, 0..1, when it reports some. */
  server?: number;
  /** When the wait began if no screen before this one kept it (the server's own start time, on a reload). */
  startedAtFallback?: number;
  stalled?: boolean;
  /** Replaces the line (uploaded notes being read report "2 of 3 files read"). */
  line?: string;
  hint?: string;
  steps?: WaitStep[];
  stepsLabel?: string;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const pct = useWaitPct(waitKey, info, server, startedAtFallback);
  return (
    <WaitScreen
      className="!pt-4 sm:!pt-6"
      pose="pencil"
      title={waitTitle(t, info)}
      oneLineTitle
      status={line ?? waitLine(t, info)}
      pct={pct}
      time={hint ?? waitHint(t, info, stalled)}
      steps={steps}
      stepsLabel={stepsLabel}
    >
      {children}
    </WaitScreen>
  );
}

/** The session page's frame while it waits (new UI): the close button, then the column. Nothing moves when the session opens. */
export function SessionWaitFrame({ onClose, children }: { onClose?: () => void; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="flex h-dvh min-h-0 w-full flex-1 flex-col overflow-hidden bg-background" aria-busy="true" data-session-wait data-wait="session">
      {/* The session page's own top bar and column (page.tsx, new UI), so nothing moves when it takes over. */}
      <div className="shrink-0 border-b border-border bg-background px-4 pt-[env(safe-area-inset-top)] sm:px-10">
        <div className="mx-auto flex h-[calc(3.5rem-1px)] w-full max-w-2xl items-center gap-1.5">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t("session.backToWorkspace")}
              className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-faint hover:bg-muted hover:text-foreground"
            >
              <X className="size-[22px]" />
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 sm:px-10 sm:pt-6">
        <div className="mx-auto w-full max-w-2xl">
          <SessionWaitColumn>{children}</SessionWaitColumn>
        </div>
      </div>
    </div>
  );
}

/** The wait's column inside the session page's content column. */
export function SessionWaitColumn({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-5 pb-12 pt-2">{children}</div>;
}

/** A session written ahead is about to open on question 1: the question card's outline, no "writing" copy. */
export function QuestionSkeleton() {
  return (
    <div className="w-full max-w-[640px] pt-2" aria-busy="true">
      <div className="h-3 w-28 animate-pulse rounded-full bg-muted" />
      <div className="mt-4 h-7 w-4/5 animate-pulse rounded-full bg-muted" />
      <div className="mt-2 h-7 w-3/5 animate-pulse rounded-full bg-muted" />
      <div className="mt-7 flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-14 w-full animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    </div>
  );
}

/**
 * A start's first moment (lib/session-wait.ts startQuietUntil): its call is
 * still out and may bring a session that is ready, so the frame stays empty
 * instead of saying "Writing…". Off unless `on`: every other wait is shown
 * at once.
 */
function AfterStartQuiet({ waitKey, info, on, children }: { waitKey: string; info: WaitInfo; on: boolean; children: React.ReactNode }) {
  // The start step's sheet closing begins the moment again: re-read when it does.
  useStartStepRequest();
  const [startedAt] = useState(() => (on ? waitStartedAt(waitStorage(), waitKey, Date.now()) : 0));
  const until = on ? startQuietUntil(info, startedAt, startStepAnsweredAt()) : 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    // Never earlier than `until`, so a timer that fires a touch early still ends the moment.
    const timer = window.setTimeout(() => setNow(Math.max(Date.now(), until)), Math.max(0, until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [until]);
  return now < until ? null : <>{children}</>;
}

/**
 * The whole screen of a wait: the wait itself, or the question's outline when
 * the session is most likely written already. `quietStart`: a start whose call
 * is not back yet (the start route, a loading screen), so its first moment
 * shows neither.
 */
export function SessionWaitPage({
  waitKey,
  info,
  onClose,
  quietStart = false,
  children,
}: {
  waitKey: string;
  info: WaitInfo;
  onClose?: () => void;
  quietStart?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <SessionWaitFrame onClose={onClose}>
      {info.likelyReady ? (
        <QuestionSkeleton />
      ) : (
        <AfterStartQuiet waitKey={waitKey} info={info} on={quietStart}>
          <SessionWait waitKey={waitKey} info={info}>{children}</SessionWait>
        </AfterStartQuiet>
      )}
    </SessionWaitFrame>
  );
}

const noSubscribe = () => () => {};

/**
 * A route's loading fallback: the wait a start in this tab is in (so the
 * hand-over between routes shows the same wait, not a page skeleton), or
 * `fallback` when no start is under way.
 */
export function ActiveWaitFallback({ fallback }: { fallback: React.ReactNode }) {
  const router = useRouter();
  const wait = useSyncExternalStore(noSubscribe, () => activeWait(), () => null);
  // A start on its way to the start route: the same first moment, and what its call said once that is back.
  const start = usePendingStart((wait && waitStartId(wait.key)) ?? "");
  if (!wait) return <>{fallback}</>;
  const close = () => router.push(wait.info.workspaceId ? `/workspace/${wait.info.workspaceId}` : "/");
  return <SessionWaitPage waitKey={wait.key} {...(start ? startWaitView(start) : { info: wait.info })} onClose={close} />;
}
