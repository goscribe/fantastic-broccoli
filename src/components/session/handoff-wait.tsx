"use client";

import { X } from "lucide-react";
import { BuildStage } from "@/components/session/build-stage";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/session";
import "@/lib/i18n/first-run";
import type { StartHandoff } from "@/lib/start-handoff";

/**
 * The session page while it loads, right after a start made the session
 * (lib/start-handoff.ts): the build wait it is about to show, in the same
 * place, instead of a skeleton. So from the last tap to the first question
 * there is one wait screen, never a wait, a skeleton, then another wait.
 */
export function HandoffWait({ handoff, title, onClose }: { handoff: StartHandoff; title?: string; onClose: () => void }) {
  const { t } = useI18n();
  const shown = title || handoff.title || (handoff.quickStart ? t("firstRun.waitTitle") : t("session.building"));
  return (
    // The session page's own frame (page.tsx, new UI): top bar, then the scrolling column, so nothing moves when it loads.
    <div className="flex h-dvh min-h-0 flex-1 flex-col overflow-hidden bg-background" aria-busy="true">
      <div className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-10 sm:pt-4">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("session.backToWorkspace")}
            className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-faint hover:bg-muted hover:text-foreground"
          >
            <X className="size-[22px]" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 sm:px-10 sm:pt-6">
        <div className="mx-auto w-full max-w-2xl">
          <div className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-5 pb-12 pt-2">
            <BuildStage
              title={shown}
              pct={0}
              label={t("session.stageGathering")}
              stageIndex={0}
              stageCount={5}
              hint={handoff.quickStart ? t("firstRun.busyHint") : t("session.generatingHint")}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
