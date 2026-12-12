"use client";

import { rpc } from "./study-session";

/**
 * Client for the server's `anon` router (goscribe/server src/routers/anon.ts):
 * a Quick 5 with no account, tied to this browser by an httpOnly signed
 * cookie, then claimed into the account at signup. Only the notes page's
 * Quick 5 (`startNotes`) is used here. Contracts mirror the router by hand
 * (the published @goscribe/server types predate it).
 */

export interface AnonQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  /** Notes Quick 5s carry the worked explanation (it is on the public page anyway). */
  explanation?: string;
  difficulty?: "easy" | "medium" | "hard";
}

export interface AnonStarted {
  attemptId: string;
  title: string;
  questions: AnonQuestion[];
  triesLeft: number;
}

export interface AnonAttempt {
  id: string;
  title: string;
  source: string;
  questions: AnonQuestion[];
  answers: (number | null)[];
  correct: number | null;
  total: number;
  finished: boolean;
  expiresAt: string | Date;
  claimed: { workspaceId: string; sessionId: string } | null;
  courseId?: string | null;
  topicId?: string | null;
}

export const anonApi = {
  startNotes: (input: { courseId: string; topicId: string; level?: "SL" | "HL"; locale?: string }) =>
    rpc<AnonStarted>("anon.startNotes", "mutation", input),
  get: (attemptId: string) => rpc<AnonAttempt>("anon.get", "query", { attemptId }),
  submit: (attemptId: string, answers: (number | null)[], finished: boolean) =>
    rpc<{ correct: number; total: number; finished: boolean }>("anon.submit", "mutation", { attemptId, answers, finished }),
  claim: (attemptId: string) => rpc<{ workspaceId: string; sessionId: string }>("anon.claim", "mutation", { attemptId }),
};
