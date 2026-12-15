"use client";

import { createContext, useContext, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { ArrowUp, Check, ChevronDown, Eye, Loader2, Mic, Pencil, Square, X } from "lucide-react";
import { Mascot } from "@/components/rewards/mascot";
import { composeAnswer, interpretSpeech } from "@/lib/api/voice-scribe";
import {
  answerParts,
  appendWritten,
  choiceButtons,
  isFiller,
  isFillable,
  listen,
  questionContext,
  questionStem,
  readableText,
  recognitionLang,
  setFieldValue,
  speechSupported,
  spokenChoice,
  spokenCommand,
  spokenSwitch,
  stemBlocks,
  type AnswerPart,
  type Listener,
} from "@/lib/voice-scribe";
import { guardLiteral } from "@/lib/voice-literal";
import { finishWorking, flattenWorking, mapSpokenNotation, notationIn } from "@/lib/voice-maths";
import { contextualAnswer, partAnswer, type SpokenLine } from "@/lib/voice-context";
import { MarkdownText, MathText } from "@/components/ui/markdown-text";
import { playLink } from "@/components/session/play-ui";
import { toast } from "@/lib/toast";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/voice";
import { cn } from "@/lib/utils";

type Field = HTMLTextAreaElement | HTMLInputElement;

/**
 * The contextual answer for one part: every standing phrase merged into what
 * a good student would write (`key` is the phrases it was built from). While
 * a newer one is being written the last one stays on screen.
 */
interface Answer {
  key: string;
  text: string;
  source: "context" | "fallback";
  state: "writing" | "done";
}

/** A part's answer edited by hand: kept as typed; phrases after `upTo` are added under it. */
interface Edit {
  text: string;
  upTo: number;
}

/** How long a pause must be before the answer is rewritten: one request per pause, not per word. */
const COMPOSE_DEBOUNCE_MS = 900;

/**
 * One line of the chain: what the learner said and what Scribe will write,
 * and the part it goes into. "live" is still being heard, "writing" is with
 * the server, "undone" is crossed out (kept, so the chain stays whole),
 * "note" records a switch or a command.
 */
interface Step {
  id: number;
  said: string;
  /** The phrase as sent to the server, spoken notation mapped ("E(X)"): what the contextual answer is built from. */
  spoken?: string;
  wrote: string;
  math: boolean;
  part: string;
  state: "live" | "writing" | "done" | "undone" | "note";
}

const INTRO_KEY = "scribe.voiceIntroSeen";
const introListeners = new Set<() => void>();

function introSeen(): boolean {
  try {
    return window.localStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return true;
  }
}

function markIntroSeen() {
  try {
    window.localStorage.setItem(INTRO_KEY, "1");
  } catch {
    /* private mode: it shows again next visit */
  }
  introListeners.forEach((fn) => fn());
}

/** Whether this device has had the cat's "talk to write" intro. Server render: yes (nothing to flash). */
function useIntroSeen(): boolean {
  return useSyncExternalStore(
    (fn) => {
      introListeners.add(fn);
      return () => introListeners.delete(fn);
    },
    introSeen,
    () => true,
  );
}

/**
 * The top-bar button: opens the overlay, and while it is open, stops and
 * writes. With `intro`, the first time on this device the cat points at it
 * in a speech bubble and says what it does.
 */
export function VoiceScribeTrigger({ active, onClick, intro = false }: { active: boolean; onClick: () => void; intro?: boolean }) {
  const { t } = useI18n();
  const seen = useIntroSeen();
  const showIntro = intro && !seen && !active;
  const bubble = useRef<HTMLDivElement>(null);
  // On a phone the tip sits at the bottom, over the answer's own buttons: the first tap anywhere else puts it away.
  useEffect(() => {
    if (!showIntro || !window.matchMedia("(max-width: 639.98px)").matches) return;
    const away = (e: PointerEvent) => {
      if (!bubble.current?.contains(e.target as Node)) markIntroSeen();
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [showIntro]);
  return (
    <span className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          if (!seen) markIntroSeen();
          onClick();
        }}
        aria-label={t(active ? "voice.stopAndWrite" : "voice.open")}
        title={t(active ? "voice.stopAndWrite" : "voice.open")}
        aria-pressed={active}
        className={cn(
          "grid size-11 place-items-center rounded-full hover:bg-muted hover:text-foreground",
          active || showIntro ? "bg-accent-soft text-accent" : "text-muted-foreground",
        )}
      >
        <Mic className="size-4" />
      </button>
      {showIntro && (
        // The cat, pointing up at the mic. Its right edge lines up with the top bar's.
        <div
          ref={bubble}
          role="note"
          // On a phone it would cover the question's heading from up here: there it sits at the bottom, above the Back / Next bar.
          className="animate-bubble-in absolute right-[-76px] top-full z-40 mt-2.5 w-[min(320px,calc(100vw-32px))] rounded-[22px] border border-border bg-card p-3.5 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.35)] max-sm:fixed max-sm:inset-x-4 max-sm:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-sm:top-auto max-sm:mt-0 max-sm:w-auto"
        >
          <span aria-hidden className="absolute -top-[7px] right-[92px] size-3 rotate-45 border-l border-t border-border bg-card max-sm:hidden" />
          <div className="flex gap-3">
            <Mascot pose="pencil" className="h-14 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-ui font-extrabold leading-snug text-foreground">{t("voice.introTitle")}</p>
              <p className="mt-1 text-small leading-snug text-muted-foreground">{t("voice.introBody")}</p>
            </div>
            <button
              type="button"
              onClick={markIntroSeen}
              aria-label={t("voice.introDismiss")}
              className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-faint hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                markIntroSeen();
                onClick();
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-[14px] font-extrabold text-white"
            >
              <Mic className="size-4" />
              {t("voice.introTry")}
            </button>
          </div>
        </div>
      )}
    </span>
  );
}

/**
 * The player's one microphone, for buttons beside the answer: "Answer out
 * loud" next to an answer box, or next to Check answer on a multiple-choice
 * question. Outside the player (no provider) the button is not shown.
 */
export const VoiceAnswerContext = createContext<{ toggle: (anchor?: HTMLElement | null) => void; active: boolean } | null>(null);

/**
 * "Answer out loud": a soft accent pill with the mic, beside the answer
 * controls. While listening, the one stop/done is "Done" beside the
 * listening indicator (the big button at the bottom on a phone).
 */
export function VoiceAnswerButton({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { t } = useI18n();
  const voice = useContext(VoiceAnswerContext);
  const ref = useRef<HTMLButtonElement>(null);
  if (!voice) return null;
  return (
    <button
      ref={ref}
      type="button"
      data-voice-answer
      onClick={() => {
        markIntroSeen();
        voice.toggle(ref.current);
      }}
      aria-pressed={voice.active}
      title={t("voice.answerOutLoudTip")}
      aria-label={compact ? t("voice.answerOutLoud") : undefined}
      className={cn(
        "inline-flex h-11 shrink-0 touch-manipulation items-center justify-center gap-2 rounded-full bg-accent-soft px-4 text-[14.5px] font-extrabold text-accent ring-inset transition-[background-color,transform] duration-150 hover:ring-2 hover:ring-accent/40 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
        compact && "w-11 px-0",
        className,
      )}
    >
      <Mic className="size-[18px]" aria-hidden />
      {!compact && t("voice.answerOutLoud")}
    </button>
  );
}

/** Before the learner says anything: the cat explains the three steps in a speech bubble. */
function HowItWorks({ choice = false }: { choice?: boolean }) {
  const { t } = useI18n();
  const steps = choice
    ? [
        { n: 1, body: <>{t("voice.choice1")} <span className="font-semibold">“B”</span></> },
        { n: 2, body: <>{t("voice.choice2")}</> },
        { n: 3, body: <>{t("voice.choice3")}</> },
      ]
    : [
    { n: 1, body: <>{t("voice.how1")} <span className="italic text-muted-foreground">{t("voice.how1Example")}</span></> },
    { n: 2, body: <>{t("voice.how2")} <span className="font-semibold"><MathText text="$\\frac{4}{10} \\times \\frac{3}{9}$" /></span></> },
    { n: 3, body: <>{t("voice.how3")}</> },
      ];
  return (
    <li className="flex items-start gap-3">
      <Mascot pose="think" className="mt-3 h-16 shrink-0" />
      <div className="relative min-w-0 flex-1 rounded-[22px] border border-border bg-card px-4 py-3.5 shadow-[0_8px_24px_-16px_rgba(17,17,20,.35)]">
        <span aria-hidden className="absolute -left-[7px] top-8 size-3 rotate-45 border-b border-l border-border bg-card" />
        <p className="text-ui font-extrabold text-foreground">{t(choice ? "voice.choiceTitle" : "voice.howTitle")}</p>
        <ol className="mt-2 space-y-2">
          {steps.map((s) => (
            <li key={s.n} className="flex gap-2.5 text-ui leading-snug text-foreground">
              <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-extrabold text-accent">{s.n}</span>
              <span className="min-w-0">{s.body}</span>
            </li>
          ))}
        </ol>
        {!choice && <p className="mt-2.5 text-small text-muted-foreground">{t("voice.howUndo")}</p>}
      </div>
    </li>
  );
}

/** What the page can ask of the voice scribe. */
export interface VoiceScribeHandle {
  /**
   * Closed: open and start listening. Open: stop and write it in. `anchor` is
   * the button that was tapped: its part is the one answered.
   */
  toggle: (anchor?: HTMLElement | null) => void;
}

/** A box just written into: grown to show every line, and flashed. */
function showWritten(box: Field) {
  if (box instanceof HTMLTextAreaElement && box.scrollHeight > box.clientHeight) box.style.height = `${box.scrollHeight + 2}px`;
  box.removeAttribute("data-voice-flash");
  void box.offsetWidth;
  box.setAttribute("data-voice-flash", "");
  window.setTimeout(() => box.removeAttribute("data-voice-flash"), 1000);
}

/** "a and b", for the toast after writing into several boxes. */
function joinLabels(labels: string[], and: string): string {
  return labels.length < 2 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} ${and} ${labels[labels.length - 1]}`;
}

/**
 * Talk to write: one microphone for the whole page, not one per box. While
 * the learner talks, a see-through overlay shows the question they are
 * answering at the top and the whole chain under it — what they said, then
 * what Scribe will write, with spoken maths turned into notation using the
 * question's own numbers ("add the oranges to the bananas" → 2 + 2 = 4).
 * Scribe follows them between parts: "part b" or "next part" moves on, and a
 * phrase that clearly answers another part moves there by itself. At each
 * pause the phrases so far are rewritten into one contextual answer per part
 * (what a good student would write, checked to hold only what they said);
 * what they said stays under it, collapsed. Stopping puts each part's answer
 * into its own answer box, the way typing would.
 *
 * `scope` is the content the answer boxes and the question live in. The page
 * opens and stops it through `ref` and hears about it through `onOpenChange`.
 * Render it inside the `relative` column whose top bar is 3.5rem tall: the
 * overlay fills that column under the bar (and leaves a docked Copilot alone).
 */
export function VoiceScribe({
  ref,
  scope,
  onOpenChange,
}: {
  ref: RefObject<VoiceScribeHandle | null>;
  scope: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpenState] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [listening, setListening] = useState(false);
  /** The overlay is lowered so the page (its tables, graphs and figures) can be read; listening carries on. */
  const [peek, setPeek] = useState(false);
  const [parts, setParts] = useState<AnswerPart[]>([]);
  const [current, setCurrentState] = useState("");
  /** A multiple-choice question: speech picks an option instead of writing. */
  const [choices, setChoices] = useState<string[]>([]);
  const choicesRef = useRef<HTMLButtonElement[]>([]);
  const [picked, setPicked] = useState(-1);
  /** The main stem, with the givens every part relies on. */
  const [stem, setStem] = useState("");
  const [stemOpen, setStemOpen] = useState(false);
  /** Lines written so far can be corrected by hand. */
  const [editing, setEditing] = useState(false);
  /** Each part's contextual answer, and any part edited by hand. */
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  /** The phrase-by-phrase transcript under the answer is collapsed until asked for. */
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  const answersRef = useRef<Record<string, Answer>>({});
  const editsRef = useRef<Record<string, Edit>>({});
  const composeTimer = useRef<number | null>(null);
  const composePending = useRef(new Set<string>());
  const composing = useRef<Record<string, { key: string; done: Promise<void> }>>({});
  const stepsRef = useRef<Step[]>([]);
  const partsRef = useRef<AnswerPart[]>([]);
  const currentRef = useRef("");
  const lastFocused = useRef<Field | null>(null);
  const listener = useRef<Listener | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const nextId = useRef(1);
  const chainEnd = useRef<HTMLSpanElement>(null);

  const setOpen = (next: boolean) => {
    setOpenState(next);
    // Each opening starts on the overlay, not lowered.
    setPeek(false);
    onOpenChange(next);
  };
  const setCurrent = (label: string) => {
    currentRef.current = label;
    setCurrentState(label);
  };
  const updateSteps = (fn: (s: Step[]) => Step[]) => {
    stepsRef.current = fn(stepsRef.current);
    setSteps(stepsRef.current);
  };
  const note = (text: string, said = "") =>
    updateSteps((list) => [...list, { id: nextId.current++, said, wrote: text, math: false, part: currentRef.current, state: "note" }]);

  // The box the learner last typed in is the part they mean.
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      // A rich answer box is edited in its editor; its text lives in its textarea.
      const target = e.target as Element | null;
      const el = target?.closest("[data-rich-answer]")?.querySelector("textarea") ?? target;
      if (isFillable(el) && scope.current?.contains(el) && !el.closest("[data-voice-ignore]")) lastFocused.current = el;
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, [scope]);

  const partFor = (label: string) => partsRef.current.find((p) => p.label === label);

  const setAnswer = (part: string, answer: Answer | null) => {
    const next = { ...answersRef.current };
    if (answer) next[part] = answer;
    else delete next[part];
    answersRef.current = next;
    setAnswers(next);
  };
  const setEdit = (part: string, edit: Edit | null) => {
    const next = { ...editsRef.current };
    if (edit) next[part] = edit;
    else delete next[part];
    editsRef.current = next;
    setEdits(next);
  };

  /** The phrases still standing for a part, after its hand edit if it has one. */
  const standing = (part: string): Array<Step & { spoken: string }> =>
    stepsRef.current.filter(
      (s): s is Step & { spoken: string } => s.state === "done" && s.part === part && s.spoken !== undefined && s.id > (editsRef.current[part]?.upTo ?? 0),
    );

  /**
   * The question as context for the contextual answer: the stem with its
   * givens and the part being answered, nothing else on the page (a marked
   * part's mark scheme or model answer never goes).
   */
  const composeQuestion = (part: string) => {
    const p = partFor(part);
    const stem = questionStem(p?.field ?? null, scope.current);
    const prompt = p?.prompt || (stem ? "" : questionContext(p?.field ?? null, scope.current).split("\n").find((l) => l.trim().length > 12) || "");
    return [stem, prompt].filter(Boolean).join("\n\n");
  };

  /** Rewrite one part's answer from everything said for it: one request, after the phrases still being written. */
  const runCompose = (part: string): Promise<void> => {
    const run = async () => {
      await queue.current;
      const lines = standing(part);
      const key = lines.map((s) => s.id).join(",");
      const have = answersRef.current[part];
      if (have && have.key === key && have.state === "done") return;
      const inflight = composing.current[part];
      if (inflight && inflight.key === key) return inflight.done;
      if (!lines.length) {
        delete composing.current[part];
        setAnswer(part, null);
        return;
      }
      const question = composeQuestion(part);
      const single = partFor(part)?.field instanceof HTMLInputElement;
      const spoken: SpokenLine[] = lines.map((s) => ({ spoken: s.spoken, wrote: s.wrote, math: s.math }));
      setAnswer(part, { key, text: have?.text ?? "", source: have?.source ?? "context", state: "writing" });
      const done = (async () => {
        const reply = await composeAnswer({ phrases: spoken.map((l) => l.spoken), question }).catch(() => null);
        // A newer request for this part has started: its answer wins.
        if (composing.current[part]?.key !== key) return;
        const result = contextualAnswer(reply, spoken, question, single);
        delete composing.current[part];
        setAnswer(part, { key, text: result.text, source: result.source, state: "done" });
      })();
      composing.current[part] = { key, done };
      return done;
    };
    return run();
  };

  /** After a pause (no new phrase, nothing being heard), rewrite the answers that changed. */
  const scheduleCompose = (part?: string) => {
    if (part) composePending.current.add(part);
    if (!composePending.current.size) return;
    if (composeTimer.current !== null) window.clearTimeout(composeTimer.current);
    composeTimer.current = window.setTimeout(() => {
      composeTimer.current = null;
      // Still talking: wait for the pause.
      if (stepsRef.current.some((s) => s.state === "live")) {
        scheduleCompose();
        return;
      }
      const parts = [...composePending.current];
      composePending.current.clear();
      parts.forEach((p) => void runCompose(p));
    }, COMPOSE_DEBOUNCE_MS);
  };

  /** Stop waiting for a pause: write every changed answer now. */
  const flushCompose = async () => {
    if (composeTimer.current !== null) window.clearTimeout(composeTimer.current);
    composeTimer.current = null;
    composePending.current.clear();
    await queue.current;
    const parts = new Set(stepsRef.current.filter((s) => s.state === "done").map((s) => s.part));
    await Promise.all([...parts].map((p) => runCompose(p)));
  };

  /** What a part's answer box gets: the hand edit (if any) with the answer to what was said after it. */
  const answerFor = (part: string) => {
    const edit = editsRef.current[part];
    return partAnswer(edit ? edit.text : null, answersRef.current[part]?.text ?? "", partFor(part)?.field instanceof HTMLInputElement);
  };

  /** Move to a part; `why` says how, as a line in the chain. */
  const switchTo = (label: string, why: "said" | "heard" | "tapped", said = "") => {
    if (!partFor(label) || label === currentRef.current) return;
    setCurrent(label);
    if (why !== "tapped") note(t(why === "said" ? "voice.switched" : "voice.autoSwitched").replace("{part}", label), said);
  };

  const step = (by: 1 | -1, said: string) => {
    const labels = partsRef.current.map((p) => p.label);
    const next = labels[labels.indexOf(currentRef.current) + by];
    if (next) switchTo(next, "said", said);
    else note(t(by === 1 ? "voice.noNext" : "voice.noPrevious"), said);
  };

  /** Cross out the last step still standing (not one already in a hand-edited answer); the answer is rewritten without it. */
  const undo = (said?: string) => {
    const last = [...stepsRef.current].reverse().find((s) => s.state === "done" && s.id > (editsRef.current[s.part]?.upTo ?? 0));
    updateSteps((list) => {
      let next = last ? list.map((s) => (s === last ? { ...s, state: "undone" as const } : s)) : list;
      if (said) {
        const n = last ? list.indexOf(last) + 1 : 0;
        next = [...next, { id: nextId.current++, said, wrote: n ? t("voice.crossedOut").replace("{n}", String(n)) : "", math: false, part: currentRef.current, state: "note" }];
      }
      return next;
    });
    if (last) scheduleCompose(last.part);
  };

  /** One phrase of working: to the server, in order, so each step sees the one before. */
  const write = (phrase: string, said = phrase) => {
    const id = nextId.current++;
    const part = currentRef.current;
    updateSteps((list) => [...list, { id, said, wrote: "", math: false, part, state: "writing" }]);
    queue.current = queue.current.then(async () => {
      const box = partFor(part)?.field ?? null;
      const doneHere = stepsRef.current.filter((s) => s.state === "done" && s.part === part).map((s) => s.wrote);
      const question = questionContext(box, scope.current);
      // The question's symbols only (never its numbers): "e to the x" is E(X) on an expectation question.
      const notation = notationIn(question);
      const spoken = mapSpokenNotation(phrase, notation);
      const reply = await interpretSpeech({
        transcript: spoken,
        target: "answer",
        question,
        written: [box?.value ?? "", ...doneHere].filter(Boolean).join("\n"),
        parts: partsRef.current.map((p) => ({ label: p.label, prompt: p.prompt })),
        currentPart: part,
      }).catch(() => ({ text: spoken, kind: "prose" as const, part: "", fallback: true }));
      if (reply.fallback) toast(t("voice.asSpoken"), { id: "voice-as-spoken" });
      // It answers another part: it goes there, and so does the learner.
      const moved = reply.part && partFor(reply.part) ? reply.part : "";
      // Only what was said: a result, label or value the learner did not say never reaches the box.
      const kept = guardLiteral(flattenWorking(reply.text), reply.kind, spoken);
      // Then the arithmetic they dictated is worked out, step by step and exactly; nothing beyond it.
      const text = finishWorking(kept.text, spoken, notation).trim();
      // Nothing to write (filler, a false start): the line goes, it is not a numbered step.
      updateSteps((list) =>
        text
          ? list.map((s) => (s.id !== id ? s : { ...s, spoken, wrote: text, math: kept.kind === "math", part: moved || s.part, state: "done" }))
          : list.filter((s) => s.id !== id),
      );
      if (moved) switchTo(moved, "heard");
      // The answer is rewritten from everything said, once they pause.
      if (text) scheduleCompose(moved || part);
    });
  };

  /** One finished phrase: switches and commands act at once; the rest is working. */
  const handlePhrase = (phrase: string) => {
    updateSteps((list) => list.filter((s) => s.state !== "live"));
    // "hello", "um okay", "testing one two": not working, not a step.
    if (isFiller(phrase)) return;
    if (choicesRef.current.length) {
      const buttons = choicesRef.current.filter((b) => b.isConnected && !b.disabled);
      const pick = spokenChoice(phrase, buttons.map((b) => b.getAttribute("data-voice-choice-text") ?? readableText(b)));
      if (pick >= 0) {
        // The same as tapping it; Check answer stays the learner's.
        buttons[pick].click();
        setPicked(pick);
        note(t("voice.picked").replace("{letter}", String.fromCharCode(65 + pick)), phrase);
      } else note(t("voice.sayALetter"), phrase);
      return;
    }
    const move = spokenSwitch(phrase, partsRef.current.map((p) => p.label));
    if (move) {
      if ("to" in move) switchTo(move.to, "said", move.rest ? "" : phrase);
      else step(move.step, move.rest ? "" : phrase);
      if (move.rest) write(move.rest, phrase);
      return;
    }
    const command = spokenCommand(phrase);
    if (command === "undo") undo(phrase);
    else if (command === "newline") note("↵", phrase);
    else write(phrase);
  };

  const onInterim = (text: string) => {
    // Still talking: the answer is rewritten at the pause, not mid-sentence.
    if (text && composeTimer.current !== null) scheduleCompose();
    updateSteps((list) => {
      const rest = list.filter((s) => s.state !== "live");
      return text && !isFiller(text) ? [...rest, { id: -1, said: text, wrote: "", math: false, part: currentRef.current, state: "live" }] : rest;
    });
  };

  // Recognition outlives renders; its callbacks reach the latest handlers through here.
  const handlers = useRef({ handlePhrase, onInterim });
  useEffect(() => {
    handlers.current = { handlePhrase, onInterim };
  });

  const stopListening = () => {
    listener.current?.stop();
    listener.current = null;
    setListening(false);
  };

  const startListening = () => {
    const l = speechSupported()
      ? listen({
          // The question's own language when it is clear (French notes, English UI), else the UI locale.
          lang: recognitionLang(
            locale,
            typeof navigator === "undefined" ? [] : (navigator.languages ?? []),
            questionContext(lastFocused.current ?? null, scope.current),
          ),
          onPhrase: (text) => handlers.current.handlePhrase(text),
          onInterim: (text) => handlers.current.onInterim(text),
          onError: (reason) => toast.error(t(reason === "denied" ? "voice.denied" : "voice.failed"), { id: "voice-error" }),
          onEnd: () => {
            listener.current = null;
            setListening(false);
          },
        })
      : null;
    if (!l) {
      toast.error(t("voice.unsupported"), { id: "voice-unsupported" });
      return false;
    }
    listener.current = l;
    setListening(true);
    return true;
  };

  const close = () => {
    stopListening();
    stepsRef.current = [];
    setSteps([]);
    setEditing(false);
    if (composeTimer.current !== null) window.clearTimeout(composeTimer.current);
    composeTimer.current = null;
    composePending.current.clear();
    composing.current = {};
    answersRef.current = {};
    setAnswers({});
    editsRef.current = {};
    setEdits({});
    setTranscriptOpen(false);
    choicesRef.current = [];
    setChoices([]);
    setOpen(false);
  };

  /** Open on the part the learner is on: the box they last typed in, else the first one still empty. */
  const start = (from?: HTMLElement | null) => {
    const found = answerParts(scope.current);
    partsRef.current = found;
    setParts(found);
    // No answer box but options to pick: a multiple-choice question.
    const buttons = found.length ? [] : choiceButtons(scope.current);
    choicesRef.current = buttons;
    setPicked(buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true"));
    setChoices(buttons.map((b) => b.getAttribute("data-voice-choice-text") ?? readableText(b)));
    // The part whose "Answer out loud" was tapped, else the box last typed in, else the first empty one.
    const tapped = from?.closest("[data-dictation-label]")?.getAttribute("data-dictation-label") ?? "";
    const focused = found.find((p) => p.field === lastFocused.current && p.field.isConnected);
    setCurrent(found.find((p) => p.label === tapped)?.label ?? (focused ?? found.find((p) => !p.field.value.trim()) ?? found[0])?.label ?? "");
    setStem(questionStem(found[0]?.field ?? null, scope.current));
    setStemOpen(false);
    if (!startListening()) return;
    setOpen(true);
  };

  /** Stop: wait for the phrases still being written, then put each part's lines into its box. */
  const stopAndWrite = async () => {
    stopListening();
    // Every part's answer rewritten from all that was said (or its phrase-by-phrase lines when that fails).
    await flushCompose();
    const done = stepsRef.current.filter((s) => s.state === "done");
    const filled: string[] = [];
    for (const part of partsRef.current) {
      const box = part.field;
      const answer = answerFor(part.label);
      if (!answer.trim() || !box.isConnected) continue;
      setFieldValue(box, appendWritten(box.value, answer, "math", box instanceof HTMLInputElement));
      showWritten(box);
      filled.push(part.label);
    }
    if (filled.length) {
      const last = partFor(filled[filled.length - 1])?.field;
      window.setTimeout(() => last?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
      toast.success(t(filled.length > 1 ? "voice.addedMany" : "voice.added").replace("{parts}", joinLabels(filled, t("voice.and"))), { id: "voice-added" });
    } else if (done.length) {
      // No box on this question: the working is not lost.
      const written = [...new Set(done.map((s) => s.part))].map(answerFor).filter(Boolean).join("\n");
      void navigator.clipboard?.writeText(written || done.map((s) => s.wrote).join("\n")).catch(() => {});
      toast(t("voice.copiedNoBox"), { id: "voice-added" });
    }
    close();
  };

  useImperativeHandle(ref, () => ({
    toggle: (from) => (open ? void stopAndWrite() : start(from)),
  }));

  // Leaving the page stops the microphone.
  useEffect(
    () => () => {
      listener.current?.stop();
      if (composeTimer.current !== null) window.clearTimeout(composeTimer.current);
    },
    [],
  );

  useEffect(() => {
    chainEnd.current?.scrollIntoView({ block: "nearest" });
  }, [steps, answers]);

  if (!open) return null;

  const writing = steps.some((s) => s.state === "writing") || Object.values(answers).some((a) => a.state === "writing");
  const hearing = steps.some((s) => s.state === "live");
  const hasDone = steps.some((s) => s.state === "done") || Object.values(edits).some((e) => e.text.trim());
  const several = parts.length > 1;
  const part = parts.find((p) => p.label === current);
  // A question without marked parts: its own words, from the page.
  const prompt = part?.prompt || questionContext(part?.field ?? null, scope.current).split("\n").find((l) => l.trim().length > 12) || "";

  /** Lower the overlay and bring the question's figure (or the question) into view. */
  const lookAtQuestion = () => {
    setPeek(true);
    const holder = (part?.field?.closest("[data-dictation-context]") as HTMLElement | null) ?? scope.current;
    const visual = holder?.querySelector<HTMLElement>("figure, table, img, svg, iframe, canvas, [data-figure]");
    (visual ?? holder)?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  if (peek) {
    // The page stays readable and scrollable; a small bar keeps the session in reach.
    return (
      <div
        role="dialog"
        aria-label={t("voice.title")}
        data-voice-ignore
        className="life-rise absolute inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center gap-2 rounded-full bg-card py-2 pl-4 pr-2 shadow-[0_10px_30px_-12px_rgba(17,17,20,.45)] ring-1 ring-border">
          <span className={cn("size-2.5 shrink-0 rounded-full", listening ? "bg-rose-500 animate-pulse-dot motion-reduce:animate-none" : "bg-faint")} aria-hidden />
          <span className="text-ui font-extrabold" role="status">
            {t(writing ? "voice.writing" : hearing ? "voice.hearing" : listening ? "voice.listening" : "voice.paused")}
          </span>
          <button type="button" onClick={() => setPeek(false)} className="ml-1 flex h-10 items-center gap-1.5 rounded-full bg-muted px-3.5 text-[13.5px] font-bold hover:bg-[var(--edge)]">
            <ArrowUp className="size-4" aria-hidden />
            {t("voice.peekBack")}
          </button>
          {listening && (
            <button
              type="button"
              onClick={() => {
                setPeek(false);
                void stopAndWrite();
              }}
              aria-label={t("voice.stopAndWrite")}
              className="grid size-10 place-items-center rounded-full bg-rose-500 text-white"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const status = t(writing ? "voice.writing" : hearing ? "voice.hearing" : listening ? "voice.listening" : "voice.paused");
  const stemLong = stem.length > 260;
  // The part's own words, unless it is the whole question (one part, no separate stem).
  const partPrompt = !choices.length && prompt && prompt.replace(/\s+/g, " ").trim() !== stem ? prompt : "";
  /** Working lines are numbered; notes ("Now on part b", "Picked B") are not. */
  let n = 0;
  /** The parts with an answer so far, in the question's order. */
  const answered = parts.filter((p) => answers[p.label] || edits[p.label] || steps.some((s) => s.part === p.label && (s.state === "done" || s.state === "writing")));
  const live = steps.find((s) => s.state === "live");
  const lastNote = [...steps].reverse().find((s) => s.state !== "live");
  const saidCount = steps.filter((s) => s.state !== "note" && s.state !== "live").length;

  return (
    <>
    <div
      role="dialog"
      aria-label={t("voice.title")}
      data-voice-ignore
      className="life-rise absolute inset-x-0 bottom-0 top-[calc(env(safe-area-inset-top)+3.5rem)] z-50 flex flex-col bg-[color-mix(in_srgb,var(--card)_94%,transparent)] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur-md sm:px-10 sm:pt-6"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
        {/* The question being answered: the main stem with its givens first, the part being answered under it. */}
        <section aria-label={t("voice.answering")} className="rounded-[22px] bg-card px-4 py-3.5 shadow-[0_8px_24px_-16px_rgba(17,17,20,.35)] ring-1 ring-border">
          <div className="flex items-center gap-2">
            <p className="text-small font-bold text-muted-foreground">{t("voice.answering")}</p>
            {several && (
              <div className="ml-auto flex gap-1.5" role="radiogroup" aria-label={t("voice.parts")}>
                {parts.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    role="radio"
                    aria-checked={p.label === current}
                    onClick={() => switchTo(p.label, "tapped")}
                    className={cn(
                      "grid size-8 place-items-center rounded-full text-[13.5px] font-extrabold transition-colors",
                      p.label === current ? "bg-accent text-white" : "bg-muted text-foreground hover:bg-[var(--edge)]",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {stem && (
            <div className="mt-1.5">
              <div data-testid="voice-stem" className={cn("space-y-2 text-[15.5px] leading-snug text-foreground", stemLong && !stemOpen && "max-h-[7.5em] overflow-hidden")}>
                {stemBlocks(stem).map((b, i) =>
                  b.kind === "text" ? (
                    <p key={i}>
                      <MathText text={b.text} />
                    </p>
                  ) : (
                    // The stem's table as a small table, not run on after the sentence.
                    <div key={i} className="overflow-x-auto">
                      <table className="border-collapse text-[14.5px] tabular-nums">
                        <tbody>
                          {b.rows.map((row, r) => (
                            <tr key={r} className={cn(r > 0 && "border-t border-border")}>
                              {row.map((cell, c) => (
                                <td key={c} className={cn("px-2.5 py-1 text-center first:pl-0 first:text-left", c === 0 && "font-semibold")}>
                                  <MathText text={cell} />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                )}
              </div>
              {stemLong && (
                <button type="button" onClick={() => setStemOpen((o) => !o)} className={cn(playLink, "min-h-8 gap-1 text-[13px] no-underline text-muted-foreground")}>
                  <ChevronDown className={cn("size-3.5 transition-transform", stemOpen && "rotate-180")} aria-hidden />
                  {t(stemOpen ? "voice.showLess" : "voice.showMore")}
                </button>
              )}
            </div>
          )}
          {(partPrompt || (!stem && prompt)) && (
            <p
              key={current}
              data-testid="voice-part"
              className={cn(
                "life-rise flex gap-2.5 text-[17px] font-extrabold leading-snug text-foreground",
                stem ? "mt-2.5 rounded-2xl bg-accent-soft px-3.5 py-2.5 ring-1 ring-inset ring-accent/25" : "mt-1.5",
              )}
            >
              {several && <span className="shrink-0 text-accent">{current}</span>}
              <span className="min-w-0 line-clamp-4">
                <MathText text={partPrompt || prompt} />
              </span>
            </p>
          )}
          {choices.length > 0 && (
            // The options stay readable while the overlay is up: they are what the learner reads out.
            <ol className="mt-2.5 space-y-1.5" aria-label={t("voice.options")}>
              {choices.map((c, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex items-start gap-2.5 rounded-2xl px-2.5 py-1.5 text-[14.5px] leading-snug text-foreground",
                    picked === i ? "bg-accent-soft ring-2 ring-inset ring-accent" : "bg-muted",
                  )}
                >
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-extrabold", picked === i ? "bg-accent text-white" : "bg-card")}>
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <MathText text={c} />
                  </span>
                </li>
              ))}
            </ol>
          )}
          {choices.length > 0 && <p className="mt-2 text-small font-semibold text-muted-foreground">{t("voice.choiceHow")}</p>}
          <button type="button" onClick={lookAtQuestion} className={cn(playLink, "mt-1 inline-flex min-h-9 items-center gap-1.5 text-[13.5px] no-underline")}>
            <Eye className="size-4" aria-hidden />
            {t("voice.peek")}
          </button>
          {several && (
            <p className="mt-1 text-small text-muted-foreground">
              {t("voice.howToSwitch").replace("{part}", parts.find((p) => p.label !== current)?.label ?? "")}
            </p>
          )}
        </section>

        {/* Listening, with Done and Edit right beside it. */}
        <div className="mt-3 flex min-h-11 items-center gap-2">
          <p className="flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap text-ui font-extrabold" role="status">
            {writing ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
            ) : (
              <span className={cn("size-2.5 shrink-0 rounded-full", listening ? "bg-rose-500 animate-pulse-dot motion-reduce:animate-none" : "bg-faint")} aria-hidden />
            )}
            {status}
          </p>
          {hasDone && !choices.length && (
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              aria-pressed={editing}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-muted px-3.5 text-[13.5px] font-extrabold text-foreground hover:bg-[var(--edge)]"
            >
              {editing ? <Check className="size-4" aria-hidden /> : <Pencil className="size-3.5" aria-hidden />}
              {t(editing ? "voice.editDone" : "voice.edit")}
            </button>
          )}
          <button
            type="button"
            onClick={() => void stopAndWrite()}
            data-testid="voice-done"
            className={cn(
              // The one stop/done on a desktop, beside the indicator; phones use the big button at the bottom instead.
              "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-extrabold text-white max-sm:hidden",
              listening ? "bg-rose-500" : "bg-accent",
            )}
          >
            {listening ? <Square className="size-3 fill-current" aria-hidden /> : <Check className="size-4" strokeWidth={3} aria-hidden />}
            {t(choices.length || !hasDone ? "voice.done" : "voice.doneWrite")}
          </button>
        </div>

        <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pt-1" aria-live="polite">
          {steps.length === 0 && (
            <ol>
              <HowItWorks choice={choices.length > 0} />
            </ol>
          )}
          {/* The answer as it will be written: one merged answer per part, rewritten at each pause. */}
          {!choices.length &&
            answered.map((p) => {
              const answer = answers[p.label];
              const edit = edits[p.label];
              const shown = partAnswer(edit ? edit.text : null, answer?.text ?? "", p.field instanceof HTMLInputElement);
              const busy = answer?.state === "writing" || steps.some((s) => s.part === p.label && s.state === "writing");
              return (
                <section
                  key={p.label}
                  data-testid="voice-answer"
                  aria-label={t("voice.yourAnswer")}
                  className="mb-3 rounded-[22px] bg-card px-4 py-3.5 shadow-[0_8px_24px_-16px_rgba(17,17,20,.35)] ring-1 ring-border"
                >
                  <div className="flex min-h-6 items-center gap-2">
                    <p className="text-small font-extrabold text-muted-foreground">{t("voice.yourAnswer")}</p>
                    {several && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-extrabold text-accent">{p.label}</span>}
                    {busy && (
                      <span className="ml-auto inline-flex items-center gap-1.5 text-small font-semibold text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                        {t("voice.updating")}
                      </span>
                    )}
                  </div>
                  {editing ? (
                    <textarea
                      aria-label={t("voice.editAnswer").replace("{part}", p.label)}
                      value={shown}
                      rows={Math.min(8, Math.max(2, shown.split("\n").length + 1))}
                      onChange={(e) => {
                        // The edit is the answer now; what is said next is written under it.
                        const upTo = Math.max(0, ...stepsRef.current.filter((x) => x.part === p.label && x.state === "done").map((x) => x.id));
                        setEdit(p.label, { text: e.target.value, upTo });
                        // An answer still being written from before the edit is not added under it.
                        delete composing.current[p.label];
                        setAnswer(p.label, null);
                      }}
                      className="mt-1.5 w-full resize-y rounded-xl bg-muted px-3 py-2.5 text-[15px] leading-snug text-foreground ring-inset focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  ) : shown ? (
                    <div className={cn("mt-1.5 text-[17px] leading-snug text-foreground [&_p]:my-1", busy && "opacity-70")}>
                      <MarkdownText text={shown} />
                    </div>
                  ) : (
                    <p className="mt-1.5 text-ui text-muted-foreground">{t("voice.writingAnswer")}</p>
                  )}
                  {answer?.source === "fallback" && !editing && shown && (
                    <p className="mt-1.5 text-small text-muted-foreground">{t("voice.keptAsSaid")}</p>
                  )}
                </section>
              );
            })}
          {/* What is being heard right now, and the last thing Scribe did (moved part, crossed out, picked). */}
          {live && (
            <p className="mb-2 flex gap-2 text-ui leading-snug text-muted-foreground">
              <Mic className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="italic">{live.said}…</span>
            </p>
          )}
          {!choices.length && lastNote?.state === "note" && lastNote.wrote && <p className="mb-2 text-small font-bold text-accent">{lastNote.wrote}</p>}
          {saidCount > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setTranscriptOpen((o) => !o)}
                aria-expanded={transcriptOpen}
                className={cn(playLink, "min-h-9 gap-1.5 text-[13.5px] no-underline text-muted-foreground")}
              >
                <ChevronDown className={cn("size-3.5 transition-transform", transcriptOpen && "rotate-180")} aria-hidden />
                {t("voice.whatYouSaid").replace("{n}", String(saidCount))}
              </button>
              {transcriptOpen && (
                <ol className="mt-1 space-y-2" data-testid="voice-transcript">
                  {steps.map((s) => {
                    if (s.state === "live") return null;
                    const numbered = s.state !== "note";
                    if (numbered) n++;
                    if (!numbered && !s.said) return null;
                    return (
                      <li key={s.id} className={cn("grid grid-cols-[24px_1fr] gap-x-2.5 text-ui leading-snug", s.state === "undone" && "opacity-45")}>
                        {numbered ? (
                          <span className="mt-0.5 grid size-6 place-items-center rounded-full bg-muted text-[12px] font-extrabold tabular-nums text-foreground">{n}</span>
                        ) : (
                          <span />
                        )}
                        <span className="text-foreground">
                          <span className={cn(s.state === "undone" && "line-through")}>{s.said}</span>
                          {s.state === "writing" && <span className="ml-2 text-small text-muted-foreground">…</span>}
                          {s.state === "undone" && <span className="ml-2 text-small text-muted-foreground">{t("voice.undone")}</span>}
                          {s.state === "note" && s.wrote && <span className="ml-2 text-small font-bold text-accent">{s.wrote}</span>}
                          {several && numbered && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-extrabold text-accent">→ {s.part}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
          {/* Multiple choice: the notes ("Picked B", "Say a letter") are the whole story. */}
          {choices.length > 0 && (
            <ol className="space-y-2">
              {steps.map((s) => (
                <li key={s.id} className="text-ui leading-snug text-foreground">
                  {s.said && (
                    <span>
                      <Mic className="mr-1.5 inline size-3.5 -translate-y-px text-muted-foreground" aria-hidden />
                      {s.said}
                    </span>
                  )}
                  {s.state === "note" && s.wrote && <span className="block text-small font-bold text-accent">{s.wrote}</span>}
                </li>
              ))}
            </ol>
          )}
          <span ref={chainEnd} />
        </div>

        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center">
          <button type="button" onClick={close} className={cn(playLink, "justify-self-start text-[13.5px] font-semibold text-muted-foreground no-underline hover:text-foreground")}>
            {t("voice.cancel")}
          </button>
          {listening || hasDone ? (
            <button
              type="button"
              onClick={() => void stopAndWrite()}
              aria-label={t("voice.stopAndWrite")}
              data-testid="voice-bottom-stop"
              className={cn(
                // Phones only: there it is the one stop/done; on a desktop "Done" sits beside the indicator.
                "grid size-[68px] place-items-center rounded-full text-white transition-transform active:translate-y-0.5 motion-reduce:transition-none sm:hidden",
                listening ? "bg-rose-500 shadow-[0_3px_0_#be123c]" : "bg-accent shadow-[0_3px_0_var(--accent-dim)]",
              )}
            >
              {listening ? <Square className="size-5 fill-current" /> : <Check className="size-7" strokeWidth={3} />}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startListening()}
              aria-label={t("voice.resume")}
              className="grid size-[68px] place-items-center rounded-full bg-accent text-white shadow-[0_3px_0_var(--accent-dim)]"
            >
              <Mic className="size-6" />
            </button>
          )}
          <button
            type="button"
            onClick={() => undo()}
            disabled={!hasDone}
            className={cn(playLink, "col-start-3 justify-self-end text-[13.5px] font-semibold text-muted-foreground no-underline hover:text-foreground disabled:opacity-40")}
          >
            {t("voice.undo")}
          </button>
        </div>
        <p className="mt-1.5 text-center text-small text-muted-foreground">
          {steps.length === 0 || choices.length ? "" : listening ? t("voice.tip") : hasDone ? t("voice.tipPaused") : t("voice.hint")}
        </p>
      </div>
    </div>

    </>
  );
}
