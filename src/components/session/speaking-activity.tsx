"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUp, Keyboard, Languages, Loader2, Mic, RotateCcw, Snail, Square, Volume2 } from "lucide-react";
import { PlayActions, PlayPrimary, playLink } from "@/components/session/play-ui";
import { SpeakingReportView } from "@/components/speaking/speaking-report";
import { useSpeaker } from "@/components/speaking/use-speaker";
import { speakingApi, type SpeakingConversation, type SpeakingLine } from "@/lib/api/speaking";
import { listen, type Listener } from "@/lib/voice-scribe";
import {
  SPEAKING_LANGUAGES,
  cleanReply,
  detectSpeakingSupport,
  joinPhrases,
  replyMode,
  speechTagFor,
  typingNote,
  MAX_REPLY_CHARS,
  type SpeakingLanguage,
  type SpeakingSupport,
} from "@/lib/speaking";
import { cn } from "@/lib/utils";

/**
 * Speaking practice: a short spoken conversation with the cat in the
 * language the subject is learning. The cat speaks first (aloud and as
 * text); the student taps the mic and answers out loud (recognition in the
 * target language), fixes the transcript or types instead; the cat answers
 * in character with at most one small correction. About five replies, then
 * the after-speaking report. Never blocks: no mic means typing.
 */

export interface SpeakingContent {
  language?: string | null;
  level?: string;
  topic?: string;
}

const NO_SUPPORT: SpeakingSupport = { canListen: false, canSpeak: false, ios: false, typeReason: null };
const supportSnapshot = (() => {
  let cached: SpeakingSupport | null = null;
  return () => (cached ??= detectSpeakingSupport(typeof window === "undefined" ? undefined : (window as never)));
})();

function useSpeakingSupport(): SpeakingSupport {
  return useSyncExternalStore(() => () => {}, supportSnapshot, () => NO_SUPPORT);
}

