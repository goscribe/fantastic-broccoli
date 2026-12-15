"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCheck, Flame, Sparkles, TrendingUp } from "lucide-react";
import { Mascot, type MascotPose } from "@/components/rewards/mascot";
import { useRewards } from "@/lib/rewards";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/feel";
import "@/lib/i18n/finish";
import "@/lib/i18n/rewards";
import "@/lib/i18n/session";
import { cn } from "@/lib/utils";
import {
  FEEL_START,
  cleanActivity,
  itemFraction,
  leadingEdge,
  momentFor,
  moodFor,
  nextFeel,
  runMarker,
  shownPoints,
  type FeelState,
  type Moment,
  type Mood,
  type Outcome,
} from "@/lib/session-feel";
import type { SessionActivity } from "@/types";
import "./session-feel.css";

/**
 * The feel of answering in a session: a row under the top bar with the
 * progress bar, the cat on its leading edge (it reacts to each answer and
 * says "3 in a row" or "Back on track"), and the points counter that "+10"
 * flies to when an activity's points are earned.
 *
 * The session page owns one controller (useSessionFeelController) and passes
 * it down; the activities report what happened through useSessionFeel(). An
 * activity played outside a session (no provider) simply gets null.
 *
 * Nothing here delays an answer or a button: it only draws what already
 * happened, and it changes no points (lib/session-feel.ts).
 */

/** How long a passing moment ("Back on track", "All 5 right") stays up. */
const MOMENT_MS = 2600;
/** How long the cat keeps its look after an answer before it settles. */
const MOOD_MS = 1500;
/** "+10" from the answer to the counter. */
const FLIGHT_MS = 560;

const reducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface FeelAnswer {
  activityId: string;
  /** Which item of the activity: counted once, however often it is reported. */
  item: string | number;
  outcome: Outcome;
  /** Where the student answered: "+10" lifts from here if this answer finishes the activity. */
  from?: Element | null;
  /** The activity's marks once this answer is in, where a clean run of it is worth a word. */
  activity?: { right: number; marked: number; total: number };
}

export interface FeelApi {
  /** An answer has just been marked. */
  answer: (input: FeelAnswer) => void;
  /** How far into an activity the student is. */
  progress: (activityId: string, done: number, total: number) => void;
  /** Points have just been earned: they fly to the counter, which then ticks up. `held`: session points that wait for the end. */
  earn: (points: number, held?: number) => void;
  /** The earn did not go through. */
  refund: (points: number) => void;
  /** The student moved on: anything still in the air lands now. */
  settle: () => void;
}

interface FeelView {
  run: number;
  /** What the cat says right now. */
  chip: { moment: Moment; id: number; leaving: boolean } | null;
  cat: { mood: Mood | "idle"; big: boolean; id: number };
  fractions: Record<string, number>;
  landed: number;
  flying: number;
  held: number;
  /** Bumped each time points land. */
  landings: number;
  counter: (el: HTMLElement | null) => void;
}

const FeelApiContext = createContext<FeelApi | null>(null);
const FeelViewContext = createContext<FeelView | null>(null);

/** The session's feel, for an activity to report to. Null outside a session player. */
export function useSessionFeel(): FeelApi | null {
  return useContext(FeelApiContext);
}

/** Reports how far into an activity the student is (marked items out of all of them). */
export function useFeelProgress(activityId: string, done: number, total: number) {
  const feel = useSessionFeel();
  useEffect(() => {
    feel?.progress(activityId, done, total);
  }, [feel, activityId, done, total]);
}

export interface SessionFeelController {
  api: FeelApi;
  view: FeelView;
}

/**
 * The state behind the row. `quietClean`: the open activity is the session's
 * last, so a clean run of it is left to the end screen's own celebration.
 */
