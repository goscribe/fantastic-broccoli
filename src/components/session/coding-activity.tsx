"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, ChevronDown, Lightbulb, Loader2, RotateCcw } from "lucide-react";
import type { CodeQuestion, PartMarking, WorksheetContent } from "@/types";
import { markWorksheetAnswer } from "@/lib/api/study";
import { restoredDraft, useActivityDraft } from "@/lib/use-activity-draft";
import {
  blanksLeft,
  codeRunPayload,
  emptyTrace,
  markPredict,
  markTrace,
  normalizeOutput,
  startingCode,
  traceAnswer,
  writesCode,
  type TraceCell,
} from "@/lib/coding/code-question";
import type { PyTestResult } from "@/lib/coding/python-sandbox";
import { pythonRunner, type RunnerState } from "@/lib/coding/python-runner";
import { CodeBlock, CodeEditor } from "@/components/session/code-editor";
import { LmcExercise, localLmcMarking, type LmcResult } from "@/components/session/lmc-exercise";
import { MarkdownText } from "@/components/ui/markdown-text";
import { ItemDots, MarkBadge, MarkIcon, PlayPrimary, playField, playLink, playQuiet } from "@/components/session/play-ui";
import { markTone } from "@/lib/mark-display";
import { toast } from "@/lib/toast";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/coding";
import { cn } from "@/lib/utils";

type Marker = typeof markWorksheetAnswer;

interface CodingActivityProps {
  activityId: string;
  content: WorksheetContent;
  draft?: Record<string, unknown>;
  onComplete: () => void;
  /** Design previews pass a stand-in marker; the session uses the server's. */
  mark?: Marker;
  /** Design previews: a stand-in for the browser's Python. */
  runTests?: (source: string, q: CodeQuestion) => Promise<PyTestResult[] | null>;
}

/** One question's result: the marking, plus what ran in the browser. */
export interface CodeResult {
  marking: PartMarking;
  run?: PyTestResult[];
  /** The answer that was marked (Try again edits a copy). */
  answer: string;
}

interface CodingDraft {
  index: number;
  code: Record<number, string>;
  predict: Record<number, string>;
  trace: Record<number, string[][]>;
  results: Record<number, CodeResult>;
  lmcResults: Record<number, LmcResult>;
}

function useRunnerState(active: boolean): RunnerState {
  const runner = pythonRunner();
  const state = useSyncExternalStore(
    (l) => runner.subscribe(l),
    () => runner.state,
    () => "idle" as RunnerState,
  );
  useEffect(() => {
    if (active) runner.warm();
  }, [active, runner]);
  return state;
}

/**
 * Coding practice, one question at a time (inference-backend
 * coding_questions.py): write a function or program, predict the output,
 * find and fix the bug, complete the missing line(s), or fill in a trace
 * table. Python is run here, in a sandboxed frame (lib/coding/python-sandbox.ts),
 * against the question's tests; Java and pseudocode are not run anywhere and
 * the marker works each test through by reasoning, which the result says.
 * Feedback comes from the server's marker in the student's language; a
 * wrong attempt goes to their mistakes there.
 */
