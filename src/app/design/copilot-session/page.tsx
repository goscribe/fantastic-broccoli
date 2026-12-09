"use client";

import { use, useEffect, useRef, useState } from "react";
import { Copilot, CopilotTrigger } from "@/components/ai/copilot";
import { MarkdownText } from "@/components/ui/markdown-text";
import { UI_LOCALES, setUiLocale, type Locale } from "@/lib/i18n";

/**
 * Design preview of the session copilot beside a question, for screenshots.
 * Needs an API that answers the copilot calls (the screenshot script mocks
 * them); /design is a dev-only route.
 *   ?open=0         the cat tab only
 *   ?ask=hint|why   a Hint / Why? tap, with the question pinned
 *   ?state=wrong|right  the student has answered question 3
 *   ?nudge=1        the cat tab bounces
 *   ?lang=es        the UI in another language (saved, like the Settings picker)
 */
const QUESTION =
  "A committee of $3$ is chosen from $8$ people. Which expression gives the number of different committees?";
const OPTIONS = ["$8 \\times 7 \\times 6$", "$\\binom{8}{3}$", "$3^8$", "$\\frac{8!}{3!}$"];

export default function CopilotSessionPreview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = use(searchParams);
  const [open, setOpen] = useState(q.open !== "0");
  const column = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.lang && q.lang in UI_LOCALES) setUiLocale(q.lang as Locale);
  }, [q.lang]);
  const intent = q.ask === "hint" ? "hint" : q.ask === "why" ? "why" : null;
  const ask: Parameters<typeof Copilot>[0]["ask"] = intent
      ? {
          intent,
          id: 1,
          label: intent === "hint" ? "Hint for question 3" : "Why? Question 3",
          pinned: `Question 3 · ${QUESTION}`,
        }
      : undefined;
  const status = q.state === "wrong" ? "wrong" : q.state === "right" ? "right" : "unanswered";
  return (
    <div className="flex h-dvh bg-background">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4">
          <span className="text-[14px] font-bold">Combinations</span>
          <span className="text-[13px] text-muted-foreground">Question 3 of 5</span>
          <span className="ml-auto" />
          {!open && <CopilotTrigger compact onClick={() => setOpen(true)} nudge={q.nudge === "1" ? 1 : 0} />}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div ref={column} className="mx-auto flex max-w-[640px] flex-col gap-4 px-4 py-8">
            <div className="text-[18px] font-bold leading-snug">
              <MarkdownText text={QUESTION} />
            </div>
            {OPTIONS.map((o, i) => (
              <div
                key={o}
                className={`rounded-[14px] border px-4 py-3 text-[15px] ${q.state === "wrong" && i === 0 ? "border-red-300 bg-red-50" : "border-border bg-card"}`}
              >
                <span className="mr-2 font-bold text-muted-foreground">{String.fromCharCode(65 + i)}</span>
                <MarkdownText text={o} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <Copilot
        open={open}
        onClose={() => setOpen(false)}
        ask={ask}
        item={{ key: "design-activity:2", number: 3, status, text: QUESTION }}
        sheet={!!ask}
        workspaceId="design"
        studySessionId="design-session"
        activity={{ activityId: "design-activity", itemIndex: 2 }}
        page="Design preview"
        context="Session: Combinations"
      />
      {!open && <CopilotTrigger onClick={() => setOpen(true)} nudge={q.nudge === "1" ? 1 : 0} />}
    </div>
  );
}