export function useSessionFeelController({ quietClean = false }: { quietClean?: boolean } = {}): SessionFeelController {
  const state = useRef<FeelState>(FEEL_START);
  const seen = useRef(new Set<string>());
  const quiet = useRef(quietClean);
  useEffect(() => {
    quiet.current = quietClean;
  }, [quietClean]);
  const origin = useRef<{ x: number; y: number; at: number } | null>(null);
  const counterEl = useRef<HTMLElement | null>(null);
  const flights = useRef(new Set<Animation>());
  const timers = useRef<{ chip?: ReturnType<typeof setTimeout>; leave?: ReturnType<typeof setTimeout>; mood?: ReturnType<typeof setTimeout> }>({});
  const seq = useRef(0);

  const [run, setRun] = useState(0);
  const [chip, setChip] = useState<FeelView["chip"]>(null);
  const [cat, setCat] = useState<FeelView["cat"]>({ mood: "idle", big: false, id: 0 });
  const [fractions, setFractions] = useState<Record<string, number>>({});
  const [points, setPoints] = useState({ landed: 0, flying: 0, held: 0, landings: 0 });

  // Where the student last tapped: the fallback place for "+10" to lift from.
  useEffect(() => {
    const note = (e: PointerEvent) => {
      origin.current = { x: e.clientX, y: e.clientY, at: Date.now() };
    };
    document.addEventListener("pointerdown", note, { capture: true, passive: true });
    return () => document.removeEventListener("pointerdown", note, { capture: true });
  }, []);

  useEffect(() => {
    const held = timers.current;
    const air = flights.current;
    return () => {
      clearTimeout(held.chip);
      clearTimeout(held.leave);
      clearTimeout(held.mood);
      air.forEach((f) => f.cancel());
    };
  }, []);

  const answer = useCallback((input: FeelAnswer) => {
    if (input.from) {
      const r = input.from.getBoundingClientRect();
      if (r.width > 0) origin.current = { x: r.left + Math.min(r.width / 2, 120), y: r.top + r.height / 2, at: Date.now() };
    }
    const key = `${input.activityId}:${input.item}`;
    if (seen.current.has(key)) return;
    seen.current.add(key);
    const before = state.current;
    const clean = !quiet.current && input.activity && cleanActivity(input.activity) ? { total: input.activity.total } : null;
    const moment = momentFor(before, input.outcome, clean);
    const after = nextFeel(before, input.outcome);
    state.current = after;
    const id = ++seq.current;
    setRun(after.run);
    setCat({ mood: moodFor(input.outcome), big: moment?.kind === "milestone" || moment?.kind === "clean", id });
    clearTimeout(timers.current.mood);
    timers.current.mood = setTimeout(() => setCat((c) => (c.id === id ? { mood: "idle", big: false, id } : c)), MOOD_MS);
    clearTimeout(timers.current.chip);
    clearTimeout(timers.current.leave);
    const marker = runMarker(after.run);
    const rest: Moment | null = marker === null ? null : { kind: "run", n: marker };
    setChip(moment ? { moment, id, leaving: false } : null);
    // "Back on track" and "All 5 right" pass; a run stays up while it lasts.
    if (moment && (moment.kind === "back" || moment.kind === "clean")) {
      timers.current.chip = setTimeout(() => {
        setChip((c) => (c?.id === id ? { ...c, leaving: true } : c));
        timers.current.leave = setTimeout(() => setChip((c) => (c?.id === id ? (rest ? { moment: rest, id: id + 0.5, leaving: false } : null) : c)), 200);
      }, MOMENT_MS);
    }
  }, []);

  const progress = useCallback((activityId: string, done: number, total: number) => {
    const f = itemFraction(done, total);
    setFractions((prev) => (prev[activityId] === f ? prev : { ...prev, [activityId]: f }));
  }, []);

  const land = useCallback((n: number) => {
    setPoints((p) => ({ ...p, landed: p.landed + n, flying: Math.max(0, p.flying - n), landings: p.landings + 1 }));
  }, []);

  const earn = useCallback(
    (n: number, held = 0) => {
      setPoints((p) => (p.held === held ? p : { ...p, held }));
      if (!(n > 0)) return;
      const to = counterEl.current;
      const from = origin.current && Date.now() - origin.current.at < 8000 ? origin.current : null;
      const flight = to && from && !reducedMotion() ? flyPoints(from, to, `+${n}`, () => land(n)) : null;
      if (!flight) {
        // Nothing flies (reduced motion, no counter on screen): the points still add up.
        setPoints((p) => ({ ...p, landed: p.landed + n, landings: p.landings + 1 }));
        return;
      }
      setPoints((p) => ({ ...p, flying: p.flying + n }));
      flights.current.add(flight);
      const done = () => flights.current.delete(flight);
      flight.finished.then(done, done);
    },
    [land],
  );

  const refund = useCallback((n: number) => {
    if (n > 0) setPoints((p) => ({ ...p, landed: Math.max(0, p.landed - n) }));
  }, []);

  const settle = useCallback(() => {
    flights.current.forEach((f) => f.finish());
  }, []);

  const counter = useCallback((el: HTMLElement | null) => {
    counterEl.current = el;
  }, []);

  const api = useMemo<FeelApi>(() => ({ answer, progress, earn, refund, settle }), [answer, progress, earn, refund, settle]);
  const view = useMemo<FeelView>(() => ({ run, chip, cat, fractions, ...points, counter }), [run, chip, cat, fractions, points, counter]);
  return useMemo(() => ({ api, view }), [api, view]);
}

