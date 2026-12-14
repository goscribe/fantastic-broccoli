"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Lightbulb } from "lucide-react";
import type { PartMarking } from "@/types";
import { assemble, gradeLmc, type CheckResult, type LmcSpec } from "@/lib/coding/lmc";
import { CodeBlock, CodeEditor } from "@/components/session/code-editor";
import { LmcSimulator } from "@/components/session/lmc-simulator";
import { MarkdownText } from "@/components/ui/markdown-text";
import { MarkBadge, MarkIcon, playLink } from "@/components/session/play-ui";
import { markTone } from "@/lib/mark-display";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/lmc";
import { cn } from "@/lib/utils";

export const LMC_KEYS = ["INP", "OUT", "LDA", "STA", "ADD", "SUB", "BRA", "BRZ", "BRP", "HLT", "DAT"];

export interface LmcResult {
  marking: PartMarking;
  answer: string;
  checks: CheckResult[];
}

/** The marking when the server cannot be reached: the same checks, run here. */
export function localLmcMarking(spec: LmcSpec, source: string): { marking: PartMarking; checks: CheckResult[] } {
  const { results } = gradeLmc(source, spec);
  const passed = results.filter((r) => r.passed).length;
  return {
    checks: results,
    marking: {
      points: results.map((r) => ({ requirements: "", point: 1, achievedPoints: r.passed ? 1 : 0, feedback: "" })),
      achievedPoints: passed,
      totalPoints: results.length,
      correct: passed === results.length,
      code: { gradedBy: "simulator", checks: results.map((r) => ({ passed: r.passed, got: r.got, ...(r.error ? { error: r.error } : {}) })) },
    },
  };
}

/**
 * A Little Man Computer exercise: write the assembly, watch it run in the
 * simulator on any input, then check it. Checking runs the program in the
 * simulator against every check in the spec (and the server runs the same
 * machine to give the marks).
 */
export function LmcExercise({
  spec,
  source,
  onSource,
  result,
  disabled,
}: {
  spec: LmcSpec;
  source: string;
  onSource: (s: string) => void;
  result: LmcResult | undefined;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const [inputs, setInputs] = useState<number[]>(spec.checks[0]?.inputs ?? []);
  const [hint, setHint] = useState(0);
  const [modelOpen, setModelOpen] = useState(false);
  const program = useMemo(() => assemble(result ? result.answer : source), [result, source]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3">
        <div className="min-w-0 space-y-2">
          <CodeEditor value={result ? result.answer : source} onChange={onSource} language="pseudocode" keys={LMC_KEYS} label={t("lmc.program")} disabled={!!result || disabled} minLines={10} />
          {program.errors.length > 0 && (
            <ul className="space-y-0.5 text-small font-semibold text-rose-700 dark:text-rose-300" data-lmc-errors>
              {program.errors.slice(0, 3).map((e, i) => (
                <li key={i}>{t("lmc.lineError").replace("{line}", String(e.line)).replace("{message}", e.message)}</li>
              ))}
            </ul>
          )}
          {!result && (
            <details className="group rounded-[14px] bg-muted/60 px-3.5 py-2.5">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-small font-extrabold text-foreground">
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
                {t("lmc.checksTitle").replace("{n}", String(spec.checks.length))}
              </summary>
              <ul className="mt-2 space-y-1 font-mono text-[13.5px]">
                {spec.checks.map((c, i) => (
                  <li key={i}>
                    <button type="button" className="text-left underline decoration-border-strong underline-offset-4" onClick={() => setInputs(c.inputs)}>
                      {checkLine(c.inputs, c.outputs, t)}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-caption text-muted-foreground">{t("lmc.tryCheck")}</p>
            </details>
          )}
          {spec.hints.length > 0 && !result && (
            <div>
              {hint < spec.hints.length && (
                <button type="button" className={playLink} onClick={() => setHint((h) => h + 1)}>
                  <Lightbulb className="size-4" aria-hidden />
                  {hint === 0 ? t("lmc.hint") : t("lmc.anotherHint")}
                </button>
              )}
              {spec.hints.slice(0, hint).map((h, i) => (
                <p key={i} className="mt-1 rounded-[14px] bg-muted px-3.5 py-2 text-ui leading-relaxed text-foreground">
                  {h}
                </p>
              ))}
            </div>
          )}
        </div>
        <LmcSimulator source={result ? result.answer : source} inputs={inputs} onInputsChange={setInputs} />
      </div>

      {result && (
        <section className="space-y-3 rounded-[20px] border border-border bg-card p-4" aria-live="polite" data-feedback data-correct={result.marking.correct ? "true" : "false"}>
          <div className="flex items-center gap-3">
            <MarkBadge ok={result.marking.correct} tone={markTone(result.marking.achievedPoints, result.marking.totalPoints)} />
            <div>
              <p className="text-[17px] font-extrabold leading-tight text-foreground">
                {t("lmc.checksPassed").replace("{n}", String(result.marking.achievedPoints)).replace("{total}", String(result.marking.totalPoints))}
              </p>
              <p className="text-small font-semibold text-muted-foreground">{t("lmc.gradedBy")}</p>
            </div>
          </div>
          <ul className="space-y-1.5">
            {result.checks.map((c, i) => (
              <li key={i} className="flex items-start gap-2">
                <MarkIcon tone={c.passed ? "correct" : "wrong"} className="mt-0.5" />
                <div className="min-w-0 flex-1 font-mono text-[13.5px] leading-[1.5]">
                  <button type="button" className="text-left" onClick={() => setInputs(c.inputs)}>
                    {checkLine(c.inputs, c.expected, t)}
                  </button>
                  {!c.passed && (
                    <div className={cn("break-words text-rose-700 dark:text-rose-300")}>{c.error ?? `${t("lmc.got")} ${c.got.join(", ") || "—"}`}</div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {[result.marking.summary, ...result.marking.points.map((p) => p.feedback)]
            .filter((f): f is string => !!f && !!f.trim())
            .filter((f, i, a) => a.indexOf(f) === i)
            .map((f, i) => (
              <div key={i} className="text-ui leading-relaxed text-foreground">
                <MarkdownText text={f} />
              </div>
            ))}
          <button type="button" className={playLink} onClick={() => setModelOpen((o) => !o)} aria-expanded={modelOpen}>
            <ChevronDown className={cn("size-4 transition-transform", modelOpen && "rotate-180")} aria-hidden />
            {t("coding.showSolution")}
          </button>
          {modelOpen && (
            <div className="space-y-2">
              <CodeBlock code={spec.solution} label={t("coding.solution")} />
              {spec.explanation && <p className="text-ui leading-relaxed text-foreground">{spec.explanation}</p>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function checkLine(inputs: number[], outputs: number[], t: (k: string) => string) {
  return `${t("lmc.in")} ${inputs.join(", ") || "—"} → ${t("lmc.out")} ${outputs.join(", ") || "—"}`;
}
