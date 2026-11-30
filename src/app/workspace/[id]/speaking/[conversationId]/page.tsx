"use client";

import Link from "next/link";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { SpeakingReportView } from "@/components/speaking/speaking-report";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadError } from "@/components/ui/load-error";
import { speakingApi } from "@/lib/api/speaking";
import { buttonClass } from "@/components/ui/button";
import "@/app/design/design.css";

/** An after-speaking report, reachable later from the subject's "Speaking" history. */
export default function SpeakingReportPage({ params }: { params: Promise<{ id: string; conversationId: string }> }) {
  const { id, conversationId } = use(params);
  const workspaceId = decodeURIComponent(id);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["speaking-conversation", conversationId],
    queryFn: () => speakingApi.get(decodeURIComponent(conversationId)),
  });

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[680px] px-4 pb-16 pt-5 sm:px-6 sm:pt-8">
        <Link href={`/workspace/${workspaceId}`} className="mb-4 inline-flex min-h-10 items-center gap-1.5 text-[14px] font-bold text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back to subject
        </Link>
        {isLoading && (
          <div className="space-y-4">
            <Skeleton className="h-20 rounded-[var(--r-card)]" />
            <Skeleton className="h-40 rounded-[var(--r-card)]" />
          </div>
        )}
        {error && <LoadError onRetry={() => void refetch()} />}
        {data && !data.report && (
          <p className="text-ui text-muted-foreground">This conversation has not finished yet. Its report appears once you finish it in the session.</p>
        )}
        {data?.report && (
          <>
            <p className="mb-4 text-small text-muted-foreground">
              {data.scenario || data.topic} · {new Date(data.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
            </p>
            <SpeakingReportView
              conversation={data}
              actions={
                <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
                  <Link href={`/workspace/${workspaceId}/session/${data.sessionId}`} className={buttonClass({ variant: "secondary", size: "lg" })}>
                    Open the session
                  </Link>
                  <Link href={`/workspace/${workspaceId}`} className={buttonClass({ variant: "primary", size: "lg" })}>
                    Done
                  </Link>
                </div>
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
