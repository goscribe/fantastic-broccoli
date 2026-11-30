"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Mic } from "lucide-react";
import { speakingApi } from "@/lib/api/speaking";
import { SPEAKING_LANGUAGES } from "@/lib/speaking";
import { formatRelativeDate } from "@/lib/utils";

/**
 * The subject page's "Speaking" section, for language subjects: which
 * language Scribe thinks it is (changeable), and every past conversation,
 * each opening its after-speaking report. Renders nothing for other subjects.
 */
export function SpeakingHistory({ workspaceId }: { workspaceId: string }) {
  const qc = useQueryClient();
  const key = ["speaking-subject", workspaceId];
  const { data } = useQuery({ queryKey: key, queryFn: () => speakingApi.subject(workspaceId), staleTime: 60_000, retry: false });
  const [changing, setChanging] = useState(false);
  if (!data || (!data.isLanguageSubject && data.history.length === 0)) return null;

  const flag = SPEAKING_LANGUAGES.find((l) => l.code === data.language)?.flag;
  const pick = async (code: string) => {
    setChanging(false);
    await speakingApi.setLanguage(workspaceId, code).catch(() => {});
    await qc.invalidateQueries({ queryKey: key });
  };

  return (
    <div data-testid="speaking-history">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[16px] font-semibold">
          Speaking <span className="font-medium text-faint">· {data.history.length} {data.history.length === 1 ? "conversation" : "conversations"}</span>
        </h2>
        <button
          type="button"
          onClick={() => setChanging((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 rounded-[12px] border border-border bg-white px-3 text-[13.5px] font-bold text-foreground hover:bg-muted"
          aria-expanded={changing}
        >
          {data.language && data.speakable ? (
            <>
              <span aria-hidden>{flag}</span> {data.languageName}
            </>
          ) : (
            "Pick a language"
          )}
          <span className="font-semibold text-accent">Change</span>
        </button>
      </div>
      {changing && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {data.options.map((o) => (
            <button
              key={o.code}
              type="button"
              onClick={() => void pick(o.code)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-muted px-3 text-[13.5px] font-semibold hover:bg-[var(--edge)]"
            >
              {SPEAKING_LANGUAGES.find((l) => l.code === o.code)?.flag} {o.name}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-col gap-2.5">
        {data.history.length === 0 ? (
          <div className="flex items-center gap-4 py-2 text-ui text-muted-foreground">
            <Image src="/design/cat3-wave.webp" alt="" width={352} height={400} unoptimized className="cat-bob h-14 w-auto" />
            Your sessions here end with a short conversation with the cat{data.languageName ? ` in ${data.languageName}` : ""}. Reports land here.
          </div>
        ) : (
          data.history.map((h) => (
            <Link
              key={h.id}
              href={`/workspace/${workspaceId}/speaking/${h.id}`}
              className="life-card flex items-center gap-3.5 px-3.5 py-3 hover:bg-[var(--card-hover)] sm:px-4"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--accent-tint)] text-accent">
                <Mic className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ui font-semibold">{h.title}</span>
                <span className="block truncate text-caption text-faint">
                  {h.languageName} · {h.summaryLine} · {formatRelativeDate(h.createdAt)}
                </span>
              </span>
              <span className="hidden shrink-0 text-[13.5px] font-bold text-foreground sm:inline">Report</span>
              <ChevronRight className="size-4 shrink-0 text-faint" />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
