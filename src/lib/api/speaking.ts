import { rpc } from "./study-session";
import type { SpeakingLanguage } from "@/lib/speaking";

/**
 * Typed client for the server's `speaking` router (goscribe/server, newer
 * than the published @goscribe/server types). Mirrors
 * src/services/speaking/speaking.service.ts and src/lib/speaking/report.ts.
 */

export interface SpeakingCorrection {
  wrong: string;
  right: string;
  correctedSentence: string;
  note: string;
}

export interface SpeakingLine {
  role: "partner" | "student";
  text: string;
  translation?: string;
  romanization?: string;
  correction?: SpeakingCorrection | null;
  englishSwitch?: boolean;
  structures?: string[];
  input?: "voice" | "typed";
}

export interface SpeakingReport {
  replies: number;
  fixes: number;
  summaryLine: string;
  wentWell: string[];
  corrections: SpeakingCorrection[];
  wordsUsed: string[];
  wordsToTry: string[];
  ownWords: string[];
  structures: string[];
  fluency: { fullSentences: number; shortAnswers: number; singleWords: number; englishSwitches: number; note: string };
  suggestion: string;
}

export interface SpeakingConversation {
  id: string;
  activityId: string;
  sessionId: string;
  workspaceId: string;
  language: SpeakingLanguage;
  languageName: string;
  speechTag: string;
  level: string;
  topic: string;
  scenario: string | null;
  targetWords: string[];
  lines: SpeakingLine[];
  studentTurns: number;
  maxTurns: number;
  done: boolean;
  status: "active" | "finished";
  report: SpeakingReport | null;
  createdAt: Date;
}

export interface SpeakingHistoryItem {
  id: string;
  sessionId: string;
  activityId: string;
  language: string;
  languageName: string;
  title: string;
  summaryLine: string;
  createdAt: Date;
}

export interface SpeakingSubject {
  isLanguageSubject: boolean;
  language: string | null;
  languageName: string | null;
  speakable: boolean;
  level: string | null;
  confidence: "high" | "medium" | "low";
  source: string;
  options: Array<{ code: SpeakingLanguage; name: string }>;
  history: SpeakingHistoryItem[];
}

export const speakingApi = {
  subject: (workspaceId: string) => rpc<SpeakingSubject>("speaking.subject", "query", { workspaceId }),
  setLanguage: (workspaceId: string, language: string | null) =>
    rpc<{ language: string | null }>("speaking.setLanguage", "mutation", { workspaceId, language }),
  start: (activityId: string, opts: { language?: SpeakingLanguage; fresh?: boolean } = {}) =>
    rpc<SpeakingConversation>("speaking.start", "mutation", { activityId, ...opts }),
  turn: (conversationId: string, text: string, input: "voice" | "typed") =>
    rpc<SpeakingConversation>("speaking.turn", "mutation", { conversationId, text, input }),
  finish: (conversationId: string) => rpc<SpeakingConversation>("speaking.finish", "mutation", { conversationId }),
  get: (conversationId: string) => rpc<SpeakingConversation>("speaking.get", "query", { conversationId }),
  audio: (conversationId: string, lineIndex: number, part: "line" | "correction" = "line") =>
    rpc<{ url: string }>("speaking.audio", "mutation", { conversationId, lineIndex, part }),
};