export function CodingActivity({ activityId, content, draft, onComplete, mark = markWorksheetAnswer, runTests }: CodingActivityProps) {
  const { t } = useI18n();
  const steps = content.steps.filter((s) => s.parts[0]?.code || s.parts[0]?.lmc);
  const restored = restoredDraft(activityId, draft) as Partial<CodingDraft> | undefined;
  const [index, setIndex] = useState(Math.min(restored?.index ?? 0, Math.max(0, steps.length - 1)));
  const [code, setCode] = useState<Record<number, string>>(restored?.code ?? {});
  const [predict, setPredict] = useState<Record<number, string>>(restored?.predict ?? {});
  const [trace, setTrace] = useState<Record<number, string[][]>>(restored?.trace ?? {});
  const [results, setResults] = useState<Record<number, CodeResult>>(restored?.results ?? {});
  const [lmcResults, setLmcResults] = useState<Record<number, LmcResult>>(restored?.lmcResults ?? {});
  const [checking, setChecking] = useState<"" | "running" | "marking">("");
  const [hintOpen, setHintOpen] = useState<Record<number, boolean>>({});
  const [modelOpen, setModelOpen] = useState<Record<number, boolean>>({});
  useActivityDraft(activityId, { index, code, predict, trace, results, lmcResults });

  const step = steps[index];
  const part = step?.parts[0];
  const q = part?.code;
  const runnerState = useRunnerState(!!q?.runnable && !runTests);
  const states = steps.map((_, i) => {
    const r = results[i] ?? lmcResults[i];
    return (r ? (r.marking.correct ? "right" : "wrong") : "todo") as "right" | "wrong" | "todo";
  });
  const last = index >= steps.length - 1;

  if (step && part?.lmc) {
    const spec = part.lmc;
    const lmcResult = lmcResults[index];
    const source = code[index] ?? spec.starter;
    const checkLmc = async () => {
      setChecking("running");
      const local = localLmcMarking(spec, source);
      let marking: PartMarking = local.marking;
      try {
        marking = await mark({ activityId, stepIndex: content.steps.indexOf(step), partIndex: 0, answer: source });
      } catch {
        // Offline or the marker failed: the simulator's own checks are the marks.
      }
      setChecking("");
      setLmcResults((prev) => ({ ...prev, [index]: { marking, answer: source, checks: local.checks } }));
    };
    return (
      <div className="space-y-4 pb-2" data-testid="coding" data-kind="lmc">
        <div className="flex items-center justify-between gap-3">
          <p data-scroll-line className="text-small font-semibold text-muted-foreground">
            {t("lmc.eyebrow")}
            {steps.length > 1 && <span className="tabular-nums"> · {index + 1}/{steps.length}</span>}
          </p>
          <ItemDots states={states} current={index} />
        </div>
        <div>
          {step.title && <h2 className="text-[22px] font-extrabold leading-tight text-foreground sm:text-[24px]">{step.title}</h2>}
          <div className="mt-1.5 text-[16px] leading-relaxed text-foreground">
            <MarkdownText text={part.prompt || spec.task} />
          </div>
        </div>
        <LmcExercise spec={spec} source={source} onSource={(v) => setCode((prev) => ({ ...prev, [index]: v }))} result={lmcResult} disabled={!!checking} />
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
          {lmcResult && !lmcResult.marking.correct && (
            <button
              type="button"
              className={playQuiet}
              onClick={() =>
                setLmcResults((prev) => {
                  const next = { ...prev };
                  delete next[index];
                  return next;
                })
              }
              data-try-again
            >
              <RotateCcw className="size-4" aria-hidden />
              {t("coding.tryAgain")}
            </button>
          )}
          {lmcResult ? (
            <PlayPrimary onClick={() => (last ? onComplete() : setIndex(index + 1))}>
              {last ? t("coding.continue") : t("coding.next")}
              <ArrowRight className="ml-1.5 size-4" />
            </PlayPrimary>
          ) : (
            <PlayPrimary onClick={() => void checkLmc()} disabled={!!checking || !source.trim()} data-check>
              {checking ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  {t("coding.checking")}
                </>
              ) : (
                t("lmc.check")
              )}
            </PlayPrimary>
          )}
        </div>
      </div>
    );
  }

  if (!step || !part || !q) {
    return <PlayPrimary onClick={onComplete}>{t("coding.continue")}</PlayPrimary>;
  }

  const stepIndex = content.steps.indexOf(step);
  const result = results[index];
  const myCode = code[index] ?? startingCode(q);
  const myPredict = predict[index] ?? "";
  const myTrace = trace[index] ?? (q.trace ? emptyTrace(q.trace) : []);
  const answer = writesCode(q.kind) ? myCode : q.kind === "predict" ? myPredict : traceAnswer(myTrace);
  const empty =
    writesCode(q.kind) ? !myCode.trim() || (myCode.trim() === q.code.trim() && q.kind !== "write") : q.kind === "predict" ? !myPredict.trim() : myTrace.every((r) => r.every((c) => !c.trim()));
  const langName = t(`coding.lang.${q.language}`);
  const timeoutText = t("coding.timeout");

  const check = async () => {
    setChecking(q.runnable ? "running" : "marking");
    let run: PyTestResult[] | null = null;
    if (q.runnable) {
      run = runTests ? await runTests(myCode, q) : await pythonRunner().runTests(myCode, q.tests, timeoutText);
      setChecking("marking");
    }
    let marking: PartMarking | null = null;
    try {
      marking = await mark({ activityId, stepIndex, partIndex: 0, answer, ...(run ? { codeRun: codeRunPayload(run) } : {}) });
    } catch {
      marking = localMarking(q, answer, run);
      if (!marking) toast.error(t("coding.markFailed"));
    }
    setChecking("");
    if (marking) setResults((prev) => ({ ...prev, [index]: { marking: marking!, answer, ...(run ? { run } : {}) } }));
  };

  const tryAgain = () =>
    setResults((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });

  return (
    <div className="space-y-4 pb-2" data-testid="coding" data-kind={q.kind}>
      <div className="flex items-center justify-between gap-3">
        <p data-scroll-line className="text-small font-semibold text-muted-foreground">
          {t(`coding.kind.${q.kind}`)} · {langName}
          {steps.length > 1 && <span className="tabular-nums"> · {index + 1}/{steps.length}</span>}
        </p>
        <ItemDots states={states} current={index} />
      </div>

      <div>
        {step.title && <h2 className="text-[22px] font-extrabold leading-tight text-foreground sm:text-[24px]">{step.title}</h2>}
        {part.prompt && (
          <div className="mt-1.5 text-[16px] leading-relaxed text-foreground">
            <MarkdownText text={part.prompt} />
          </div>
        )}
        {q.language === "pseudocode" && <p className="mt-1 text-small font-semibold text-muted-foreground">{t("coding.pseudoStyle").replace("{style}", styleName(q.style))}</p>}
      </div>

      {(q.kind === "predict" || q.kind === "trace") && <CodeBlock code={q.code} label={t("coding.codeLabel")} />}
      {(q.kind === "predict" || q.kind === "trace") && q.stdin && (
        <p className="text-small font-semibold text-muted-foreground">
          {t("coding.input")} <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">{q.stdin.replace(/\n/g, " ⏎ ")}</code>
        </p>
      )}

      {writesCode(q.kind) && (
        <>
          <CodeEditor
            value={result ? result.answer : myCode}
            onChange={(v) => setCode((prev) => ({ ...prev, [index]: v }))}
            language={q.language}
            label={t(`coding.editorLabel.${q.kind}`)}
            disabled={!!result || !!checking}
            minLines={Math.min(14, Math.max(5, q.code.split("\n").length + 1))}
          />
          {q.kind === "complete" && !result && blanksLeft(myCode) > 0 && (
            <p className="text-small font-semibold text-muted-foreground">{t("coding.gapsLeft").replace("{n}", String(blanksLeft(myCode)))}</p>
          )}
          {!result && <TestList q={q} />}
          {q.runnable && !result && runnerState !== "ready" && !runTests && (
            <p className="flex items-center gap-1.5 text-small font-semibold text-muted-foreground" aria-live="polite" data-runner={runnerState}>
              {runnerState === "unavailable" ? (
                t("coding.pythonUnavailable")
              ) : (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  {t("coding.pythonLoading")}
                </>
              )}
            </p>
          )}
          {!q.runnable && !result && <p className="text-small leading-[1.4] text-muted-foreground" data-not-run>{t(`coding.notRun.${q.language === "java" ? "java" : "pseudocode"}`)}</p>}
        </>
      )}

      {q.kind === "predict" && (
        <div>
          <label htmlFor={`${activityId}-predict-${index}`} className="text-ui font-extrabold text-foreground">
            {t("coding.predictLabel")}
          </label>
          <textarea
            id={`${activityId}-predict-${index}`}
            value={result ? result.answer : myPredict}
            onChange={(e) => setPredict((prev) => ({ ...prev, [index]: e.target.value }))}
            disabled={!!result || !!checking}
            rows={Math.max(3, (q.expectedOutput ?? "").split("\n").length + 1)}
            placeholder={t("coding.predictPlaceholder")}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className={cn(playField, "mt-2 whitespace-pre font-mono text-[15px]")}
          />
        </div>
      )}

      {q.kind === "trace" && q.trace && (
        <TraceGrid
          columns={q.trace.columns}
          rows={result ? (JSON.parse(result.answer).rows as string[][]) : myTrace}
          expected={q.trace.rows}
          cells={result ? (result.marking.code?.cells ?? markTrace(JSON.parse(result.answer).rows, q.trace).cells) : null}
          disabled={!!checking}
          onChange={(r, c, v) =>
            setTrace((prev) => {
              const table = (prev[index] ?? emptyTrace(q.trace!)).map((row) => [...row]);
              table[r][c] = v;
              return { ...prev, [index]: table };
            })
          }
        />
      )}

      {q.hint && !result && (
        <div>
          <button type="button" className={playLink} onClick={() => setHintOpen((p) => ({ ...p, [index]: !p[index] }))} aria-expanded={!!hintOpen[index]}>
            <Lightbulb className="size-4" aria-hidden />
            {t("coding.hint")}
          </button>
          {hintOpen[index] && <p className="mt-1 rounded-[14px] bg-muted px-3.5 py-2.5 text-ui leading-relaxed text-foreground">{q.hint}</p>}
        </div>
      )}

      {result && <CodeFeedback q={q} result={result} modelOpen={!!modelOpen[index]} toggleModel={() => setModelOpen((p) => ({ ...p, [index]: !p[index] }))} />}

      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
        {result && !result.marking.correct && (
          <button type="button" className={playQuiet} onClick={tryAgain} data-try-again>
            <RotateCcw className="size-4" aria-hidden />
            {t("coding.tryAgain")}
          </button>
        )}
        {result ? (
          <PlayPrimary onClick={() => (last ? onComplete() : setIndex(index + 1))}>
            {last ? t("coding.continue") : t("coding.next")}
            <ArrowRight className="ml-1.5 size-4" />
          </PlayPrimary>
        ) : (
          <PlayPrimary onClick={() => void check()} disabled={!!checking || empty} data-check>
            {checking ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                {checking === "running" ? t("coding.running") : t("coding.checking")}
              </>
            ) : q.runnable ? (
              t("coding.runCheck")
            ) : (
              t("coding.check")
            )}
          </PlayPrimary>
        )}
      </div>
    </div>
  );
}