export function SessionFeel({ value, children }: { value: SessionFeelController; children: ReactNode }) {
  return (
    <FeelApiContext.Provider value={value.api}>
      <FeelViewContext.Provider value={value.view}>{children}</FeelViewContext.Provider>
    </FeelApiContext.Provider>
  );
}

/** "+10" lifts from where the student answered and lands on the counter. Null when it cannot be shown. */
function flyPoints(from: { x: number; y: number }, to: Element, label: string, landed: () => void): Animation | null {
  const b = to.getBoundingClientRect();
  const ghost = document.createElement("span");
  // No counter to land on (the points have not loaded): nothing flies.
  if (typeof ghost.animate !== "function" || b.width === 0 || getComputedStyle(to).visibility === "hidden") return null;
  ghost.className = "feel-fly";
  ghost.textContent = label;
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.left = `${from.x}px`;
  ghost.style.top = `${from.y}px`;
  document.body.appendChild(ghost);
  const dx = b.left + b.width / 2 - from.x;
  const dy = b.top + b.height / 2 - from.y;
  const at = (x: number, y: number, scale: number) => `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${scale})`;
  const flight = ghost.animate(
    [
      { transform: at(0, 0, 0.6), opacity: 0 },
      { transform: at(0, -18, 1.12), opacity: 1, offset: 0.24 },
      { transform: at(dx * 0.62, dy * 0.62 - 20, 1), opacity: 1, offset: 0.68 },
      { transform: at(dx, dy, 0.55), opacity: 0.25 },
    ],
    { duration: FLIGHT_MS, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "both" },
  );
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    ghost.remove();
    landed();
  };
  flight.onfinish = flight.oncancel = end;
  return flight;
}

/** The number as it ticks up to `value` (a quick count, or at once under reduced motion). */
function useTick(value: number): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value) return;
    if (value < start || reducedMotion()) {
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 420);
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      setShown(value);
    };
  }, [value]);
  return shown;
}

const POSE: Record<Mood | "idle", MascotPose> = { idle: "pencil", pleased: "cheer", encouraging: "wave" };
const SPARKS = [-70, -35, 0, 35, 70];

function chipText(t: (key: string) => string, moment: Moment): string {
  if (moment.kind === "back") return t("feel.backOnTrack");
  if (moment.kind === "clean") return t("feel.allRight").replace("{n}", String(moment.n));
  return t("finish.inARow").replace("{n}", String(moment.n));
}

/**
 * The momentum row: the session's segmented bar (one segment per activity,
 * tappable as before), the open segment filling as its questions are
 * answered, the cat on the leading edge, and the points counter.
 */
