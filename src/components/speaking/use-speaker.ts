"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { speakingApi } from "@/lib/api/speaking";
import { NORMAL_RATE, SLOW_RATE, pickVoice } from "@/lib/speaking";

/**
 * Plays the partner's lines: the browser's own voice for the language when
 * it has one (free and instant), else the server's cached audio (ElevenLabs,
 * made once per line). Either way the line stays on screen, so a failure is
 * never a dead end.
 */
export interface PlayRequest {
  /** Unique per playable thing ("3:line", "3:fix"), for the playing state. */
  key: string;
  text: string;
  /** Where the server finds the line for its audio fallback. */
  lineIndex: number;
  part: "line" | "correction";
  slow?: boolean;
}

function useBrowserVoice(tag: string) {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    const load = () => {
      const voices = synth?.getVoices() ?? [];
      setVoice(pickVoice(voices, tag));
      if (voices.length || !synth) setReady(true);
    };
    const first = setTimeout(load, 0);
    synth?.addEventListener?.("voiceschanged", load);
    // Some browsers never fire voiceschanged when they have no voices at all.
    const t = setTimeout(() => setReady(true), 1200);
    return () => {
      synth?.removeEventListener?.("voiceschanged", load);
      clearTimeout(first);
      clearTimeout(t);
    };
  }, [tag]);
  return { voice, ready };
}

export function useSpeaker(conversationId: string | null, tag: string) {
  const { voice, ready } = useBrowserVoice(tag);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const urls = useRef(new Map<string, string>());
  const audio = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    audio.current?.pause();
    setPlaying(null);
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    async (req: PlayRequest): Promise<boolean> => {
      stop();
      const rate = req.slow ? SLOW_RATE : NORMAL_RATE;
      if (voice && typeof window !== "undefined" && window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(req.text);
        u.voice = voice;
        u.lang = voice.lang || tag;
        u.rate = rate;
        u.onend = () => setPlaying((p) => (p === req.key ? null : p));
        u.onerror = () => setPlaying((p) => (p === req.key ? null : p));
        setPlaying(req.key);
        window.speechSynthesis.speak(u);
        return true;
      }
      if (!conversationId) return false;
      // No voice for this language here: the server's cached audio.
      const cacheKey = `${req.lineIndex}:${req.part}`;
      try {
        let url = urls.current.get(cacheKey);
        if (!url) {
          setLoadingKey(req.key);
          url = (await speakingApi.audio(conversationId, req.lineIndex, req.part)).url;
          urls.current.set(cacheKey, url);
        }
        const a = new Audio(url);
        a.playbackRate = req.slow ? 0.75 : 1;
        a.onended = () => setPlaying((p) => (p === req.key ? null : p));
        audio.current = a;
        setPlaying(req.key);
        await a.play();
        return true;
      } catch {
        setPlaying(null);
        return false;
      } finally {
        setLoadingKey((k) => (k === req.key ? null : k));
      }
    },
    [conversationId, stop, tag, voice],
  );

  return { play, stop, playing, loadingKey, browserVoice: !!voice, voicesReady: ready };
}
