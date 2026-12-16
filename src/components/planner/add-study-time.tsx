"use client";

import "@/lib/i18n/today";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { addBlock } from "@/lib/api/planner";
import { fetchWorkspaceTree } from "@/lib/api/workspace";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { dayLabel, fill } from "@/lib/exam-planner-view";
import { defaultStart, newStudyBlock, STUDY_LENGTHS } from "@/lib/week-plan";
import { toastError } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Folder, Workspace } from "@/types";

type Subject = { id: string; title: string };

// The same list (and cache key) as the exam setup's subject picker.
function flatten(folders: Folder[], root: Workspace[]): Workspace[] {
  return [...root, ...folders.flatMap((f) => flatten(f.folders ?? [], f.workspaces))];
}

/**
 * "Add a study time": a day, a start and how long, and a subject if they want one. The student's own block
 * (`planner.addBlock`), so it shows on their week whether or not Scribe plans it for them.
 */
export function AddStudyTime({
  days,
  windowStart,
  subjects,
  onClose,
}: {
  /** The days it can go on (YYYY-MM-DD), the first picked. */
  days: string[];
  /** The study window's start, the time it suggests. */
  windowStart?: string;
  /** Home has them already; the planner loads them. */
  subjects?: Subject[];
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const [date, setDate] = useState(days[0] ?? "");
  const [start, setStart] = useState(defaultStart(windowStart));
  const [minutes, setMinutes] = useState<number>(30);
  const [workspaceId, setWorkspaceId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const loaded = useQuery({
    queryKey: ["workspace-tree-flat"],
    queryFn: async () => {
      const tr = await fetchWorkspaceTree();
      return flatten(tr.folders, tr.rootWorkspaces);
    },
    enabled: !subjects,
  });
  const choices: Subject[] = subjects ?? (loaded.data ?? []).map((w) => ({ id: w.id, title: w.title }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = async () => {
    const block = newStudyBlock({ date, start, minutes });
    if (!block) {
      setError(t("week.addTooLate"));
      return;
    }
    setSaving(true);
    try {
      await addBlock({ ...block, workspaceId: workspaceId || undefined });
      await qc.invalidateQueries({ queryKey: ["planner"] });
      onClose();
    } catch (e) {
      toastError(e, t("week.addFailed"));
      setSaving(false);
    }
  };

  // Portalled: home opens this from inside a card whose stacking context would let later cards paint over it.
  if (typeof document === "undefined") return null;
  const label = "block text-small font-bold text-muted-foreground";

  return createPortal(
    <div className="fixed inset-0 z-[100] grid grid-cols-[minmax(0,400px)] place-content-center bg-black/30 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-study-title"
        className="w-full min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2 id="add-study-title" className="text-[20px] font-bold">{t("week.add")}</h2>
        <label className={cn(label, "mt-4")} htmlFor="add-study-day">{t("week.addDay")}</label>
        <select id="add-study-day" value={date} onChange={(e) => setDate(e.target.value)} className={cn(inputClass, "mt-1")}>
          {days.map((d) => (
            <option key={d} value={d}>{dayLabel(d, locale, { weekday: "long", day: "numeric", month: "short" })}</option>
          ))}
        </select>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className={label} htmlFor="add-study-from">{t("week.addFrom")}</label>
            <input
              id="add-study-from"
              type="time"
              required
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setError(null);
              }}
              className={cn(inputClass, "mt-1")}
            />
          </div>
          <div className="min-w-0">
            <label className={label} htmlFor="add-study-length">{t("week.addLength")}</label>
            <select
              id="add-study-length"
              value={minutes}
              onChange={(e) => {
                setMinutes(Number(e.target.value));
                setError(null);
              }}
              className={cn(inputClass, "mt-1")}
            >
              {STUDY_LENGTHS.map((m) => (
                <option key={m} value={m}>{fill(t("home.min"), { m })}</option>
              ))}
            </select>
          </div>
        </div>
        {choices.length > 0 && (
          <>
            <label className={cn(label, "mt-3")} htmlFor="add-study-subject">{t("week.addSubject")}</label>
            <select id="add-study-subject" value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} className={cn(inputClass, "mt-1")}>
              <option value="">{t("week.addNoSubject")}</option>
              {choices.map((s) => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </select>
          </>
        )}
        {error && <p role="alert" className="mt-3 text-small font-semibold text-rose-600">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={buttonClass({ variant: "ghost", size: "sm" })}>{t("week.addCancel")}</button>
          <button type="submit" disabled={saving || !date} className={buttonClass({ size: "sm", className: "gap-1.5" })}>
            {saving && <Loader2 className="size-3.5 animate-spin" />} {t("week.addSave")}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
