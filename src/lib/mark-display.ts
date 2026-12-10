/**
 * How a mark looks, in one place: the tone, the icon, the colour and the
 * "2/3" label for any marked answer, mark-scheme point or score.
 *
 * Invariants (mark-display.test.ts):
 * - full marks are a green tick;
 * - no marks are a red cross, never a tick of any colour;
 * - some but not all marks are amber with the "partial" glyph, never a
 *   red cross next to a score that says marks were earned;
 * - not yet marked is grey with no icon;
 * - the label is always exactly `achieved/total`.
 *
 * Every tick-or-cross in the session player reads from here (MarkIcon in
 * play-ui.tsx), so a component cannot pair a red background with a tick.
 */

export type MarkTone = "correct" | "partial" | "wrong" | "unanswered";
export type MarkIconKind = "check" | "partial" | "cross" | "none";
export type MarkColour = "green" | "amber" | "red" | "grey";

export interface MarkStyle {
  icon: MarkIconKind;
  colour: MarkColour;
  /** Solid badge behind a white glyph. */
  badge: string;
  /** Ring + tint for an answer field or option once marked. */
  field: string;
  /** Text colour for a score or title in this tone. */
  text: string;
  /** Words for screen readers. */
  spoken: string;
}

export const MARK_STYLE: Record<MarkTone, MarkStyle> = {
  correct: {
    icon: "check",
    colour: "green",
    badge: "bg-emerald-600 text-white",
    field: "bg-emerald-50 ring-2 ring-emerald-500 disabled:text-emerald-900",
    text: "text-emerald-800",
    spoken: "full marks",
  },
  partial: {
    icon: "partial",
    colour: "amber",
    badge: "bg-amber-500 text-white",
    field: "bg-amber-50 ring-2 ring-amber-400 disabled:text-amber-950",
    text: "text-amber-800",
    spoken: "some marks",
  },
  wrong: {
    icon: "cross",
    colour: "red",
    badge: "bg-rose-600 text-white",
    field: "bg-rose-50 ring-2 ring-rose-400",
    text: "text-rose-800",
    spoken: "no marks",
  },
  unanswered: {
    icon: "none",
    colour: "grey",
    badge: "bg-[var(--edge)] text-muted-foreground",
    field: "",
    text: "text-muted-foreground",
    spoken: "not marked",
  },
};

/** The SVG path of each glyph on a 24×24 grid (drawn with a round stroke). */
export const MARK_ICON_PATH: Record<Exclude<MarkIconKind, "none">, string> = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  partial: "M7 12h10",
  cross: "M7 7l10 10M17 7L7 17",
};

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/**
 * The tone of `achieved` out of `total`. `null`/`undefined` achieved means
 * not marked yet. A total of 0 with nothing achieved is unanswered (nothing
 * to earn), not a wrong answer.
 */
export function markTone(achieved: number | null | undefined, total: number): MarkTone {
  if (!finite(achieved) || !finite(total) || total <= 0) return "unanswered";
  if (achieved >= total) return "correct";
  if (achieved <= 0) return "wrong";
  return "partial";
}

/** A right/wrong answer with no marks breakdown (quiz pick, gap fill). */
export function binaryTone(ok: boolean | null | undefined): MarkTone {
  return ok === true ? "correct" : ok === false ? "wrong" : "unanswered";
}

/** "1.5" not "1.5000001"; integers stay integers. */
function formatMark(n: number): string {
  if (!finite(n)) return "0";
  return String(Math.round(n * 100) / 100);
}

/** "achieved/total", the one label every score uses. */
export function markLabel(achieved: number | null | undefined, total: number): string {
  return `${formatMark(finite(achieved) ? achieved : 0)}/${formatMark(total)}`;
}

export interface MarkDisplay extends MarkStyle {
  tone: MarkTone;
  label: string;
}

export function markDisplay(achieved: number | null | undefined, total: number): MarkDisplay {
  const tone = markTone(achieved, total);
  return { tone, label: markLabel(achieved, total), ...MARK_STYLE[tone] };
}

/** Fraction of the ring to fill, clamped to [0, 1]. */
export function ringFill(achieved: number | null | undefined, total: number): number {
  if (!finite(achieved) || !finite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(1, achieved / total));
}