export function SpeakingActivity({
  activityId,
  workspaceId,
  content,
  onComplete,
}: {
  activityId: string;
  workspaceId: string;
  content: SpeakingContent;
  onComplete: () => void;
}) {
  const [convo, setConvo] = useState<SpeakingConversation | null>(null);
  const [phase, setPhase] = useState<"loading" | "pick" | "chat" | "finishing" | "report" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  // Only sets state once the server answers (safe to run from an effect).
  const load = useCallback(
    (opts: { language?: SpeakingLanguage; fresh?: boolean } = {}) =>
      speakingApi.start(activityId, opts).then(
        (c) => {
          setConvo(c);
          setPhase(c.status === "finished" && c.report ? "report" : "chat");
        },
        (e: unknown) => {
          const msg = e instanceof Error ? e.message : "";
          if (/pick the language/i.test(msg)) setPhase("pick");
          else {
            setError(msg || "Couldn't start the conversation.");
            setPhase("error");
          }
        },
      ),
    [activityId],
  );

  const begin = async (opts: { language?: SpeakingLanguage; fresh?: boolean } = {}) => {
    setPhase("loading");
    setError(null);
    await load(opts);
  };

  useEffect(() => {
    void load();
  }, [load]);

  const chooseLanguage = async (code: SpeakingLanguage) => {
    setPicking(false);
    // Remember it for the subject too, so the next session starts in it.
    void speakingApi.setLanguage(workspaceId, code).catch(() => {});
    await begin({ language: code, fresh: true });
  };

  if (phase === "loading") {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-muted-foreground" data-testid="speaking-loading">
        <Image src="/design/cat3-wave.webp" alt="" width={352} height={400} unoptimized className="cat-wiggle h-20 w-auto" />
        <p className="flex items-center gap-2 text-ui font-semibold">
          <Loader2 className="size-4 animate-spin" /> The cat is getting ready to chat…
        </p>
      </div>
    );
  }

  if (phase === "pick" || picking) {
    return (
      <div className="space-y-4">
        <p className="text-small font-semibold text-muted-foreground">Speaking practice</p>
        <p className="text-[22px] font-extrabold leading-tight text-foreground">Which language are you learning?</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {SPEAKING_LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => void chooseLanguage(l.code)}
              className={cn(
                "flex min-h-[56px] items-center gap-2.5 rounded-[20px] bg-muted px-4 text-left text-[15.5px] font-bold text-foreground ring-inset hover:bg-[var(--edge)]",
                convo?.language === l.code && "ring-2 ring-accent",
              )}
            >
              <span className="text-[22px]" aria-hidden>
                {l.flag}
              </span>
              {l.name}
            </button>
          ))}
        </div>
        {picking && (
          <button type="button" className={playLink} onClick={() => setPicking(false)}>
            Keep {convo?.languageName}
          </button>
        )}
      </div>
    );
  }

  if (phase === "error" || !convo) {
    return (
      <div className="space-y-4 py-6 text-center">
        <Image src="/design/cat3-unsure.webp" alt="" width={300} height={300} unoptimized className="mx-auto h-20 w-auto" />
        <p className="text-ui text-muted-foreground">{error}</p>
        <PlayActions className="sm:justify-center">
          <button type="button" className={cn(playLink, "justify-center")} onClick={onComplete}>
            Skip for now
          </button>
          <PlayPrimary onClick={() => void begin()}>Try again</PlayPrimary>
        </PlayActions>
      </div>
    );
  }

  if (phase === "report" && convo.report) {
    return (
      <SpeakingReportView
        conversation={convo}
        actions={
          <PlayActions>
            <button type="button" className={cn(playLink, "justify-center sm:mr-3")} onClick={() => void begin({ language: convo.language, fresh: true })}>
              <RotateCcw className="size-4" /> Practice again
            </button>
            <PlayPrimary onClick={onComplete} data-testid="speaking-continue">
              Continue <ArrowRight className="ml-1.5 size-4" />
            </PlayPrimary>
          </PlayActions>
        }
      />
    );
  }

  return (
    <Conversation
      convo={convo}
      level={content.level}
      onChange={setConvo}
      onChangeLanguage={() => setPicking(true)}
      finishing={phase === "finishing"}
      onFinish={async () => {
        setPhase("finishing");
        try {
          const done = await speakingApi.finish(convo.id);
          setConvo(done);
          setPhase("report");
        } catch {
          setPhase("chat");
        }
      }}
    />
  );
}

