"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Laptop, Play, RotateCcw, ShieldCheck, Smartphone, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/admin/admin-ui";
import { coursesApi, type CatalogBoard } from "@/lib/api/courses";
import { BOARD_TAB_LABEL } from "@/lib/course-first";
import {
  PREVIEW_MESSAGE,
  PREVIEW_STEPS,
  PREVIEW_STORAGE_KEY,
  makePreviewConfig,
  previewPath,
  type PreviewConfig,
  type PreviewRegion,
  type PreviewStep,
} from "@/lib/preview/config";
import { summarizePreviewLog, type PreviewLogEntry } from "@/lib/preview/log";
import { cn } from "@/lib/utils";

/** Numbers each start of the frame (a new config, so a new frame). */
let runCount = 0;

type Settings = Omit<PreviewConfig, "v" | "nonce" | "local">;
const DEFAULTS: Settings = { real: false, name: "Maya", region: "UK", board: null, knownCourse: null, step: "first", genSeconds: 12, hold: false };

const DEVICES = {
  phone: { w: 390, h: 844, label: "Phone · 390", icon: Smartphone },
  laptop: { w: 1366, h: 768, label: "Laptop · 1366", icon: Laptop },
} as const;
type Device = keyof typeof DEVICES;

const REGIONS: { id: PreviewRegion; label: string }[] = [
  { id: "UK", label: "UK" },
  { id: "US", label: "US" },
  { id: "SG", label: "Singapore" },
  { id: "other", label: "Other" },
];
const BOARDS: CatalogBoard[] = ["GCSE", "A_LEVEL", "IB", "AP"];
/** Steps that open a session the mock seeds: in real mode they are reached by walking the flow. */
const SEEDED: PreviewStep[] = ["wait", "question", "end"];

const segment = (on: boolean) =>
  cn("inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-3 text-[13px] font-bold transition-colors", on ? "bg-white text-foreground shadow-[0_1px_2px_rgba(22,22,26,0.12)]" : "text-muted-foreground hover:text-foreground");

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-faint">{label}</p>
      {children}
    </div>
  );
}

/**
 * The first-run experience as a brand-new student sees it, in a frame: the
 * real app (the real FirstRun, wait screen, question and end screen) in
 * preview mode (lib/preview). Mock data by default: nothing is written,
 * nothing is generated, no event is sent. "Use real generation" runs on the
 * admin's own account instead.
 */
