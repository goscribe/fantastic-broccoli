"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { studySessionApi, type ApiWrittenPiece } from "@/lib/api/study-session";
import { MarkdownText } from "@/components/ui/markdown-text";
import { formatClock } from "@/lib/writing-timer";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/language";
import { cn, formatRelativeDate } from "@/lib/utils";

/**
 * "Your writing": the timed writing and long answers this learner submitted
 * in the subject, each a piece of work kept with its marks, corrections and
 * how it went against the timer. Hidden until there is one (and on a server
 * without the query).
 */
export function SubjectWriting({ workspaceId, pieces: given }: { workspaceId: string; pieces?: ApiWrittenPiece[] }) {
  const { t } = useI18n();
  const query = useQuery({
    queryKey: ["written-pieces", workspaceId],
    queryFn: () => studySessionApi.writtenPieces(workspaceId),
    retry: false,
    enabled: !given,
  });
  const pieces = given ?? query.data ?? [];
  if (pieces.length === 0) return null;
  return (
    <section data-testid="subject-writing">
      <h2 className="text-[16px] font-semibold">
        {t("writing.yours")} <span className="font-medium text-faint">· {pieces.length}</span>
      </h2>
      <ul className="mt-3 space-y-2.5">
        {pieces.map((p) => (
          <li key={p.activityId}>
            <WrittenPieceCard piece={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function WrittenPieceCard({ piece }: { piece: ApiWrittenPiece }) {
  const { t } = useI18n();
  const share = piece.total > 0 ? piece.achieved / piece.total : 0;
  return (
    <details className="life-card group p-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-[12px] text-[13px] font-extrabold tabular-nums",
            share >= 0.67 ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-50" : share >= 0.34 ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-50" : "bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-50",
          )}
          aria-label={t("writing.marks").replace("{a}", String(piece.achieved)).replace("{t}", String(piece.total))}
        >
          {piece.achieved}/{piece.total}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-ui font-semibold">{piece.title}</span>
          <span className="block truncate text-caption text-faint">
            {formatRelativeDate(piece.submittedAt)} · {t("writing.words").replace("{n}", String(piece.wordCount))}
            {piece.timing?.elapsedSeconds !== undefined && ` · ${formatClock(piece.timing.elapsedSeconds)}${piece.timing.finishedOnTime ? " ✓" : ""}`}
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-border px-4 pb-4 pt-3.5">
        <div className="text-small font-semibold text-muted-foreground">
          <MarkdownText text={piece.prompt} />
        </div>
        <div className="whitespace-pre-wrap text-[16px] leading-[1.6] text-foreground" lang={piece.language}>
          {piece.answer}
        </div>
        {piece.summary && <p className="text-ui text-foreground">{piece.summary}</p>}
        {piece.corrections.length > 0 && (
          <ul className="space-y-2">
            {piece.corrections.map((c, i) => (
              <li key={i} className="rounded-[12px] bg-muted px-3.5 py-2.5 text-[15px]">
                <s className="text-rose-700 dark:text-rose-300">{c.original}</s>
                <span className="mx-2 text-muted-foreground" aria-hidden>→</span>
                <span className="font-bold text-emerald-800 dark:text-emerald-300">{c.corrected}</span>
                {c.note && <span className="block text-small text-muted-foreground">{c.note}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
