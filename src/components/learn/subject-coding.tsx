"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Code2 } from "lucide-react";
import { studySessionApi, type ApiCodingSettings } from "@/lib/api/study-session";
import { CodingChoices } from "@/components/session/coding-choices";
import type { CodingAnswer } from "@/lib/start-step";
import { toast } from "@/lib/toast";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/coding";

/**
 * The subject's coding settings: how much of a session is coding, the
 * language, how hard. Only in subjects with programming (the server decides),
 * and hidden on a server without the query. Each change is saved at once and
 * the next session follows it.
 */
export function SubjectCoding({ workspaceId, settings: given, save }: { workspaceId: string; settings?: ApiCodingSettings; save?: typeof studySessionApi.setCodingPreference }) {
  const { t } = useI18n();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["coding-settings", workspaceId],
    queryFn: () => studySessionApi.codingSettings(workspaceId),
    retry: false,
    enabled: !given,
  });
  const settings = given ?? query.data;
  const [value, setValue] = useState<CodingAnswer | null>(null);
  if (!settings?.relevant) return null;
  const current: CodingAnswer = value ?? {
    proportion: settings.proportion ?? "none",
    language: settings.language ?? settings.languageOptions[0] ?? null,
    difficulty: settings.difficulty ?? "exam",
  };

  const change = async (next: CodingAnswer) => {
    setValue(next);
    try {
      const saved = await (save ?? studySessionApi.setCodingPreference)({ workspaceId, ...next, proportion: next.proportion ?? "none" });
      client.setQueryData(["coding-settings", workspaceId], saved);
      toast.success(t("coding.saved"));
    } catch {
      setValue(null);
      toast.error(t("coding.saveFailed"));
    }
  };

  const summary = [t(`coding.proportion.${current.proportion ?? "none"}`), current.proportion !== "none" && current.language ? t(`coding.lang.${current.language}`) : null].filter(Boolean).join(" · ");

  return (
    <section data-testid="subject-coding">
      <details className="life-card group p-0">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
          <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-muted text-foreground">
            <Code2 className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-ui font-semibold">{t("coding.settingsTitle")}</span>
            <span className="block truncate text-small text-muted-foreground">{summary}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-border px-4 pb-4 pt-3">
          <p className="mb-3 text-small leading-[1.4] text-muted-foreground">{t("coding.settingsSub")}</p>
          <CodingChoices options={{ askLanguage: true, askDifficulty: true, languageOptions: settings.languageOptions, why: settings.why }} value={current} onChange={(next) => void change(next)} showAll />
        </div>
      </details>
    </section>
  );
}
