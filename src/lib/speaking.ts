/**
 * Speaking practice in the browser: what this device can do (listen in the
 * target language, speak it), the voice to speak with, and how the partner's
 * lines are played. Recognition reuses the voice scribe's `listen`
 * (src/lib/voice-scribe.ts) with the target language's tag.
 *
 * Never blocks the activity: no recognition (iOS Safari before 14.5,
 * Firefox, a denied microphone) means typing, with a clear note; no voice
 * for the language means the server's cached audio, and if that fails the
 * line is still on screen.
 */

export type SpeakingLanguage = "es" | "fr" | "de" | "it" | "zh" | "pt";

export const SPEAKING_LANGUAGES: Array<{ code: SpeakingLanguage; name: string; tag: string; flag: string }> = [
  { code: "es", name: "Spanish", tag: "es-ES", flag: "🇪🇸" },
  { code: "fr", name: "French", tag: "fr-FR", flag: "🇫🇷" },
  { code: "de", name: "German", tag: "de-DE", flag: "🇩🇪" },
  { code: "it", name: "Italian", tag: "it-IT", flag: "🇮🇹" },
  { code: "zh", name: "Chinese (Mandarin)", tag: "zh-CN", flag: "🇨🇳" },
  { code: "pt", name: "Portuguese", tag: "pt-PT", flag: "🇵🇹" },
];

export function speechTagFor(code: string): string {
  return SPEAKING_LANGUAGES.find((l) => l.code === code)?.tag ?? code;
}

/** Normal and "Slower" speaking rates (browser speech and server audio alike). */
export const NORMAL_RATE = 0.95;
export const SLOW_RATE = 0.7;

/* ------------------------------ support ------------------------------ */

export interface SpeakingSupport {
  /** Speech recognition exists in this browser. */
  canListen: boolean;
  /** speechSynthesis exists (voices may still be missing for a language). */
  canSpeak: boolean;
  /** iPhone / iPad (all iOS browsers are Safari underneath). */
  ios: boolean;
  /** Why typing is the way in, for the note under the composer; null when the mic works. */
  typeReason: "unsupported" | "ios" | null;
}

interface WindowLike {
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
  speechSynthesis?: unknown;
  navigator?: { userAgent?: string; platform?: string; maxTouchPoints?: number };
}

/** What this browser can do. Pure over a window-like object, so it is testable. */
export function detectSpeakingSupport(w: WindowLike | undefined): SpeakingSupport {
  if (!w) return { canListen: false, canSpeak: false, ios: false, typeReason: "unsupported" };
  const ua = w.navigator?.userAgent ?? "";
  // iPadOS reports itself as a Mac; touch points give it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (w.navigator?.maxTouchPoints ?? 0) > 1);
  const canListen = typeof (w.SpeechRecognition ?? w.webkitSpeechRecognition) === "function";
  const canSpeak = !!w.speechSynthesis;
  return { canListen, canSpeak, ios, typeReason: canListen ? null : ios ? "ios" : "unsupported" };
}

/**
 * How the student replies right now: the mic, or typing (no recognition,
 * the microphone was refused, recognition kept failing, or they chose to).
 */
export function replyMode(support: SpeakingSupport, opts: { micDenied?: boolean; micFailed?: boolean; choseTyping?: boolean }): "voice" | "type" {
  if (!support.canListen || opts.micDenied || opts.micFailed || opts.choseTyping) return "type";
  return "voice";
}

/** The sentence under the composer when typing is the only way. */
export function typingNote(support: SpeakingSupport, opts: { micDenied?: boolean; micFailed?: boolean }): string | null {
  if (opts.micDenied) return "Microphone access is off, so type your reply. You can turn it on in your browser's site settings.";
  if (opts.micFailed) return "Speech recognition stopped working, so type your reply instead.";
  if (support.typeReason === "ios") return "Speaking isn't available in this browser on iPhone or iPad yet, so type your reply. Say it out loud as you type!";
  if (support.typeReason === "unsupported") return "This browser can't listen yet (Chrome, Edge and Safari can), so type your reply. Say it out loud as you type!";
  return null;
}

/* ------------------------------- voices ------------------------------- */

export interface VoiceLike {
  lang: string;
  name: string;
  localService?: boolean;
  default?: boolean;
}

/**
 * The best browser voice for a language: the exact tag ("es-ES"), else any
 * voice of the language ("es-MX"), natural/neural voices first, then local
 * ones. Null when the browser has none: the server voice is used instead.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], tag: string): V | null {
  const norm = (s: string) => s.toLowerCase().replace("_", "-");
  const want = norm(tag);
  const base = want.split("-")[0];
  // Chinese: Mandarin voices only (zh-HK is Cantonese).
  const ok = (v: V) => {
    const l = norm(v.lang);
    if (base === "zh") return l === "zh-cn" || l === "zh-tw" || l === "cmn-cn" || l.startsWith("cmn") || l === "zh";
    return l === want || l.split("-")[0] === base;
  };
  const candidates = voices.filter(ok);
  if (!candidates.length) return null;
  const score = (v: V) =>
    (norm(v.lang) === want ? 4 : 0) + (/natural|neural|premium|enhanced|google/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);
  return [...candidates].sort((a, b) => score(b) - score(a))[0];
}

/* ------------------------------ transcript ------------------------------ */

/** Join what recognition heard into one editable reply. */
export function joinPhrases(existing: string, phrase: string): string {
  const p = phrase.trim();
  if (!p) return existing;
  if (!existing.trim()) return p.charAt(0).toUpperCase() + p.slice(1);
  return `${existing.replace(/\s+$/, "")} ${p}`;
}

export const MAX_REPLY_CHARS = 300;

/** A reply ready to send: trimmed, single-spaced, within the limit. */
export function cleanReply(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_REPLY_CHARS);
}
