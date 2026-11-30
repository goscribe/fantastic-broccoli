"use client";

import { useRef, useState } from "react";
import { ArrowRight, Check, Loader2, X } from "lucide-react";
import type { CellMark, ConjugationTable, PartMarking, WorksheetContent } from "@/types";
import { markWorksheetAnswer } from "@/lib/api/study";
import { restoredDraft, useActivityDraft } from "@/lib/use-activity-draft";
import { accentKeys, insertAtCaret, markTableLocally } from "@/lib/language-answer";
import { MarkdownText } from "@/components/ui/markdown-text";
import { PlayPrimary } from "@/components/session/play-ui";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/language";
import { cn } from "@/lib/utils";

type Marker = typeof markWorksheetAnswer;

interface ConjugationActivityProps {
  activityId: string;
  content: WorksheetContent;
  draft?: Record<string, unknown>;
  onComplete: () => void;
  /** Design previews pass a stand-in marker; the session uses the server's. */
  mark?: Marker;
}

interface TableResult {
  cells: CellMark[];
  achieved: number;
  total: number;
}

interface ConjugationDraft {
  index: number;
  cells: Record<string, string>[];
  results: (TableResult | null)[];
}

/**
 * Conjugation tables: one verb at a time, a real two-column table (pronoun,
 * form) with some forms given and the rest to type. Tab and Enter move
 * between the blanks; the accent row types the language's letters into the
 * blank in focus. Check marks every cell (accents accepted but flagged,
 * optional cells such as vosotros not required) and shows the right form
 * beside any miss.
 */
