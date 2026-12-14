"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, SkipForward, StepBack, StepForward } from "lucide-react";
import { MEMORY_SIZE, assemble, boot, decode, instructionStep, microStep, pad, type Machine } from "@/lib/coding/lmc";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/lmc";
import { cn } from "@/lib/utils";

/** Undo history kept for Back. */
const HISTORY = 400;
/** Run stops after this many instructions (grading uses the spec's limit, 5000 by default). */
const MAX_RUN = 5000;

/**
 * The Little Man Computer, drawn: the CPU (control unit, ALU, the PC, MAR,
 * MDR, IR and accumulator registers, the NEG flag), the input and output,
 * the address / data / control buses lighting up as each micro-step uses
 * them, and the 100 mailboxes with their instruction names. Back, Step (one
 * micro-step), Step instr. (one instruction), Run / Pause at the chosen
 * speed, Reset. A library component: exercises only give it a program and
 * inputs (the AI writes a JSON spec, never code that runs here).
 */
export function LmcSimulator({ source, inputs, onInputsChange }: { source: string; inputs: number[]; onInputsChange?: (inputs: number[]) => void }) {
  const { t } = useI18n();
  const program = useMemo(() => assemble(source), [source]);
  const fresh = useMemo(() => boot(program.memory, inputs), [program, inputs]);
  // The machine and its undo history move together, so one update changes both.
  const [sim, setSim] = useState<{ base: Machine; machine: Machine; history: Machine[] }>({ base: fresh, machine: fresh, history: [] });
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(5);
  const timer = useRef<number | null>(null);

  // A new program or new inputs: back to the start (adjusted while rendering, not in an effect).
  if (sim.base !== fresh) {
    setSim({ base: fresh, machine: fresh, history: [] });
    setRunning(false);
  }
  const { machine, history } = sim;
  // Run stops by itself at HLT or an error.
  const active = running && !machine.halted;

  const advance = (fn: (m: Machine) => Machine) =>
    setSim((s) => {
      if (s.machine.halted) return s;
      // The same instruction limit as grading, so a loop that never ends stops here too.
      const next = s.machine.instructions >= MAX_RUN ? { ...s.machine, halted: true, error: `Still running after ${MAX_RUN} instructions (a loop that never ends?)` } : fn(s.machine);
      return { ...s, machine: next, history: [...s.history.slice(-HISTORY), s.machine] };
    });

  useEffect(() => {
    if (!active) return;
    // Speed 1 (slow, every micro-step visible) to 10 (fast).
    const ms = Math.round(900 / speed ** 1.4);
    timer.current = window.setInterval(() => advance(microStep), ms);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [active, speed]);

  const back = () => {
    setRunning(false);
    setSim((s) => (s.history.length ? { ...s, machine: s.history[s.history.length - 1], history: s.history.slice(0, -1) } : s));
  };

  const m = machine;
  const lit = new Set(m.last?.buses ?? []);
  const reg = m.last?.register;
  const ir = decode(m.ir);
  const signedAcc = m.neg ? m.acc - 1000 : m.acc;
  const phaseLabel = t(`lmc.phase.${m.phase}`);
  const blocked = program.errors.length > 0;

  return (
    <section className="min-w-0 space-y-3 rounded-[20px] border border-border bg-card p-3 sm:p-4" data-lmc aria-label={t("lmc.title")}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        {/* CPU */}
        <div className="min-w-0 space-y-2.5">
          <div className="rounded-[14px] border-2 border-foreground/80 p-2.5" data-cpu>
            <p className="mb-2 text-caption font-extrabold uppercase tracking-wide text-muted-foreground">{t("lmc.cpu")}</p>
            <div className="grid grid-cols-2 gap-2">
              <div className={cn("rounded-[10px] bg-muted/70 p-2", lit.has("control") && "ring-2 ring-amber-400")} data-unit="control">
                <p className="text-caption font-bold text-muted-foreground">{t("lmc.controlUnit")}</p>
                <Register name="PC" value={pad(m.pc).slice(1)} on={reg === "pc"} />
                <Register name="IR" value={pad(m.ir)} sub={ir.op === "???" ? "" : ir.op} on={reg === "ir"} />
              </div>
              <div className={cn("rounded-[10px] bg-muted/70 p-2", reg === "alu" && "ring-2 ring-violet-400")} data-unit="alu">
                <p className="text-caption font-bold text-muted-foreground">{t("lmc.alu")}</p>
                <Register name="ACC" value={String(signedAcc)} on={reg === "acc" || reg === "alu"} />
                <div className="mt-1 flex items-center justify-between text-small">
                  <span className="font-mono font-bold">NEG</span>
                  <span className={cn("rounded-full px-2 py-0.5 font-mono text-caption font-bold", m.neg ? "bg-rose-100 text-rose-800" : "bg-card text-muted-foreground")} data-neg={m.neg ? "1" : "0"}>
                    {m.neg ? "1" : "0"}
                  </span>
                </div>
              </div>
              <Register name="MAR" value={pad(m.mar).slice(1)} on={reg === "mar"} boxed />
              <Register name="MDR" value={pad(m.mdr)} on={reg === "mdr" || reg === "mem"} boxed />
            </div>
          </div>

          <div className="space-y-1" aria-hidden>
            {(["address", "data", "control"] as const).map((b) => (
              <div key={b} className="flex items-center gap-2" data-bus={b} data-lit={lit.has(b) ? "1" : "0"}>
                <span className="w-16 shrink-0 text-caption font-bold text-muted-foreground">{t(`lmc.bus.${b}`)}</span>
                <span
                  className={cn(
                    "h-2 flex-1 rounded-full transition-colors duration-150 motion-reduce:transition-none",
                    !lit.has(b) && "bg-muted",
                    lit.has(b) && b === "address" && "bg-sky-500",
                    lit.has(b) && b === "data" && "bg-emerald-500",
                    lit.has(b) && b === "control" && "bg-amber-400",
                  )}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[10px] border border-border p-2">
              <p className="text-caption font-bold text-muted-foreground">{t("lmc.input")}</p>
              {onInputsChange ? (
                <input
                  value={inputs.join(", ")}
                  onChange={(e) =>
                    onInputsChange(
                      e.target.value
                        .split(/[\s,]+/)
                        .filter(Boolean)
                        .map(Number)
                        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 999)
                        .slice(0, 20),
                    )
                  }
                  inputMode="numeric"
                  aria-label={t("lmc.inputLabel")}
                  className="mt-0.5 h-8 w-full rounded-[8px] border border-border bg-card px-2 font-mono text-[14px]"
                />
              ) : null}
              <p className="mt-1 min-h-5 font-mono text-[13px] text-muted-foreground">{m.inputs.length ? `${t("lmc.waiting")} ${m.inputs.join(", ")}` : t("lmc.noneLeft")}</p>
            </div>
            <div className={cn("rounded-[10px] border border-border p-2", reg === "out" && "ring-2 ring-emerald-400")} data-output>
              <p className="text-caption font-bold text-muted-foreground">{t("lmc.output")}</p>
              <p className="mt-1 break-words font-mono text-[15px] font-bold text-foreground">{m.outputs.join(", ") || "—"}</p>
            </div>
          </div>

          <p className="min-h-[2.6em] rounded-[10px] bg-muted/60 px-2.5 py-1.5 font-mono text-[13px] leading-snug text-foreground" aria-live="polite" data-last-step>
            <span className="font-sans font-bold text-muted-foreground">{phaseLabel}</span> {m.error ? <span className="text-rose-700">{m.error}</span> : m.halted ? t("lmc.halted") : (m.last?.text ?? t("lmc.ready"))}
          </p>
        </div>

        {/* Memory: 100 mailboxes */}
        <div className="min-w-0">
          <p className="mb-1.5 text-caption font-extrabold uppercase tracking-wide text-muted-foreground">{t("lmc.memory")}</p>
          <div className="grid grid-cols-10 gap-[3px]" data-memory>
            {Array.from({ length: MEMORY_SIZE }, (_, a) => {
              const word = m.memory[a];
              const label = program.labels[a];
              const used = program.ops[a] !== undefined;
              const pc = a === m.pc && !m.halted;
              const mar = a === m.mar && (lit.has("data") || reg === "mem");
              return (
                <div
                  key={a}
                  title={label ? `${label} (${program.ops[a]})` : program.ops[a]}
                  className={cn(
                    "relative flex min-w-0 flex-col items-center rounded-[5px] border px-0 pb-0.5 pt-[1px] leading-none",
                    used ? "border-border bg-card" : "border-transparent bg-muted/50",
                    pc && "border-sky-500 ring-2 ring-sky-400",
                    mar && "bg-emerald-50 ring-2 ring-emerald-400",
                  )}
                  data-mailbox={a}
                >
                  <span className="text-[8.5px] text-faint tabular-nums sm:text-[9.5px]">{a}</span>
                  <span className="font-mono text-[10.5px] font-bold tabular-nums text-foreground sm:text-[12px]">{pad(word)}</span>
                  <span className="max-w-full truncate text-[7.5px] font-bold uppercase text-muted-foreground sm:text-[8.5px]">{program.ops[a] ?? ""}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label={t("lmc.controls")}>
        <SimButton onClick={back} disabled={!history.length} label={t("lmc.back")} icon={<StepBack className="size-4" />} />
        <SimButton onClick={() => advance(microStep)} disabled={m.halted || blocked} label={t("lmc.step")} icon={<StepForward className="size-4" />} />
        <SimButton onClick={() => advance(instructionStep)} disabled={m.halted || blocked} label={t("lmc.stepInstr")} icon={<SkipForward className="size-4" />} />
        <SimButton onClick={() => setRunning(!active)} disabled={m.halted || blocked} label={active ? t("lmc.pause") : t("lmc.run")} icon={active ? <Pause className="size-4" /> : <Play className="size-4" />} primary />
        <SimButton
          onClick={() => {
            setRunning(false);
            setSim({ base: fresh, machine: fresh, history: [] });
          }}
          label={t("lmc.reset")}
          icon={<RotateCcw className="size-4" />}
        />
        <label className="ml-auto flex min-w-[8rem] flex-1 items-center gap-2 text-caption font-bold text-muted-foreground sm:flex-none">
          {t("lmc.speed")}
          <input type="range" min={1} max={10} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full sm:w-28" />
        </label>
      </div>
    </section>
  );
}

function Register({ name, value, sub, on, boxed }: { name: string; value: string; sub?: string; on?: boolean; boxed?: boolean }) {
  return (
    <div className={cn("mt-1 flex items-center justify-between gap-2 rounded-[8px] px-1.5 py-1 transition-colors motion-reduce:transition-none", boxed && "border border-border bg-muted/40", on && "bg-sky-100 dark:bg-sky-950/50")} data-register={name}>
      <span className="font-mono text-small font-bold text-foreground">{name}</span>
      <span className="font-mono text-[15px] font-bold tabular-nums text-foreground">
        {value}
        {sub && <span className="ml-1 text-caption text-muted-foreground">{sub}</span>}
      </span>
    </div>
  );
}

function SimButton({ onClick, disabled, label, icon, primary }: { onClick: () => void; disabled?: boolean; label: string; icon: React.ReactNode; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-10 touch-manipulation items-center gap-1.5 rounded-[12px] border px-2.5 text-small font-extrabold transition-colors disabled:opacity-40",
        primary ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground hover:bg-muted",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