function Conversation({
  convo,
  level,
  onChange,
  onChangeLanguage,
  onFinish,
  finishing,
}: {
  convo: SpeakingConversation;
  level?: string;
  onChange: (c: SpeakingConversation) => void;
  onChangeLanguage: () => void;
  onFinish: () => void;
  finishing: boolean;
}) {
  const support = useSpeakingSupport();
  const tag = convo.speechTag || speechTagFor(convo.language);
  const speaker = useSpeaker(convo.id, tag);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [draft, setDraft] = useState("");
  const [interim, setInterim] = useState("");
  const [listening, setListening] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const [micFailed, setMicFailed] = useState(false);
  const [choseTyping, setChoseTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [heardBy, setHeardBy] = useState<"voice" | "typed">("typed");
  const listener = useRef<Listener | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const spokenUpTo = useRef(-1);

  const mode = replyMode(support, { micDenied, micFailed, choseTyping });
  const note = typingNote(support, { micDenied, micFailed });

  // Read each new partner line aloud once (browsers may refuse before a tap; the text is there anyway).
  const lastPartner = useMemo(() => {
    for (let i = convo.lines.length - 1; i >= 0; i--) if (convo.lines[i].role === "partner") return i;
    return -1;
  }, [convo.lines]);
  useEffect(() => {
    if (lastPartner < 0 || lastPartner <= spokenUpTo.current || !speaker.voicesReady) return;
    spokenUpTo.current = lastPartner;
    if (!speaker.browserVoice) return; // server audio waits for a tap (it costs a request)
    void speaker.play({ key: `${lastPartner}:line`, text: convo.lines[lastPartner].text, lineIndex: lastPartner, part: "line" });
  }, [lastPartner, convo.lines, speaker]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [convo.lines.length, sending]);

  useEffect(() => () => listener.current?.stop(), []);

  const startListening = () => {
    speaker.stop();
    setSendError(null);
    const l = listen({
      lang: tag,
      onPhrase: (p) => setDraft((d) => joinPhrases(d, p)),
      onInterim: setInterim,
      onError: (reason) => {
        if (reason === "denied") setMicDenied(true);
        else setMicFailed(true);
        setListening(false);
      },
      onEnd: () => setListening(false),
    });
    if (!l) {
      setMicFailed(true);
      return;
    }
    listener.current = l;
    setHeardBy("voice");
    setListening(true);
  };

  const stopListening = () => {
    listener.current?.stop();
    listener.current = null;
    setDraft((d) => joinPhrases(d, interim));
    setInterim("");
    setListening(false);
  };

  const send = async () => {
    if (listening) stopListening();
    const text = cleanReply(joinPhrases(draft, interim));
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const next = await speakingApi.turn(convo.id, text, heardBy);
      onChange(next);
      setDraft("");
      setInterim("");
      setHeardBy("typed");
    } catch (e) {
      setSendError(e instanceof Error ? e.message : "That didn't send. Try again.");
    } finally {
      setSending(false);
    }
  };

  const toggle = (i: number) =>
    setShown((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const flag = SPEAKING_LANGUAGES.find((l) => l.code === convo.language)?.flag;
  const replyNo = Math.min(convo.studentTurns + 1, convo.maxTurns);
  const pending = sending ? cleanReply(joinPhrases(draft, interim)) : "";

  return (
    <div className="space-y-4" data-testid="speaking-chat">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <p className="text-small font-semibold text-muted-foreground">Speaking practice</p>
          <p className="text-[20px] font-extrabold leading-tight tracking-tight text-foreground sm:text-[22px]">{convo.scenario || convo.topic}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onChangeLanguage}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted px-3 text-[13px] font-bold text-foreground hover:bg-[var(--edge)]"
            aria-label={`Speaking ${convo.languageName}. Change language`}
          >
            <span aria-hidden>{flag}</span> {convo.languageName}
            {(level || convo.level) && <span className="text-muted-foreground">· {level || convo.level}</span>}
            <span className="text-accent">Change</span>
          </button>
        </div>
      </div>

      <div className="space-y-3.5" aria-live="polite">
        {convo.lines.map((line, i) =>
          line.role === "partner" ? (
            <PartnerBubble
              key={i}
              line={line}
              index={i}
              fix={convo.lines[i - 1]?.role === "student" ? convo.lines[i - 1].correction ?? null : null}
              translated={shown.has(i)}
              onTranslate={() => toggle(i)}
              speaker={speaker}
            />
          ) : (
            <StudentBubble key={i} line={line} />
          ),
        )}
        {sending && (
          <>
            {pending && <StudentBubble line={{ role: "student", text: pending }} />}
            <div className="flex items-end gap-2.5">
              <CatAvatar />
              <div className="flex h-11 items-center gap-1 rounded-[20px] rounded-bl-md bg-muted px-4" aria-label="The cat is answering">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="size-2 animate-bounce rounded-full bg-faint motion-reduce:animate-none" style={{ animationDelay: `${d * 0.15}s` }} />
                ))}
              </div>
            </div>
          </>
        )}
        <div ref={endRef} />
      </div>

      {convo.done ? (
        <PlayActions className="pt-2">
          <PlayPrimary onClick={onFinish} disabled={finishing} data-testid="speaking-finish">
            {finishing ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            See your report
          </PlayPrimary>
        </PlayActions>
      ) : (
        <div className="rounded-[24px] bg-card pt-1">
          <p className="mb-2 text-center text-caption font-semibold text-faint">
            Reply {replyNo} of {convo.maxTurns}
          </p>

          {mode === "voice" ? (
            <div className="flex flex-col items-center gap-3">
              {(draft || interim || listening) && (
                <div className="w-full">
                  <textarea
                    value={listening ? joinPhrases(draft, interim) : draft}
                    onChange={(e) => {
                      setDraft(e.target.value.slice(0, MAX_REPLY_CHARS));
                    }}
                    readOnly={listening}
                    rows={2}
                    aria-label="What you said (you can fix it)"
                    placeholder={listening ? "Listening…" : ""}
                    data-voice-ignore
                    className="w-full resize-none rounded-[20px] bg-muted px-4 py-3 text-[17px] leading-relaxed text-foreground focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                  {!listening && draft && <p className="mt-1 px-1 text-caption text-faint">Heard it wrong? Fix it before you send.</p>}
                </div>
              )}
              <div className="flex items-center gap-4">
                {draft && !listening && (
                  <button type="button" onClick={() => setDraft("")} className="grid size-12 place-items-center rounded-full bg-muted text-foreground hover:bg-[var(--edge)]" aria-label="Clear and say it again">
                    <RotateCcw className="size-5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={listening ? stopListening : startListening}
                  disabled={sending}
                  data-testid="speaking-mic"
                  aria-pressed={listening}
                  aria-label={listening ? "Stop listening" : "Tap to talk"}
                  className={cn(
                    "relative grid size-[76px] touch-manipulation place-items-center rounded-full text-white shadow-[0_6px_0_var(--accent-edge)] transition-[transform,background-color,box-shadow] active:translate-y-[3px] active:shadow-[0_3px_0_var(--accent-edge)] disabled:opacity-50 motion-reduce:transition-none",
                    listening ? "bg-rose-500 shadow-[0_6px_0_#be123c]" : "bg-accent",
                  )}
                >
                  {listening && <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/40 motion-reduce:animate-none" aria-hidden />}
                  {listening ? <Square className="relative size-7 fill-current" /> : <Mic className="size-8" strokeWidth={2.4} />}
                </button>
                {draft && !listening && (
                  <button
                    type="button"
                    onClick={() => void send()}
                    disabled={sending}
                    data-testid="speaking-send"
                    className="grid size-12 place-items-center rounded-full bg-foreground text-white disabled:opacity-50"
                    aria-label="Send"
                  >
                    {sending ? <Loader2 className="size-5 animate-spin" /> : <ArrowUp className="size-5" strokeWidth={2.6} />}
                  </button>
                )}
              </div>
              <p className="text-small font-semibold text-muted-foreground">{listening ? "Listening… tap to stop" : draft ? "Send it, or tap the mic to add more" : `Tap and answer in ${convo.languageName}`}</p>
              <button type="button" onClick={() => setChoseTyping(true)} className={cn(playLink, "min-h-9 text-[13.5px]")} data-testid="speaking-type-instead">
                <Keyboard className="size-4" /> Type instead
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {note && (
                <p className="rounded-[14px] bg-muted px-3.5 py-2.5 text-small text-muted-foreground" data-testid="speaking-typing-note">
                  {note}
                </p>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.slice(0, MAX_REPLY_CHARS))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  rows={2}
                  placeholder={`Reply in ${convo.languageName}…`}
                  aria-label="Your reply"
                  data-testid="speaking-input"
                  data-voice-ignore
                  className="min-h-[56px] flex-1 resize-none rounded-[20px] bg-muted px-4 py-3 text-[17px] leading-relaxed text-foreground placeholder:text-faint focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent"
                />
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={!draft.trim() || sending}
                  className="mb-1 grid size-12 shrink-0 place-items-center rounded-full bg-accent text-white disabled:opacity-40"
                  aria-label="Send"
                  data-testid="speaking-send"
                >
                  {sending ? <Loader2 className="size-5 animate-spin" /> : <ArrowUp className="size-5" strokeWidth={2.6} />}
                </button>
              </div>
              {support.canListen && !micDenied && !micFailed && (
                <button type="button" onClick={() => setChoseTyping(false)} className={cn(playLink, "min-h-9 text-[13.5px]")}>
                  <Mic className="size-4" /> Use the mic
                </button>
              )}
            </div>
          )}
          {sendError && <p className="mt-2 text-center text-small font-semibold text-rose-600">{sendError}</p>}
        </div>
      )}
    </div>
  );
}

function CatAvatar() {
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--accent-tint)]">
      <Image src="/design/cat3-happy.webp" alt="" width={300} height={300} unoptimized className="h-9 w-auto translate-y-0.5" />
    </span>
  );
}

