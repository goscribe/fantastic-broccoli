"use client";

import Image from "next/image";
import { Check, Lightbulb, MessageCircle, Sparkles, Volume2 } from "lucide-react";
import type { SpeakingConversation } from "@/lib/api/speaking";
import { useSpeaker } from "@/components/speaking/use-speaker";
import { cn } from "@/lib/utils";

/**
 * The after-speaking report: what went well, the corrections to remember
 * (each with "Hear it"), the words and structures used against the topic's
 * target words, a note on fluency, and one thing to try next time. No score.
 */
export function SpeakingReportView({ conversation, actions }: { conversation: SpeakingConversation; actions?: React.ReactNode }) {
  const report = conversation.report;
  const { play, playing, loadingKey } = useSpeaker(conversation.id, conversation.speechTag);
  if (!report) return null;

  // The student line each correction came from (for the server-voice fallback).
  const lineOf = (right: string) => conversation.lines.findIndex((l) => l.role === "student" && l.correction?.right === right);

  return (
    <div className="space-y-6" data-testid="speaking-report">
      <div className="life-rise flex items-center gap-4">
        <Image src="/design/cat3-trophy.webp" alt="" width={96} height={96} unoptimized className="cat-bob h-[76px] w-auto shrink-0 select-none" />
        <div className="min-w-0">
          <p className="text-small font-semibold text-muted-foreground">After-speaking report · {conversation.languageName}</p>
          <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-foreground sm:text-[26px]">Nice talking!</h2>
          <p className="mt-0.5 text-ui font-bold text-accent" data-testid="speaking-summary">{report.summaryLine}</p>
        </div>
      </div>

      <Section icon={<Sparkles className="size-4" />} title="What went well">
        <ul className="space-y-2">
          {report.wentWell.map((w) => (
            <li key={w} className="flex gap-2.5 text-ui text-foreground">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                <Check className="size-3" strokeWidth={3.5} />
              </span>
              <span>{w}</span>
            </li>
          ))}
        </ul>
      </Section>

      {report.corrections.length > 0 && (
        <Section icon={<Lightbulb className="size-4" />} title={`${report.corrections.length === 1 ? "A fix" : `${report.corrections.length} fixes`} to remember`}>
          <ul className="space-y-2.5">
            {report.corrections.map((c, i) => {
              const key = `fix-${i}`;
              return (
                <li key={key} className="flex items-start gap-3 rounded-[20px] bg-amber-50 px-4 py-3 ring-1 ring-inset ring-amber-200/70">
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-bold leading-snug text-foreground">
                      <span className="rounded bg-[var(--hl)]/70 px-1">{c.right}</span>
                      <span className="ml-2 text-small font-semibold text-muted-foreground">
                        not <s className="decoration-rose-400">{c.wrong}</s>
                      </span>
                    </p>
                    {c.note && <p className="mt-1 text-small text-muted-foreground">{c.note}</p>}
                    {c.correctedSentence && c.correctedSentence !== c.right && <p className="mt-1 text-small italic text-foreground/80">“{c.correctedSentence}”</p>}
                  </div>
                  <HearButton
                    busy={loadingKey === key}
                    active={playing === key}
                    onClick={() => void play({ key, text: c.correctedSentence || c.right, lineIndex: Math.max(0, lineOf(c.right)), part: "correction" })}
                  />
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Section icon={<MessageCircle className="size-4" />} title="Words you used">
        {report.wordsUsed.length + report.ownWords.length === 0 ? (
          <p className="text-ui text-muted-foreground">None of the topic words came up this time.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {report.wordsUsed.map((w) => (
              <Chip key={w} tone="used">
                <Check className="size-3.5" strokeWidth={3} /> {w}
              </Chip>
            ))}
            {report.ownWords.map((w) => (
              <Chip key={w} tone="own">{w}</Chip>
            ))}
          </div>
        )}
        {report.wordsToTry.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-small font-semibold text-muted-foreground">Topic words to try next time</p>
            <div className="flex flex-wrap gap-1.5">
              {report.wordsToTry.map((w) => (
                <Chip key={w} tone="try">{w}</Chip>
              ))}
            </div>
          </div>
        )}
        {report.structures.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-small font-semibold text-muted-foreground">Structures you used</p>
            <ul className="space-y-1 text-ui text-foreground">
              {report.structures.map((s) => (
                <li key={s}>· {s}</li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Fluency">
        <p className="text-ui text-foreground">{report.fluency.note}</p>
      </Section>

      <div className="rounded-[20px] bg-[var(--accent-tint)] px-4 py-3.5">
        <p className="text-small font-extrabold uppercase tracking-wide text-accent">Next time</p>
        <p className="mt-0.5 text-ui font-semibold text-foreground">{report.suggestion}</p>
      </div>

      {actions}
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="life-rise">
      <h3 className="mb-2 flex items-center gap-1.5 text-ui font-extrabold text-foreground">
        {icon && <span className="text-accent">{icon}</span>}
        {title}
      </h3>
      {children}
    </section>
  );
}

function Chip({ tone, children }: { tone: "used" | "own" | "try"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-[14px] font-semibold",
        tone === "used" && "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200",
        tone === "own" && "bg-muted text-foreground",
        tone === "try" && "bg-card text-muted-foreground ring-1 ring-inset ring-[var(--edge)]",
      )}
    >
      {children}
    </span>
  );
}

export function HearButton({ onClick, active, busy, label = "Hear it", className }: { onClick: () => void; active?: boolean; busy?: boolean; label?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "inline-flex min-h-9 shrink-0 touch-manipulation items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition-colors",
        active ? "bg-accent text-white" : "bg-card text-foreground ring-1 ring-inset ring-[var(--edge)] hover:bg-muted",
        busy && "opacity-60",
        className,
      )}
    >
      <Volume2 className={cn("size-4", active && "animate-pulse motion-reduce:animate-none")} />
      {label}
    </button>
  );
}
