"use client";

import { buttonClass } from "@/components/ui/button";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useIsMobile } from "@/lib/use-mobile";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, Plus, Sparkles, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { disconnectCalendar, fetchPlannerWeek,
  removeBlock, replanWeek, updateStudyPlan, type StudyPlan } from "@/lib/api/planner";
import { apiUrl } from "@/lib/api/config";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { toastError } from "@/lib/toast";
import { calendarDisconnectNotice, calendarReturnNotice } from "@/lib/calendar-messages";
import { cn } from "@/lib/utils";
import { PlannerChat } from "@/components/planner/planner-chat";
import { canConnectCalendar, refreshPollInterval } from "@/lib/deferred-load";
import { PlanSetupWizard } from "@/components/learn/plan-setup-wizard";
import { inputClass } from "@/components/ui/input";
import { AddStudyTime } from "@/components/planner/add-study-time";
import { PlanSwitch } from "@/components/planner/plan-switch";
import { hasPlanSwitch, studyDays } from "@/lib/week-plan";

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);
const addDays = (ymd: string, n: number) => {
  const d = new Date(ymd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
const PX = 76;

/**
 * The hour-by-hour week (Google Calendar busy times, study blocks, study window); the exam planner's "Timetable" tab.
 * With "Plan my weeks for me" off (the default) the blocks are only the ones the student added, and the switch is in
 * the Plan card; on, Scribe places them and Replan rebuilds the week.
 */
export function WeekTimetable() {
  const router = useRouter();
  const qc = useQueryClient();
  const [weekStart, setWeekStart] = useState<string | undefined>();
  const [editing, setEditing] = useState(false);
  const [replanning, setReplanning] = useState(false);
  const [adding, setAdding] = useState(false);
  const [switching, setSwitching] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["planner", weekStart],
    queryFn: () => fetchPlannerWeek(weekStart),
    // The server is building a newer plan in the background: read again a few times to show it.
    refetchInterval: (q) => refreshPollInterval(q.state.data?.refreshing, q.state.dataUpdateCount),
  });
  const params = useSearchParams();
  useEffect(() => {
    const r = params.get("calendar");
    if (!r) return;
    const notice = calendarReturnNotice(r);
    if (notice) toast[notice.tone === "success" ? "success" : "error"](notice.text);
    // Connected: straight on to "When are you free to study?", here in the planner.
    router.replace(r === "connected" ? "/planner?tab=timetable&setup=1" : "/planner?tab=timetable");
  }, [params, router]);
  const [setupOpen, setSetupOpen] = useState(params.get("setup") === "1" || params.get("calendar") === "connected");
  const today = new Date().toISOString().slice(0, 10);
  const mobile = useIsMobile();
  const [mDay, setMDay] = useState<number | null>(null);

  const plan = data?.plan;
  const winStart = plan ? toMin(plan.windowStart) : 15 * 60;
  const winEnd = plan ? Math.max(winStart + 60, toMin(plan.windowEnd)) : 19 * 60;
  const gridStart = Math.floor(winStart / 60) * 60;
  const gridEnd = Math.ceil(winEnd / 60) * 60 + 60;
  const hours = Array.from({ length: (gridEnd - gridStart) / 60 }, (_, i) => gridStart + i * 60);
  const y = (m: number) => ((m - gridStart) / 60) * PX;
  const days = data?.days ?? Array.from({ length: 7 }, (_, i) => ({ date: addDays(today, i), slots: [], busy: [] }));
  const shownIdx = mDay ?? Math.max(0, days.findIndex((d) => d.date === today));
  // Off ("Plan my weeks for me"): only what the student adds is here. An older server sends no switch and plans the week.
  const ownWeek = data?.autoPlan === false;
  const emptyOwnWeek = ownWeek && !!data && data.days.every((d) => d.slots.length === 0);
  const openDays = data ? studyDays(data.days.map((d) => d.date), today) : [];

  const setAutoPlan = async (on: boolean) => {
    setSwitching(true);
    try {
      await updateStudyPlan({ autoPlan: on });
      await qc.invalidateQueries({ queryKey: ["planner"] });
    } catch (err) {
      toastError(err, "Couldn't change that");
    } finally {
      setSwitching(false);
    }
  };
  const remove = async (id: string) => {
    if (!data) return;
    try {
      await removeBlock({ weekStart: data.weekStart, id });
      await qc.invalidateQueries({ queryKey: ["planner"] });
    } catch (err) {
      toastError(err, "Couldn't remove that");
    }
  };

  return (
    <div className="flex w-full flex-col gap-6 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-[18px]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-[12px] font-semibold text-faint">Study planner</div>
            <h1 className="text-[22px] font-bold leading-tight sm:text-[26px]">
              {!data ? <Skeleton className="h-8 w-80" /> : data.plannedMinutes > 0 ? `${fmtMin(data.plannedMinutes)} planned this week` : "Nothing planned yet this week"}
            </h1>
          </div>
          <div className="flex items-center gap-2">
          {ownWeek ? (
            !emptyOwnWeek && openDays.length > 0 && (
              <button type="button" onClick={() => setAdding(true)} className={buttonClass({ size: "sm", className: "gap-1.5" })}>
                <Plus className="size-4" /> Add study time
              </button>
            )
          ) : (
          <button
            type="button"
            disabled={replanning || !data}
            onClick={() => {
              setReplanning(true);
              replanWeek(data?.weekStart)
                .then(() => qc.invalidateQueries({ queryKey: ["planner"] }))
                .catch((err) => toastError(err, "Couldn't replan"))
                .finally(() => setReplanning(false));
            }}
            className={buttonClass({ size: "sm", className: "gap-1.5" })}
          >
            <Sparkles className={cn("size-4", replanning && "animate-pulse")} /> {replanning ? "Planning…" : "Replan"}
          </button>
          )}
          {data?.autoPlan === true && openDays.length > 0 && (
            <button type="button" aria-label="Add study time" title="Add study time" onClick={() => setAdding(true)} className="grid size-9 place-items-center rounded-xl border border-border hover:bg-muted">
              <Plus className="size-4" />
            </button>
          )}
          <div className="flex items-center gap-1 rounded-xl border border-border p-1">
            <button type="button" aria-label="Previous week" onClick={() => setWeekStart(addDays(data?.weekStart ?? today, -7))} className="grid size-8 place-items-center rounded-lg hover:bg-muted"><ChevronLeft className="size-4" /></button>
            <button type="button" onClick={() => setWeekStart(undefined)} className="h-8 rounded-lg px-3 text-[13px] font-semibold hover:bg-muted">This week</button>
            <button type="button" aria-label="Next week" onClick={() => setWeekStart(addDays(data?.weekStart ?? today, 7))} className="grid size-8 place-items-center rounded-lg hover:bg-muted"><ChevronRight className="size-4" /></button>
          </div>
          </div>
        </div>

        {emptyOwnWeek && (
          <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-border px-4 py-3.5 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-[13.5px] text-muted-foreground">Only the study times you add go here. Add one, or let Scribe plan your weeks.</p>
            <div className="flex flex-wrap gap-2">
              {openDays.length > 0 && (
                <button type="button" onClick={() => setAdding(true)} className={buttonClass({ size: "sm", className: "gap-1.5" })}>
                  <Plus className="size-4" /> Add study time
                </button>
              )}
              <button type="button" disabled={switching} onClick={() => void setAutoPlan(true)} className={buttonClass({ variant: "secondary", size: "sm", className: "gap-1.5" })}>
                {switching && <Loader2 className="size-3.5 animate-spin" />} Let Scribe plan it
              </button>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-border">
          <div className="grid border-b border-border" style={{ gridTemplateColumns: mobile ? "44px repeat(7, 1fr)" : "56px repeat(7, 1fr)" }}>
            <div />
            {days.map((d, i) => {
              const on = d.date === today;
              return (
                <div key={d.date} role={mobile ? "button" : undefined} onClick={mobile ? () => setMDay(i) : undefined} className={cn("flex flex-col items-center py-3", mobile && i === shownIdx && "bg-accent-soft/60")}>
                  <span className={cn("text-[12px] font-semibold", on ? "text-accent" : "text-faint")}>{DAY[i]}</span>
                  <span className={cn("mt-0.5 grid size-7 place-items-center rounded-full text-[15px] font-bold", on && "bg-accent text-white")}>{Number(d.date.slice(8, 10))}</span>
                </div>
              );
            })}
          </div>
          <div className="relative grid" style={{ gridTemplateColumns: mobile ? "44px 1fr" : "56px repeat(7, 1fr)", height: hours.length * PX }}>
            <div className="relative">
              {hours.map((h) => (
                <span key={h} className="absolute -translate-y-1/2 pl-2 text-[11px] text-faint sm:pl-3" style={{ top: y(h) }}>{hhmm(h)}</span>
              ))}
            </div>
            {days.map((d, i) => (mobile && i !== shownIdx) ? null : (
              <div key={d.date} className="relative border-l border-border">
                {hours.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-border/70" style={{ top: y(h) }} />
                ))}
                {plan && <div className="absolute inset-x-0 bg-accent-soft/25" style={{ top: y(winStart), height: y(winEnd) - y(winStart) }} />}
                {isLoading && i < 5 && <Skeleton className="absolute inset-x-1.5 rounded-lg" style={{ top: y(winStart) + 4, height: PX * 0.8 }} />}
                {d.busy.map((b, j) => (
                  <div key={j} className="absolute inset-x-1.5 overflow-hidden rounded-lg bg-muted px-2 py-1 text-[11.5px] text-faint" style={{ top: y(b.start) + 1, height: Math.max(22, y(b.end) - y(b.start) - 2) }}>{b.title}</div>
                ))}
                {d.slots.map((s) => (
                  <div key={s.id} className="group absolute inset-x-1.5" style={{ top: y(s.start) + 1, height: Math.max(40, y(s.end) - y(s.start) - 2) }}>
                    <button
                      type="button"
                      // A study time with no session yet opens its subject, or nothing.
                      onClick={() => {
                        if (s.kind === "review") router.push("/flashcards/review");
                        else if (s.sessionId && s.workspaceId) router.push(`/workspace/${s.workspaceId}/session/${s.sessionId}`);
                        else if (s.workspaceId) router.push(`/workspace/${s.workspaceId}`);
                      }}
                      className="size-full overflow-hidden rounded-lg border-l-[3px] border-accent bg-accent-soft px-2 py-1 text-left text-[11.5px] font-semibold leading-tight text-accent-dim hover:brightness-95"
                      title={s.why ? `${s.title} — ${s.why}` : s.title}
                    >
                      <span className="line-clamp-2 pr-4">{s.title}</span>
                      <span className="block truncate font-medium opacity-70">{hhmm(s.start)}–{hhmm(s.end)}{s.why ? ` · ${s.why}` : ""}</span>
                    </button>
                    <button type="button" aria-label={`Remove ${s.title}`} title="Remove" onClick={() => void remove(s.id)} className="absolute right-0.5 top-0.5 rounded p-0.5 text-accent-dim hover:bg-white/60 sm:hidden sm:group-hover:block sm:group-focus-within:block">
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-faint">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" /> {ownWeek ? "Your study times" : "Scribe sessions"}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-muted" /> Busy, from your calendar</span>
          <span>{data?.summary || (ownWeek ? "Scribe only adds a study time when you ask." : "Blocks are planned around your calendar and what's left in each session.")}</span>
        </div>
      </div>

      <div className="flex w-full shrink-0 flex-col gap-3.5 lg:w-[300px]">
        {/* Shown to a connected learner (to disconnect), or once connecting is switched on (GOOGLE_CALENDAR_ENABLED). */}
        {data && (data.calendar.connected || canConnectCalendar(data.calendar)) && (
        <div className="flex items-center gap-3 rounded-2xl border border-border p-4">
          <Image src="/design/gcal.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">Google Calendar</div>
            <div className="truncate text-[12px] text-faint">
              {!data ? "…" : data.calendar.connected ? (data.calendar.error ? "Connected · sync failed, reconnect" : `Connected${data.calendar.email ? ` · ${data.calendar.email}` : ""}`) : "Keep sessions out of your busy times"}
            </div>
          </div>
          {data && (data.calendar.connected ? (
            <button
              type="button"
              onClick={async () => {
                try {
                  const notice = calendarDisconnectNotice(await disconnectCalendar());
                  const url = notice.manualRevokeUrl;
                  toast[notice.tone === "success" ? "success" : "message"](notice.text, url
                    ? { duration: 20000, action: { label: "Open Google permissions", onClick: () => window.open(url, "_blank", "noopener,noreferrer") } }
                    : undefined);
                  void qc.invalidateQueries({ queryKey: ["planner"] });
                } catch (err) {
                  toastError(err, "Couldn't disconnect");
                }
              }}
              className="h-8 shrink-0 rounded-lg px-2.5 text-[12.5px] font-semibold text-faint hover:bg-muted"
            >
              Disconnect
            </button>
          ) : (
            <a href={`${apiUrl}/calendar/google/connect`} className={buttonClass({ variant: "secondary", size: "sm", className: "shrink-0" })}>Connect</a>
          ))}
        </div>
        )}

        {canConnectCalendar(data?.calendar) && (
          <p className="px-1 text-[12px] leading-relaxed text-faint">
            Connecting lets Scribe read titles and times from your primary calendar
            and send them to its AI provider to plan your study sessions. You can
            disconnect at any time. <Link href="/privacy" className="underline">Privacy policy</Link>
          </p>
        )}

        <PlannerChat weekStart={data?.weekStart} autoPlan={data?.autoPlan} />

        <div className="rounded-2xl border border-border p-[18px]">
          <div className="text-[16px] font-semibold">Plan</div>
          {hasPlanSwitch(plan) && <PlanSwitch on={plan?.autoPlan === true} disabled={switching} onChange={(on) => void setAutoPlan(on)} className="mt-3" />}
          {!plan ? (
            <div className="mt-3 flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-4" />)}</div>
          ) : (
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13.5px]">
              <dt className="text-faint">Minutes a day</dt><dd className="text-right font-semibold">{plan.dailyGoalMin} min</dd>
              <dt className="text-faint">Lessons left</dt><dd className="text-right font-semibold">{data ? `${data.lessonsLeft} of ${data.lessonsTotal}` : "—"}</dd>
              <dt className="text-faint">Study window</dt><dd className="text-right font-semibold">{plan.windowStart} – {plan.windowEnd}</dd>
            </dl>
          )}
          <button type="button" onClick={() => setEditing(true)} className="mt-3.5 h-10 w-full rounded-xl bg-muted text-[14px] font-semibold hover:brightness-95">Edit plan</button>
        </div>

        {data?.nudge && (
          <div className="life-card p-[18px]">
            <div className="text-[15px] font-bold">{DAY[(new Date(data.nudge.date + "T00:00:00Z").getUTCDay() + 6) % 7]} has no slot</div>
            <div className="mt-1 text-[13px] text-muted-foreground">
              {/* Never "review your due cards": flashcard reviews are optional. */}
              {`Nothing fits your ${plan?.windowStart}–${plan?.windowEnd} window that day — widen it or make it a rest day.`}
            </div>
            <button type="button" onClick={() => setEditing(true)} className={buttonClass({ className: "mt-3 w-full" })}>
              Edit plan
            </button>
          </div>
        )}

        {data && data.unscheduled > 0 && (
          <div className="text-[12.5px] text-faint">{data.unscheduled} more activities than fit this week — add minutes a day or widen the window. <Link href="/" className="font-semibold text-accent">Back to Learn</Link></div>
        )}
      </div>

      {setupOpen && plan && (
        <PlanSetupWizard
          plan={plan}
          onClose={() => {
            setSetupOpen(false);
            router.replace("/planner?tab=timetable");
          }}
          onSaved={() => {
            setSetupOpen(false);
            router.replace("/planner?tab=timetable");
            void qc.invalidateQueries({ queryKey: ["planner"] });
          }}
        />
      )}

      {adding && plan && (
        <AddStudyTime days={openDays} windowStart={plan.windowStart} onClose={() => setAdding(false)} />
      )}

      {editing && plan && (
        <EditPlanDialog plan={plan} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void qc.invalidateQueries({ queryKey: ["planner"] }); }} />
      )}
    </div>
  );
}

function EditPlanDialog({ plan, onClose, onSaved }: { plan: StudyPlan; onClose: () => void; onSaved: () => void }) {
  const [goal, setGoal] = useState(plan.dailyGoalMin);
  const [start, setStart] = useState(plan.windowStart);
  const [end, setEnd] = useState(plan.windowEnd);
  const [weekdays, setWeekdays] = useState<number[]>(plan.weekdays);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const field = inputClass;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onClick={onClose}>
      <form
        className="w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await updateStudyPlan({
              dailyGoalMin: goal,
              windowStart: start,
              windowEnd: end,
              weekdays,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            });
            onSaved();
          } catch (err) {
            toastError(err, "Couldn't save plan");
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="text-[18px] font-bold">Edit plan</div>
        <label className="mt-4 block text-[12.5px] font-semibold text-faint">Minutes a day · {goal} min</label>
        <input type="range" min={5} max={120} step={5} value={goal} onChange={(e) => setGoal(Number(e.target.value))} className="mt-1 w-full accent-[var(--accent)]" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[12.5px] font-semibold text-faint">Study from</label>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={cn(field, "mt-1")} />
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold text-faint">until</label>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={cn(field, "mt-1")} />
          </div>
        </div>
        <label className="mt-4 block text-[12.5px] font-semibold text-faint">Study days</label>
        <div className="mt-1.5 flex gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((d, i) => {
            const on = weekdays.includes(d);
            return (
              <button key={d} type="button" onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d])} className={cn("h-9 flex-1 rounded-lg text-[12.5px] font-semibold", on ? "bg-accent text-white" : "bg-muted text-faint")}>{DAY[i].slice(0, 1)}</button>
            );
          })}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-[14px] font-semibold hover:bg-muted">Cancel</button>
          <button type="submit" disabled={saving} className={buttonClass()}>{saving ? "Saving…" : "Save plan"}</button>
        </div>
      </form>
    </div>
  );
}