export function ConjugationActivity({ activityId, content, draft, onComplete, mark = markWorksheetAnswer }: ConjugationActivityProps) {
  const { t } = useI18n();
  const tables = content.steps.map((s) => s.parts[0]?.table).filter((x): x is ConjugationTable => !!x);
  const restored = restoredDraft(activityId, draft) as Partial<ConjugationDraft> | undefined;
  const [index, setIndex] = useState(Math.min(restored?.index ?? 0, Math.max(0, tables.length - 1)));
  const [cells, setCells] = useState<Record<string, string>[]>(
    tables.map((_, i) => restored?.cells?.[i] ?? {}),
  );
  const [results, setResults] = useState<(TableResult | null)[]>(tables.map((_, i) => restored?.results?.[i] ?? null));
  const [checking, setChecking] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const focused = useRef<number>(0);
  useActivityDraft(activityId, { index, cells, results });

  const table = tables[index];
  if (!table) {
    return (
      <PlayPrimary onClick={onComplete}>
        {t("conj.continue")}
      </PlayPrimary>
    );
  }
  const step = content.steps[index];
  const result = results[index];
  const blanks = table.rows.filter((r) => !r.given);
  const keys = accentKeys(table.language ?? content.targetLanguage, content.accents);
  const mine = cells[index] ?? {};
  const resultFor = (pronoun: string) => result?.cells.find((c) => c.pronoun === pronoun);

  const setCell = (pronoun: string, value: string) =>
    setCells((prev) => prev.map((c, i) => (i === index ? { ...c, [pronoun]: value } : c)));

  const typeAccent = (letter: string) => {
    const at = focused.current;
    const el = inputs.current[at];
    const row = blanks[at];
    if (!el || !row) return;
    const next = insertAtCaret(el.value, el.selectionStart, el.selectionEnd, letter);
    setCell(row.pronoun, next.value);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  };

  const check = async () => {
    setChecking(true);
    let marked: TableResult;
    try {
      const m: PartMarking = await mark({ activityId, stepIndex: content.steps.indexOf(step), partIndex: 0, answer: JSON.stringify({ cells: mine }) });
      marked = m.cells?.length
        ? { cells: m.cells, achieved: m.achievedPoints, total: m.totalPoints }
        : markTableLocally(table, mine);
    } catch {
      // Offline or the marker failed: the same rules, here.
      marked = markTableLocally(table, mine);
    }
    setResults((prev) => prev.map((r, i) => (i === index ? marked : r)));
    setChecking(false);
  };

  const last = index >= tables.length - 1;
  let blankIndex = -1;

  return (
    <div className="space-y-5 pb-2" data-testid="conjugation">
      <p data-scroll-line className="text-small font-semibold text-muted-foreground">
        {t("conj.eyebrow")}
        {tables.length > 1 && <span className="tabular-nums"> · {index + 1}/{tables.length}</span>}
      </p>

      <div>
        <h2 className="text-[24px] font-extrabold leading-tight text-foreground sm:text-[26px]" lang={table.language}>
          {table.verb}
          {table.meaning && <span className="ml-2 text-[17px] font-semibold text-muted-foreground">{table.meaning}</span>}
        </h2>
        {table.tense && <p className="mt-1 text-ui font-semibold capitalize text-muted-foreground">{table.tense}</p>}
        {step.intro && (
          <div className="mt-2 text-ui text-muted-foreground" lang={table.language}>
            <MarkdownText text={step.intro} />
          </div>
        )}
      </div>

      <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-[18px] border border-border text-[17px]" lang={table.language}>
        <thead className="sr-only">
          <tr>
            <th scope="col">{t("conj.pronoun")}</th>
            <th scope="col">{t("conj.form")}</th>
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => {
            const cell = resultFor(row.pronoun);
            const i = row.given ? -1 : ++blankIndex;
            const tone = !cell || cell.verdict === "skipped" ? "" : cell.verdict === "wrong" ? "wrong" : cell.verdict === "accent" ? "accent" : "right";
            return (
              <tr key={row.pronoun} className={cn(r > 0 && "[&>*]:border-t [&>*]:border-border")}>
                <th scope="row" className="w-[34%] bg-muted/60 px-3 py-3 text-left align-middle text-[15px] font-semibold leading-snug text-foreground sm:w-[38%] sm:px-4 sm:text-[17px]">
                  {/* "ellos/ellas/ustedes" may wrap after a slash on a phone. */}
                  {row.pronoun.split("/").map((p, k) => (
                    <span key={k}>
                      {k > 0 && (
                        <>
                          /<wbr />
                        </>
                      )}
                      {p}
                    </span>
                  ))}
                  {row.optional && <span className="block text-caption font-semibold text-muted-foreground sm:ml-1.5 sm:inline">({t("conj.optional")})</span>}
                </th>
                <td className="px-1.5 py-1.5 align-middle sm:px-3">
                  {row.given ? (
                    <span className="block px-2 py-1.5 font-semibold text-foreground">{row.answer}</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        ref={(el) => {
                          inputs.current[i] = el;
                        }}
                        value={mine[row.pronoun] ?? ""}
                        onChange={(e) => setCell(row.pronoun, e.target.value)}
                        onFocus={() => (focused.current = i)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const next = inputs.current[i + 1];
                            if (next) next.focus();
                            else if (!result) void check();
                          }
                        }}
                        aria-label={`${table.verb}, ${row.pronoun}`}
                        placeholder={t("conj.placeholder")}
                        autoCapitalize="off"
                        autoCorrect="off"
                        autoComplete="off"
                        spellCheck={false}
                        disabled={checking}
                        className={cn(
                          "h-11 w-full min-w-0 rounded-[12px] border-2 bg-card px-2.5 text-[17px] sm:px-3 font-semibold text-foreground outline-none transition-colors placeholder:font-normal placeholder:text-faint focus:border-foreground",
                          tone === "right" && "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40",
                          tone === "accent" && "border-amber-400 bg-amber-50 dark:bg-amber-950/40",
                          tone === "wrong" && "border-rose-400 bg-rose-50 dark:bg-rose-950/40",
                          !tone && "border-border",
                        )}
                      />
                      {tone && (
                        <span
                          className={cn(
                            "grid size-6 shrink-0 place-items-center rounded-full text-white",
                            tone === "wrong" ? "bg-rose-500" : tone === "accent" ? "bg-amber-500" : "bg-emerald-600",
                          )}
                          aria-hidden
                        >
                          {tone === "wrong" ? <X className="size-3.5" strokeWidth={3.5} /> : <Check className="size-3.5" strokeWidth={3.5} />}
                        </span>
                      )}
                    </div>
                  )}
                  {cell && (cell.verdict === "wrong" || cell.verdict === "accent") && (
                    <p className={cn("px-2 pb-1 pt-1 text-small font-semibold", cell.verdict === "wrong" ? "text-rose-600 dark:text-rose-400" : "text-amber-700 dark:text-amber-400")} role="status">
                      {cell.verdict === "wrong" ? t("conj.its").replace("{form}", cell.expected) : cell.note}
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {keys.length > 0 && !result && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label={t("conj.accents")}>
          <span className="mr-1 text-caption font-semibold text-muted-foreground">{t("conj.accents")}</span>
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              tabIndex={-1}
              // Keep the caret in the blank being typed in.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => typeAccent(k)}
              className="grid h-10 min-w-10 place-items-center rounded-[10px] border border-border bg-card px-2 text-[17px] font-semibold text-foreground hover:bg-muted"
              aria-label={`Type ${k}`}
            >
              {k}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-ui font-semibold tabular-nums text-foreground" aria-live="polite">
          {result ? (result.achieved >= result.total ? t("conj.allRight") : t("conj.score").replace("{n}", String(result.achieved)).replace("{total}", String(result.total))) : ""}
        </p>
        {result ? (
          <PlayPrimary onClick={() => (last ? onComplete() : setIndex(index + 1))}>
            {last ? t("conj.continue") : t("conj.next")}
            <ArrowRight className="ml-1.5 size-4" />
          </PlayPrimary>
        ) : (
          <PlayPrimary onClick={() => void check()} disabled={checking || blanks.every((r) => !(mine[r.pronoun] ?? "").trim())}>
            {checking ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                {t("conj.checking")}
              </>
            ) : (
              t("conj.check")
            )}
          </PlayPrimary>
        )}
      </div>
    </div>
  );
}