function PartnerBubble({
  line,
  index,
  fix,
  translated,
  onTranslate,
  speaker,
}: {
  line: SpeakingLine;
  index: number;
  fix: SpeakingLine["correction"];
  translated: boolean;
  onTranslate: () => void;
  speaker: ReturnType<typeof useSpeaker>;
}) {
  const key = `${index}:line`;
  const slowKey = `${index}:slow`;
  const fixKey = `${index}:fix`;
  const pill = "inline-flex min-h-8 touch-manipulation items-center gap-1 rounded-full px-2.5 text-[12.5px] font-bold transition-colors";
  return (
    <div className="flex max-w-[92%] items-start gap-2.5 sm:max-w-[80%]" data-testid="partner-line">
      <CatAvatar />
      <div className="min-w-0">
        <div className="rounded-[20px] rounded-tl-md bg-muted px-4 py-3">
          <p lang={line.romanization ? "zh" : undefined} className="text-[17px] font-semibold leading-snug text-foreground">
            {line.text}
          </p>
          {line.romanization && <p className="mt-0.5 text-small text-muted-foreground">{line.romanization}</p>}
          {translated && line.translation && <p className="mt-1.5 border-t border-[var(--edge)] pt-1.5 text-small italic text-muted-foreground">{line.translation}</p>}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => void speaker.play({ key, text: line.text, lineIndex: index, part: "line" })}
            className={cn(pill, speaker.playing === key ? "bg-accent text-white" : "text-foreground hover:bg-muted")}
          >
            {speaker.loadingKey === key ? <Loader2 className="size-3.5 animate-spin" /> : <Volume2 className="size-3.5" />} Hear it
          </button>
          <button
            type="button"
            onClick={() => void speaker.play({ key: slowKey, text: line.text, lineIndex: index, part: "line", slow: true })}
            className={cn(pill, speaker.playing === slowKey ? "bg-accent text-white" : "text-foreground hover:bg-muted")}
          >
            <Snail className="size-3.5" /> Slower
          </button>
          {line.translation && (
            <button type="button" onClick={onTranslate} aria-pressed={translated} className={cn(pill, translated ? "bg-[var(--accent-tint)] text-accent" : "text-foreground hover:bg-muted")}>
              <Languages className="size-3.5" /> {translated ? "Hide English" : "Translate"}
            </button>
          )}
        </div>
        {fix && (
          <div className="mt-1.5 flex items-start gap-2 rounded-[14px] bg-amber-50 px-3 py-2 text-[13.5px] leading-snug text-amber-950 ring-1 ring-inset ring-amber-200/70" data-testid="speaking-fix">
            <span className="min-w-0 flex-1">
              <span className="font-bold">Small fix:</span> <em className="font-semibold not-italic underline decoration-amber-400 decoration-2 underline-offset-2">{fix.right}</em>, not <em>{fix.wrong}</em>
              {fix.note && <span className="text-amber-900/80"> · {fix.note}</span>}
            </span>
            <button
              type="button"
              aria-label="Hear the fix"
              onClick={() => void speaker.play({ key: fixKey, text: fix.correctedSentence || fix.right, lineIndex: index - 1, part: "correction" })}
              className={cn("grid size-7 shrink-0 place-items-center rounded-full", speaker.playing === fixKey ? "bg-amber-500 text-white" : "bg-white/70 text-amber-900 hover:bg-white")}
            >
              <Volume2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function StudentBubble({ line }: { line: Pick<SpeakingLine, "role" | "text" | "input"> }) {
  return (
    <div className="flex justify-end" data-testid="student-line">
      <div className="max-w-[85%] rounded-[20px] rounded-tr-md bg-accent px-4 py-3 text-[17px] font-semibold leading-snug text-white sm:max-w-[75%]">
        {line.text}
        {line.input === "voice" && <Mic className="ml-1.5 inline size-3.5 opacity-70" aria-label="said out loud" />}
      </div>
    </div>
  );
}