export function SessionMomentum({
  activities,
  activeIndex,
  onSelect,
  className,
}: {
  activities: SessionActivity[];
  activeIndex: number;
  onSelect?: (index: number) => void;
  className?: string;
}) {
  const { t } = useI18n();
  const view = useContext(FeelViewContext);
  const { data: rewards } = useRewards();
  const server = rewards?.balance;
  // The balance when the row first knew it: what flies in is added to this.
  const [anchor, setAnchor] = useState<number | null>(null);
  if (anchor === null && server !== undefined) setAnchor(server);
  const points = shownPoints({ server, anchor: anchor ?? 0, landed: view?.landed ?? 0, flying: view?.flying ?? 0, held: view?.held ?? 0 });
  const shown = useTick(points);

  const count = activities.length;
  const active = activities[activeIndex];
  const fraction = active ? (view?.fractions[active.id] ?? 0) : 0;
  const edge = leadingEdge({ count, activeIndex, fraction, activeDone: active?.status === "completed" });
  const dense = count > 16;
  const gap = dense ? 3 : 4;
  const index = Math.min(Math.max(0, activeIndex), Math.max(0, count - 1));
  const x = count > 0 ? edge / count : 0;
  // The gaps between segments, so the cat stands exactly on the open segment's leading edge.
  const px = count > 0 ? gap * (index - (edge * (count - 1)) / count) : 0;
  const cat = view?.cat ?? { mood: "idle" as const, big: false, id: 0 };
  const chip = view?.chip ?? null;
  const move = cat.mood === "idle" ? undefined : cat.mood === "encouraging" ? "nod" : cat.big ? "leap" : "hop";

  return (
    <div className={cn("feel-row flex items-end gap-3 pb-1.5 pt-1", className)} data-feel-row>
      <div className="feel-track relative min-w-0 flex-1 pt-[26px]">
        <ol aria-label={t("session.progressLabel")} className={cn("flex items-center", dense ? "gap-[3px]" : "gap-1")}>
          {activities.map((activity, i) => {
            const current = i === activeIndex;
            const done = activity.status === "completed";
            const skipped = activity.status === "skipped";
            return (
              <li key={activity.id} className="flex min-w-0 flex-1">
                <button
                  type="button"
                  disabled={!onSelect}
                  onClick={() => onSelect?.(i)}
                  aria-current={current ? "step" : undefined}
                  aria-label={`${t("session.activityWord")} ${i + 1}: ${activity.title}`}
                  title={activity.title}
                  className="group flex w-full min-w-0 py-1.5 disabled:cursor-default"
                >
                  <span
                    className={cn(
                      "relative block h-2.5 w-full overflow-hidden rounded-full",
                      current && !done ? "bg-[color-mix(in_srgb,var(--accent)_22%,var(--border))]" : "bg-border",
                      !done && !current && !skipped && "group-hover:bg-border-strong",
                    )}
                  >
                    {done ? (
                      <span className="absolute inset-0 rounded-full bg-accent" />
                    ) : current ? (
                      <span className="feel-fill" data-feel-fill style={{ ["--feel-f" as string]: fraction }} />
                    ) : skipped ? (
                      <span className="absolute inset-0 bg-accent/30" />
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="feel-rail" aria-hidden style={{ ["--feel-x" as string]: x, ["--feel-px" as string]: `${px.toFixed(2)}px` }}>
          <span className="feel-seat">
            <span key={`cat-${cat.id}`} className="feel-cat" data-move={move} data-feel-cat={cat.mood}>
              {cat.big && SPARKS.map((a, i) => <span key={a} className="feel-spark" style={{ ["--a" as string]: `${a}deg`, ["--d" as string]: `${20 + (i % 2) * 6}px`, background: i % 2 ? "var(--flame)" : "var(--accent)" }} />)}
              {(Object.keys(POSE) as (keyof typeof POSE)[]).map((mood) => (
                <span key={mood} className="feel-pose" data-on={cat.mood === mood}>
                  <Mascot pose={POSE[mood]} className="h-full" />
                </span>
              ))}
            </span>
            {chip && (
              <span key={`chip-${chip.id}`} className="feel-chip" data-kind={chip.moment.kind} data-side={x > 0.5 ? "left" : "right"} data-leaving={chip.leaving}>
                {chip.moment.kind === "back" ? <TrendingUp strokeWidth={3} /> : chip.moment.kind === "clean" ? <CheckCheck strokeWidth={3} /> : <Flame fill="currentColor" strokeWidth={1.5} />}
                <span>{chipText(t, chip.moment)}</span>
              </span>
            )}
          </span>
        </div>
        {/* What the cat says, for screen readers (the row's moving parts are hidden from them). */}
        <span className="sr-only" role="status">
          {chip && !chip.leaving ? chipText(t, chip.moment) : ""}
        </span>
      </div>
      <span
        ref={view?.counter}
        data-feel-points={points}
        title={t("rewards.balance")}
        className={cn("mb-[3px] inline-flex h-[22px] min-w-[2.75rem] shrink-0 items-center justify-end gap-1 text-small font-extrabold tabular-nums text-foreground", server === undefined && "invisible")}
      >
        <Sparkles key={view?.landings ?? 0} aria-hidden className={cn("size-3.5 text-accent", (view?.landings ?? 0) > 0 && "feel-count-pop")} fill="currentColor" strokeWidth={1.5} />
        <span aria-hidden>{shown.toLocaleString()}</span>
        <span className="sr-only">{t("feel.points").replace("{n}", points.toLocaleString())}</span>
      </span>
    </div>
  );
}