const STYLE_NAMES: Record<string, string> = { aqa: "AQA", ocr: "OCR", cie: "Cambridge", ib: "IB", ap_csp: "AP CSP", edexcel: "Edexcel" };
const styleName = (s?: string) => (s && STYLE_NAMES[s]) || "exam";

/** Offline, or the marker failed: the exact-match kinds and a browser run still give a mark. */
export function localMarking(q: CodeQuestion, answer: string, run: PyTestResult[] | null): PartMarking | null {
  if (q.kind === "predict") {
    const r = markPredict(answer, q.expectedOutput ?? "");
    return { points: [{ requirements: "", point: 1, achievedPoints: r.correct ? 1 : 0, feedback: q.explanation }], achievedPoints: r.correct ? 1 : 0, totalPoints: 1, correct: r.correct, code: { gradedBy: "exact", lines: r.lines, expectedOutput: normalizeOutput(q.expectedOutput ?? "") } };
  }
  if (q.kind === "trace" && q.trace) {
    let rows: string[][] = [];
    try {
      rows = JSON.parse(answer).rows;
    } catch {
      /* empty table */
    }
    const r = markTrace(rows, q.trace);
    const achieved = r.columns.filter(Boolean).length;
    return { points: q.trace.columns.map((c, i) => ({ requirements: c, point: 1, achievedPoints: r.columns[i] ? 1 : 0, feedback: "" })), achievedPoints: achieved, totalPoints: q.trace.columns.length, correct: r.correct, summary: q.explanation, code: { gradedBy: "exact", cells: r.cells } };
  }
  if (run && run.length) {
    const achieved = run.filter((x) => x.passed).length;
    return { points: run.map((x) => ({ requirements: "", point: 1, achievedPoints: x.passed ? 1 : 0, feedback: "" })), achievedPoints: achieved, totalPoints: run.length, correct: achieved === run.length, code: { gradedBy: "tests", tests: run.map((x) => ({ passed: x.passed })) } };
  }
  return null;
}