export default function AdminOnboardingPreviewPage() {
  const [device, setDevice] = useState<Device>("laptop");
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const { region, board, knownCourse, genSeconds, hold, real, step } = settings;
  const [nameDraft, setNameDraft] = useState(DEFAULTS.name);
  const [log, setLog] = useState<PreviewLogEntry[]>([]);
  const [framePath, setFramePath] = useState("/");
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);

  const courses = useQuery({ queryKey: ["admin-preview-courses"], queryFn: coursesApi.list, staleTime: 3_600_000 });

  const makeConfig = (next: Settings) => makePreviewConfig(next, `${Date.now().toString(36)}-${++runCount}`, Date.now());
  const [config, setConfig] = useState<PreviewConfig>(() => makeConfig(DEFAULTS));
  const apply = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setConfig(makeConfig(next));
    setLog([]);
    setFramePath(previewPath(next.step));
  };
  // The frame's head script reads this config. Written before the browser gets to load the frame (a layout effect runs
  // in the same task as the commit that puts the new frame in), and taken away again when the page goes.
  useLayoutEffect(() => {
    try {
      window.sessionStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(config));
    } catch {
      /* storage blocked: the frame fails closed */
    }
    return () => {
      try {
        window.sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
      } catch {
        /* storage blocked */
      }
    };
  }, [config]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { type?: string; event?: string; entry?: PreviewLogEntry; path?: string } | null;
      if (data?.type !== PREVIEW_MESSAGE) return;
      if (data.event === "request" && data.entry) setLog((l) => [...l.slice(-199), data.entry!]);
      if ((data.event === "navigate" || data.event === "ready") && data.path) setFramePath(data.path);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = (next: PreviewStep) => apply({ step: next });
  const release = () => frameRef.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, cmd: "release" }, window.location.origin);

  const dev = DEVICES[device];
  const scale = boxWidth ? Math.min(1, (boxWidth - 2) / dev.w) : 1;
  const summary = summarizePreviewLog(log);

  return (
    <div>
      <PageHeader
        title="Onboarding preview"
        description="The real first-run screens, as a brand-new student. Mock data unless you switch on real generation."
        action={
          <button type="button" onClick={() => apply({})} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong bg-card px-4 text-[14px] font-bold hover:border-foreground">
            <RotateCcw className="size-4" />
            Reset
          </button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-5" aria-label="Preview controls">
          <Field label="Jump to">
            <div className="flex flex-col gap-1">
              {PREVIEW_STEPS.map((s) => {
                const off = real && SEEDED.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={off}
                    onClick={() => go(s.id)}
                    title={off ? "With real generation, walk there from the first screen" : s.hint}
                    data-preview-step={s.id}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-semibold transition-colors disabled:opacity-40",
                      step === s.id ? "bg-accent-tint text-accent" : "text-foreground hover:bg-muted",
                    )}
                  >
                    {s.label}
                    {step === s.id && <Play className="size-3.5" />}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Region">
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
              {REGIONS.map((r) => (
                <button key={r.id} type="button" aria-pressed={region === r.id} onClick={() => apply({ region: r.id })} className={cn(segment(region === r.id), "px-1")}>
                  {r.label === "Singapore" ? "SG" : r.label}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Board">
            <div className="grid grid-cols-5 gap-1 rounded-xl bg-muted p-1">
              <button type="button" aria-pressed={board === null} onClick={() => apply({ board: null })} className={cn(segment(board === null), "px-1")}>
                Auto
              </button>
              {BOARDS.map((b) => (
                <button key={b} type="button" aria-pressed={board === b} onClick={() => apply({ board: b })} className={cn(segment(board === b), "px-1 text-[12px]")}>
                  {BOARD_TAB_LABEL[b]}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Device">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              {(Object.keys(DEVICES) as Device[]).map((d) => {
                const Icon = DEVICES[d].icon;
                return (
                  <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={segment(device === d)}>
                    <Icon className="size-4" />
                    {DEVICES[d].label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Student's name">
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => nameDraft !== settings.name && apply({ name: nameDraft })}
              onKeyDown={(e) => e.key === "Enter" && apply({ name: nameDraft })}
              maxLength={40}
              className="h-10 w-full rounded-xl border border-border-strong bg-card px-3 text-[14px] focus:border-foreground focus:outline-none"
            />
          </Field>

          <Field label="Known course">
            <select
              value={knownCourse ?? ""}
              onChange={(e) => apply({ knownCourse: e.target.value || null })}
              className="h-10 w-full rounded-xl border border-border-strong bg-card px-2.5 text-[14px] focus:border-foreground focus:outline-none"
            >
              <option value="">None (the student picks)</option>
              {(courses.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[12px] text-muted-foreground">As if they signed up from that course&apos;s note page: its Quick 5 starts without asking.</p>
          </Field>

          {!real && (
            <Field label="Mock timing">
              <div className="flex items-center gap-2">
                <select
                  value={genSeconds}
                  onChange={(e) => apply({ genSeconds: Number(e.target.value) })}
                  className="h-10 flex-1 rounded-xl border border-border-strong bg-card px-2.5 text-[14px]"
                  aria-label="How long the questions take to write"
                >
                  <option value={5}>Questions in 5 s</option>
                  <option value={12}>Questions in 12 s</option>
                  <option value={45}>Questions in 45 s (realistic)</option>
                </select>
              </div>
              <label className="mt-2 flex items-center gap-2 text-[13px] font-semibold">
                <input type="checkbox" checked={hold} onChange={(e) => apply({ hold: e.target.checked })} className="size-4 accent-[var(--accent)]" />
                Stay on each wait until Continue
              </label>
              {hold && (
                <button type="button" onClick={release} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-xl bg-foreground px-3 text-[13px] font-bold text-white">
                  <Play className="size-3.5" />
                  Continue
                </button>
              )}
            </Field>
          )}

          <div className={cn("rounded-2xl border p-3.5", real ? "border-amber-300 bg-amber-50" : "border-border")}>
            <label className="flex items-start gap-2.5 text-[13px] font-bold">
              <input
                type="checkbox"
                checked={real}
                onChange={(e) => {
                  if (e.target.checked && !window.confirm("Real generation calls the AI (costs tokens) and creates subjects and sessions on YOUR admin account. Admin accounts are left out of every metric, and no funnel event is sent. Continue?")) return;
                  apply({ real: e.target.checked, ...(e.target.checked && SEEDED.includes(step) ? { step: "first" as const } : {}) });
                }}
                className="mt-0.5 size-4 accent-[var(--accent)]"
              />
              <span>
                Use real generation
                <span className="mt-0.5 block text-[12px] font-medium text-muted-foreground">Costs tokens, creates data on my account</span>
              </span>
            </label>
          </div>

          <section className="rounded-2xl border border-border p-3.5" aria-label="What the frame sent">
            <p className="flex items-center gap-1.5 text-[13px] font-extrabold">
              {real ? <TriangleAlert className="size-4 text-amber-600" /> : <ShieldCheck className="size-4 text-emerald-600" />}
              {real ? `${summary.real} requests on your account` : summary.real === 0 ? "Nothing reached your data" : `${summary.real} real requests`}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
              <dt>Answered by mocks</dt>
              <dd className="text-right font-bold tabular-nums text-foreground">{summary.mock}</dd>
              <dt>Events dropped</dt>
              <dd className="text-right font-bold tabular-nums text-foreground">{summary.dropped}</dd>
              <dt>Catalogue reads</dt>
              <dd className="text-right font-bold tabular-nums text-foreground">{summary.catalogue}</dd>
              <dt>Uploads/analytics blocked</dt>
              <dd className="text-right font-bold tabular-nums text-foreground">{summary.blocked}</dd>
            </dl>
            <details className="mt-2">
              <summary className="cursor-pointer text-[12px] font-bold text-muted-foreground">Last requests</summary>
              <ol className="mt-1.5 max-h-48 overflow-y-auto font-mono text-[11px] leading-5 text-muted-foreground">
                {log
                  .slice(-40)
                  .reverse()
                  .map((e, i) => (
                    <li key={i} className="truncate">
                      <span className={cn("mr-1.5 font-bold", e.route === "real" ? "text-amber-700" : e.route === "dropped" ? "text-rose" : "text-foreground")}>{e.route}</span>
                      {e.path}
                    </li>
                  ))}
              </ol>
            </details>
          </section>
        </aside>

        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-3 text-[12px] text-muted-foreground">
            <span className="truncate font-mono">{framePath}</span>
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 font-bold", real ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-700")}>{real ? "Real generation · your account" : "Mock data · nothing saved"}</span>
          </div>
          <div ref={boxRef} className="w-full">
            <div className="mx-auto" style={{ width: dev.w * scale, height: dev.h * scale }}>
              <div
                className={cn("origin-top-left overflow-hidden bg-white", device === "phone" ? "rounded-[36px] border-[10px] border-[#16161a]" : "rounded-xl border border-border-strong")}
                style={{ width: dev.w + (device === "phone" ? 20 : 2), height: dev.h + (device === "phone" ? 20 : 2), transform: `scale(${scale})` }}
              >
                <iframe
                  key={config.nonce}
                  ref={frameRef}
                  title="Onboarding preview"
                  src={previewPath(config.step)}
                  width={dev.w}
                  height={dev.h}
                  className="block border-0"
                  data-onboarding-frame
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
