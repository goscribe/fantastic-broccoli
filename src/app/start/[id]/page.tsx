"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/components/rewards/mascot";
import { QuestionSkeleton, SessionWaitFrame, SessionWaitPage } from "@/components/session/session-wait";
import { announcePlanLimit, isPlanLimitError } from "@/lib/api/plan-limit";
import { fetchWorkspace } from "@/lib/api/workspace";
import { isNoMaterialsError } from "@/lib/session-start";
import { handOverStart, startRegistry, usePendingStart } from "@/lib/pending-start";
import { startWaitKey, startWaitView, StartTimeoutError } from "@/lib/session-wait";
import { clearActiveWait } from "@/lib/start-handoff";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/session-wait";
import "@/lib/i18n/session";

/**
 * A session being started (lib/pending-start.ts): the tap lands here at once
 * and the session's wait is on screen while it is made; then the session
 * page takes over with the same wait. A start that fails shows one retry.
 */
export default function StartPage() {
  const { t } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = String(useParams().id ?? "");
  const start = usePendingStart(id);
  const state = start?.state;

  useEffect(() => {
    if (start === null) {
      // A reload, or an old link: the start's work was in the tab that is gone.
      clearActiveWait();
      router.replace("/");
      return;
    }
    if (!state || state.status === "running") return;
    if (state.status === "done") {
      const { workspaceId, sessionId, session } = state.result;
      handOverStart(id, start.info, state.result);
      // The session page opens on what is already known instead of loading it again.
      if (session && "activities" in session) queryClient.setQueryData(["study-session", sessionId], session);
      void queryClient.prefetchQuery({ queryKey: ["workspace", workspaceId], queryFn: () => fetchWorkspace(workspaceId) });
      router.replace(`/workspace/${workspaceId}/session/${sessionId}`);
      return;
    }
    if (state.status === "empty") {
      clearActiveWait(startWaitKey(id));
      router.replace(start.backHref);
      return;
    }
    if (state.status === "failed" && isPlanLimitError(state.error)) {
      // The free cap: the upgrade dialog, as before, back where the start was tapped.
      clearActiveWait(startWaitKey(id));
      announcePlanLimit((state.error as Error).message);
      router.replace(start.backHref);
    }
  }, [start, state, id, router, queryClient]);

  // Left before the session opened (Back, another tab of the app): its wait is not shown on the next loading screen.
  useEffect(() => () => {
    if (startRegistry.get(id)?.state.status !== "done") clearActiveWait(startWaitKey(id));
  }, [id]);

  const back = () => {
    clearActiveWait(startWaitKey(id));
    router.replace(start?.backHref ?? "/");
  };

  if (!start) {
    return (
      <SessionWaitFrame>
        <QuestionSkeleton />
      </SessionWaitFrame>
    );
  }

  if (state?.status === "failed" && !isPlanLimitError(state.error)) {
    const message =
      state.error instanceof StartTimeoutError
        ? t("sessionWait.timeout")
        : state.error instanceof Error && state.error.message
          ? state.error.message.replace(/^Error:\s*/, "")
          : t("sessionWait.failedBody");
    const noMaterial = isNoMaterialsError(state.error) && !!start.info.workspaceId;
    return (
      <SessionWaitFrame onClose={back}>
        <div className="mx-auto flex max-w-md flex-col items-center pb-10 pt-6 text-center animate-fade-up sm:pt-12" role="alert">
          <Mascot pose="think" className="h-[112px]" />
          <h1 className="mt-5 text-[24px] font-extrabold leading-tight">{t("sessionWait.failedTitle")}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{message}</p>
          <div className="mt-6 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            {noMaterial ? (
              // Nothing to write questions from: the way to add some, as the start's toast offered before.
              <Button size="lg" onClick={() => router.replace(`/workspace/${encodeURIComponent(start.info.workspaceId!)}`)}>
                {t("session.addMaterial")}
              </Button>
            ) : (
              <Button size="lg" onClick={() => startRegistry.retry(id)}>
                {t("sessionWait.retry")}
              </Button>
            )}
            <Button size="lg" variant="secondary" onClick={back}>
              {t("sessionWait.back")}
            </Button>
          </div>
        </div>
      </SessionWaitFrame>
    );
  }

  // Running, or handing over: the wait (or, written ahead, the question's outline) until the session page is up.
  // Handing over, the start's call has said which: a session that is ready shows the outline, never "Writing…".
  return <SessionWaitPage waitKey={startWaitKey(id)} {...startWaitView(start)} onClose={back} />;
}