function TestList({ q }: { q: CodeQuestion }) {
  const { t } = useI18n();
  if (!q.tests.length) return null;
  return (
    <details className="group rounded-[14px] bg-muted/60 px-3.5 py-2.5" data-tests>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-small font-extrabold text-foreground">
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        {t("coding.testsTitle").replace("{n}", String(q.tests.length))}
      </summary>
      <ul className="mt-2 space-y-1">
        {q.tests.map((test, i) => (
          <li key={i} className="overflow-x-auto font-mono text-[13.5px] leading-[1.5] text-foreground">
            <TestText test={test} />
          </li>
        ))}
      </ul>
    </details>
  );
}

function TestText({ test }: { test: CodeQuestion["tests"][number] }) {
  const { t } = useI18n();
  if (test.call) {
    return (
      <span className="whitespace-pre">
        {test.call} <span className="text-muted-foreground">→</span> {test.expected}
      </span>
    );
  }
  return (
    <span className="whitespace-pre">
      {test.stdin ? `${t("coding.input")} ${test.stdin.replace(/\n/g, " ⏎ ")}  ` : ""}
      <span className="text-muted-foreground">{t("coding.prints")}</span> {(test.stdout ?? "").replace(/\n/g, " ⏎ ")}
    </span>
  );
}

function TraceGrid({
  columns,
  rows,
  expected,
  cells,
  disabled,
  onChange,
}: {
  columns: string[];
  rows: string[][];
  expected: string[][];
  cells: TraceCell[][] | null;
  disabled: boolean;
  onChange: (r: number, c: number, v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto rounded-[16px] border border-border" data-trace>
      <table className="w-full min-w-max border-separate border-spacing-0 text-[15px]">
        <caption className="sr-only">{t("coding.traceCaption")}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col" className="bg-muted/70 px-2 py-2 text-left font-mono text-[14px] font-bold text-foreground">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {expected.map((_, r) => (
            <tr key={r}>
              {columns.map((c, ci) => {
                const tone = cells?.[r]?.[ci];
                const want = expected[r]?.[ci] ?? "";
                return (
                  <td key={c} className="border-t border-border px-1 py-1 align-top">
                    {cells ? (
                      <div
                        className={cn(
                          "min-h-9 min-w-14 rounded-[8px] px-2 py-1.5 font-mono text-[15px]",
                          tone === "right" && "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
                          tone === "wrong" && "bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
                        )}
                        data-cell={tone}
                      >
                        <span className={cn(tone === "wrong" && "line-through decoration-rose-400")}>{rows[r]?.[ci] || (tone === "wrong" ? "—" : "")}</span>
                        {tone === "wrong" && <span className="ml-1.5 font-bold text-foreground">{want || "—"}</span>}
                      </div>
                    ) : (
                      <input
                        value={rows[r]?.[ci] ?? ""}
                        onChange={(e) => onChange(r, ci, e.target.value)}
                        disabled={disabled}
                        aria-label={t("coding.traceCell").replace("{col}", c).replace("{row}", String(r + 1))}
                        autoCapitalize="off"
                        autoCorrect="off"
                        autoComplete="off"
                        spellCheck={false}
                        className="h-9 w-full min-w-14 rounded-[8px] border border-border bg-card px-2 font-mono text-[15px] text-foreground outline-none focus:border-foreground"
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** After a check: the score, each test (or output line), the marker's feedback, and the model answer. */
export function CodeFeedback({ q, result, modelOpen, toggleModel }: { q: CodeQuestion; result: CodeResult; modelOpen: boolean; toggleModel: () => void }) {
  const { t } = useI18n();
  const { marking } = result;
  const tone = markTone(marking.achievedPoints, marking.totalPoints);
  const gradedBy = marking.code?.gradedBy ?? (result.run ? "tests" : q.kind === "predict" || q.kind === "trace" ? "exact" : "reasoning");
  const feedback = [marking.summary, ...marking.points.map((p) => p.feedback)].filter((f): f is string => !!f && !!f.trim());
  const uniqueFeedback = [...new Set(feedback)];
  const headline =
    gradedBy === "tests"
      ? t("coding.testsPassed").replace("{n}", String(marking.achievedPoints)).replace("{total}", String(marking.totalPoints))
      : marking.correct
        ? t("coding.right")
        : t("coding.marks").replace("{n}", String(marking.achievedPoints)).replace("{total}", String(marking.totalPoints));

  return (
    <section className="space-y-3 rounded-[20px] border border-border bg-card p-4" aria-live="polite" data-feedback data-correct={marking.correct ? "true" : "false"}>
      <div className="flex items-center gap-3">
        <MarkBadge ok={marking.correct} tone={tone} />
        <div>
          <p className="text-[17px] font-extrabold leading-tight text-foreground">{headline}</p>
          <p className="text-small font-semibold text-muted-foreground">{t(`coding.gradedBy.${gradedBy === "reasoning" ? (q.language === "java" ? "java" : "pseudocode") : gradedBy}`)}</p>
        </div>
      </div>

      {gradedBy === "tests" && result.run && (
        <ul className="space-y-1.5" data-test-results>
          {q.tests.map((test, i) => {
            const r = result.run![i];
            return (
              <li key={i} className="flex items-start gap-2">
                <MarkIcon tone={r?.passed ? "correct" : "wrong"} className="mt-0.5" />
                <div className="min-w-0 flex-1 overflow-x-auto font-mono text-[13.5px] leading-[1.5]">
                  <TestText test={test} />
                  {!r?.passed && r?.error && <div className="whitespace-pre-wrap break-words text-rose-700 dark:text-rose-300">{r.error}</div>}
                  {!r?.passed && !r?.error && r?.got !== undefined && (
                    <div className="whitespace-pre text-rose-700 dark:text-rose-300">
                      {t("coding.got")} {r.got.replace(/\n/g, " ⏎ ")}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {gradedBy === "reasoning" && marking.points.length > 1 && (
        <ul className="space-y-1.5">
          {marking.points.map((p, i) => (
            <li key={i} className="flex items-start gap-2 text-small">
              <MarkIcon tone={markTone(p.achievedPoints, p.point)} className="mt-0.5" />
              <span className="min-w-0 break-words font-mono text-[13.5px]">{q.tests[i] ? <TestText test={q.tests[i]} /> : p.requirements}</span>
            </li>
          ))}
        </ul>
      )}

      {q.kind === "predict" && !marking.correct && (
        <div>
          <p className="text-small font-extrabold text-foreground">{t("coding.realOutput")}</p>
          <pre className="mt-1 overflow-x-auto rounded-[12px] bg-muted px-3 py-2 font-mono text-[14px] leading-[1.5]">
            {(marking.code?.expectedOutput ?? normalizeOutput(q.expectedOutput ?? "")).split("\n").map((line, i) => (
              <div key={i} className={cn(marking.code?.lines?.[i] === false && "font-bold text-rose-700 dark:text-rose-300")}>
                {line || " "}
              </div>
            ))}
          </pre>
        </div>
      )}

      {uniqueFeedback.length > 0 && (
        <div className="space-y-1.5 text-ui leading-relaxed text-foreground" data-marker-feedback>
          {uniqueFeedback.map((f, i) => (
            <MarkdownText key={i} text={f} />
          ))}
        </div>
      )}

      {(q.solution || q.explanation) && (
        <div>
          <button type="button" className={playLink} onClick={toggleModel} aria-expanded={modelOpen}>
            <ChevronDown className={cn("size-4 transition-transform", modelOpen && "rotate-180")} aria-hidden />
            {t(writesCode(q.kind) ? "coding.showSolution" : "coding.showWhy")}
          </button>
          {modelOpen && (
            <div className="mt-2 space-y-2">
              {writesCode(q.kind) && q.solution && <CodeBlock code={q.solution} label={t("coding.solution")} />}
              {q.explanation && !uniqueFeedback.includes(q.explanation) && <p className="text-ui leading-relaxed text-foreground">{q.explanation}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
