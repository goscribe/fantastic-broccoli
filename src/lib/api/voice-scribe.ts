import { rpc } from "./study-session";
import type { ScribeReply, VoiceTarget } from "@/lib/voice-scribe";

/**
 * One spoken phrase → what to write, by the server's `voiceScribe` router
 * (newer than the published @goscribe/server types, hence rpc).
 */
export function interpretSpeech(input: {
  transcript: string;
  target: VoiceTarget;
  question?: string;
  written?: string;
  parts?: Array<{ label: string; prompt: string }>;
  currentPart?: string;
}): Promise<ScribeReply> {
  return rpc<ScribeReply>("voiceScribe.interpret", "mutation", input);
}

/** What the server sends back for the whole utterance so far. */
export interface ComposeReply {
  text: string;
  kind: "math" | "prose";
  /** True when the server could not compose or its check failed: write the phrase-by-phrase lines. */
  fallback: boolean;
  reason?: string;
}

/**
 * Everything said so far for one part → one contextual answer, by the
 * server's `voiceScribe.compose` (newer than the published types, hence rpc).
 * `question` is the stem and the part's prompt: context only.
 */
export function composeAnswer(input: { phrases: string[]; question?: string }): Promise<ComposeReply> {
  return rpc<ComposeReply>("voiceScribe.compose", "mutation", input);
}
