import superjson from "superjson";
import { surfaceRefusal } from "./refusals";
import { apiUrl } from "./config";
import { normalizeActivityContent } from "./activity-content";
import type { MaterialPrimer } from "@/lib/start-check";
import type { CodingAnswer, CodingStartOptions } from "@/lib/start-step";
import type {
  ActivityStatus,
  ActivityType,
  ExamBoard,
  PlanGenerationSnapshot,
  SessionActivity,
  SessionDepth,
  StudySession,
  ReadingFigure,
} from "@/types";

/**
 * Typed client for the server's `studySession` tRPC router (goscribe/server#5).
 *
 * The router is newer than the published @goscribe/server package, so its
 * types can't be inferred yet — the contracts below mirror the router's zod
 * schemas and Prisma models 1:1. Once a server version including the router
 * is published, replace this with the inferred client in trpc-client.ts.
 */

// ---------- wire types (server enums are SCREAMING_SNAKE) ----------

export type ApiSessionDepth = "LIGHT" | "MODERATE" | "DEEP";
export type ApiSessionStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "FAILED";
export type ApiActivityStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "SKIPPED";
export type ApiActivityType =
  | "MCQ"
  | "COMPREHENSION_CHECK"
  | "FLASHCARD_REVIEW"
  | "READING"
  | "WORKSHEET"
  | "INTERACTIVE"
  | "VOCAB_RECALL"
  | "CLOZE"
  | "EXPLAIN_ALOUD"
  | "SPEAKING";

export interface ApiPartMarking {
  marking: {
    points: Array<{
      point: number;
      requirements: string;
      achievedPoints: number;
      feedback: string;
      /** Long-answer marking only. */
      quote?: string;
      /** Marking evidence (optional; a newer server and marker): see MarkedPoint. */
      awarded?: boolean;
      evidence?: string | null;
      missing?: string | null;
    }>;
    totalPoints: number;
    summary?: string;
  };
  achievedPoints: number;
  totalPoints: number;
  correct: boolean;
  /** Set when the part was a long-answer question. */
  longAnswer?: boolean;
  summary?: string;
  /** A figure in the answer could not be seen, so it was marked on the text. */
  figureNote?: string;
  /** Timed writing: a few specific corrections. */
  corrections?: Array<{ original: string; corrected: string; note: string }>;
  /** Conjugation tables: the mark for each cell. */
  cells?: Array<{ pronoun: string; given: string; expected: string; verdict: "exact" | "accent" | "wrong" | "skipped"; note: string }>;
  /** Language answers right but for an accent. */
  note?: string;
  /** Coding parts: how it was marked, and per test, output line or trace cell. */
  code?: {
    gradedBy: "tests" | "reasoning" | "exact" | "simulator";
    tests?: { passed: boolean }[];
    /** LMC: each check run in the simulator. */
    checks?: { passed: boolean; got: number[]; error?: string }[];
    lines?: boolean[];
    expectedOutput?: string;
    cells?: ("right" | "wrong" | "empty")[][];
  };
  /** Coding parts: why the right answer is right. */
  explanation?: string;
}

/** A subject's coding choices (studySession.codingSettings). */
export interface ApiCodingSettings {
  /** The subject has programming in it (else coding is never offered). */
  relevant: boolean;
  proportion: "none" | "little" | "half" | "mostly" | null;
  language: "python" | "java" | "pseudocode" | null;
  difficulty: "easier" | "exam" | "harder" | null;
  languageOptions: ("python" | "java" | "pseudocode")[];
  why: "course" | "title" | "family" | "material";
}

/** How a timed piece went against its timer (studySession.markWorksheetAnswer `timing`). */
export interface ApiWritingTiming {
  limitSeconds?: number;
  elapsedSeconds?: number;
  finishedOnTime?: boolean;
}

/** A marked piece of writing kept as a deliverable (studySession.writtenPieces). */
export interface ApiWrittenPiece {
  activityId: string;
  sessionId: string;
  title: string;
  kind: "writing" | "long_answer";
  language?: string;
  prompt: string;
  answer: string;
  achieved: number;
  total: number;
  summary: string;
  corrections: Array<{ original: string; corrected: string; note: string }>;
  points: Array<{ requirements: string; point: number; achievedPoints: number; feedback?: string }>;
  timing?: ApiWritingTiming;
  submittedAt: string;
  wordCount: number;
}

export interface ApiSessionActivity {
  id: string;
  sessionId: string;
  type: ApiActivityType;
  title: string;
  description: string | null;
  content: Record<string, unknown>;
  order: number;
  status: ApiActivityStatus;
  estimatedMinutes: number;
  timeSpentSeconds: number | null;
  /** `optional`: the server's end-of-session review, never required. */
  meta?: { draft?: Record<string, unknown>; optional?: boolean } | null;
  highlights?: ApiReadingHighlight[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ApiReadingHighlight {
  id: string;
  activityId: string;
  text: string;
  color: string;
  note: string | null;
  paragraph: number;
  startChar: number;
  endChar: number;
  createdAt: Date;
}

export interface ApiSessionComment {
  id: string;
  sessionId: string;
  content: string;
  createdAt: Date;
}

export interface ApiStudySession {
  id: string;
  workspaceId: string;
  userId: string;
  title: string;
  description: string | null;
  depth: ApiSessionDepth;
  durationMinutes: number;
  status: ApiSessionStatus;
  progress: number;
  generating?: boolean;
  generationProgress?: PlanGenerationSnapshot | null;
  quickStart?: boolean;
  /** Built from the learner's mistakes ("Practice my mistakes"). */
  mistakesPractice?: boolean;
  /** Made by Scribe for the learner (e.g. a mistakes review), not started by them. */
  autoCreated?: boolean;
  /** Start check: the learner's own 0-10 confidence, asked before this session (older servers omit it). */
  confidenceBefore?: number | null;
  /**
   * No rating was given and the student's history on the topic is weak (last Quick 5 there, or its mastery,
   * under 40%): open on the notes before the questions. Sent by `studySession.get`; older servers omit it.
   */
  notesFirst?: boolean;
  /** Catalog topics the session is on: "<courseId>:<topicId>[,<topicId>…]". */
  courseTopic?: string | null;
  /** Start check: the paper the session practises (a server paper id, e.g. "ib-math-p1"); null = mix. */
  paperFocus?: string | null;
  /** "study" = "Just study the topic": readings only, no practice questions. Null/absent: the usual session. */
  mode?: string | null;
  subject?: string | null;
  examBoard: ExamBoard | null;
  syllabus: string | null;
  topics: string | null;
  startDate: Date;
  endDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  activities: ApiSessionActivity[];
  comments: ApiSessionComment[];
}

export interface ApiPaperSize {
  minutes: number;
  marks: number;
  questions: number;
}

export interface ApiPaperOptions {
  board: string | null;
  detectedBoard: string | null;
  family: string;
  papers: Array<{ id: string; name: string; blurb: string; calculator: boolean | null; full: ApiPaperSize; short: ApiPaperSize }>;
}

export interface CreateStudySessionInput {
  workspaceId: string;
  title: string;
  description?: string;
  depth?: ApiSessionDepth;
  durationMinutes?: number;
  examBoard?: ExamBoard;
  syllabus?: string;
  topics?: string;
  subject?: string;
  endDate?: Date;
  /** Quick 5: one easy 5-question quiz from the material instead of a full plan. */
  quickStart?: boolean;
  /** "Just study the topic": readings with their figures, no practice questions (never a Quick 5). */
  mode?: "study";
  /** What the learner answered on the start step, when it was shown. */
  startCheck?: StartCheckAnswers;
  /** A finished Quick 5's follow-on (lib/follow-on.ts): the server plans it from that Quick 5. Send with `quickStart: false`. */
  followOn?: { sessionId: string };
}

/** A paper to study for, in the board's own words ("Paper 1", "Multiple choice, then data-based questions"). */
export interface PaperChoice {
  id: string;
  name: string;
  blurb: string;
}

/** What to ask before a start (server src/services/session/start-check.service.ts). */
export interface StartCheckOptions {
  askConfidence: boolean;
  /** Catalog topics with no fresh rating (empty for a subject's own material). */
  askTopicIds: string[];
  /** Papers to choose between; empty = offer the focus note instead. */
  papers: PaperChoice[];
  /** The paper chosen last time; null = mix. */
  paperId: string | null;
  /** They answered the paper question for this course before ("Mix" counts). Older servers omit it. */
  paperChosen?: boolean;
  /** A subject with programming: the coding questions (server src/lib/coding/preference.ts). Absent otherwise. */
  coding?: CodingStartOptions;
}

export interface StartCheckAnswers {
  confidence?: number;
  confidenceTopicIds?: string[];
  /** Sent when the paper choice was shown: an id, or null for "Mix". */
  paperId?: string | null;
  focusNote?: string;
  /** Sent when the coding questions were shown; remembered for the subject. */
  coding?: CodingAnswer;
}

export interface AddActivityInput {
  type: ApiActivityType;
  title: string;
  description?: string;
  content: Record<string, unknown>;
  order: number;
  estimatedMinutes: number;
}

// ---------- transport (tRPC HTTP protocol + superjson) ----------

interface TrpcEnvelope {
  result?: { data: { json: unknown; meta?: unknown } };
  // Error payload may be superjson-wrapped ({ json: { message } }) or plain.
  error?: {
    message?: string;
    data?: { code?: string };
    json?: { message?: string; data?: { code?: string } };
  };
}

export async function rpc<T>(
  path: string,
  kind: "query" | "mutation",
  input: unknown,
): Promise<T> {
  const serialized = superjson.serialize(input);
  const base = `${apiUrl}/trpc/${path}`;
  const res =
    kind === "query"
      ? await fetch(`${base}?input=${encodeURIComponent(JSON.stringify(serialized))}`, {
          credentials: "include",
        })
      : await fetch(base, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(serialized),
        });

  const body = (await res.json()) as TrpcEnvelope;
  if (!res.ok || body.error || !body.result) {
    const message =
      body.error?.json?.message ??
      body.error?.message ??
      `${path} failed (${res.status})`;
    if (kind === "mutation") {
      surfaceRefusal(
        path,
        message,
        body.error?.json?.data?.code ?? body.error?.data?.code,
      );
    }
    throw new Error(message);
  }
  return superjson.deserialize(
    body.result.data as Parameters<typeof superjson.deserialize>[0],
  ) as T;
}

export interface ApiSessionDebrief {
  headline: string;
  summary: string;
  sections: {
    heading: string;
    /** "good" = what went well, "improve" = what to work on. */
    tone?: "good" | "improve";
    body?: string;
    bullets?: { text: string; detail?: string }[];
  }[];
}

export interface ApiSessionStats {
  activitiesDone: number;
  activitiesTotal: number;
  answered: number;
  correct: number;
  /** 0-1, null when no questions were answered. */
  accuracy: number | null;
  minutes: number;
  points: number;
  /** Up to 3 topics this session moved (mastery 0–1; before null = first practised here). */
  mastery?: Array<{ topic: string; label: string; before: number | null; after: number; delta: number | null }>;
  /** The subject's weakest not-yet-secure topic, for "Next: <topic>". */
  weakest?: { topic: string; label: string; mastery: number } | null;
  /** Mistakes from this session still to fix. */
  mistakes?: number;
}

export interface ApiWarmupQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string | null;
  unseen: boolean;
  figures?: ReadingFigure[];
}

// ---------- procedures ----------

export const studySessionApi = {
  list: (workspaceId: string) =>
    rpc<ApiStudySession[]>("studySession.list", "query", { workspaceId }),

  get: (id: string) => rpc<ApiStudySession>("studySession.get", "query", { id }),

  create: (input: CreateStudySessionInput) =>
    rpc<ApiStudySession>("studySession.create", "mutation", input),

  /**
   * Pregenerate (server session-pregen.ts): a Quick 5 written at the start
   * step's defaults while it is answered; the start's `create` claims it.
   * Null when nothing was pregenerated. Older servers: the call fails, and
   * callers treat that as null.
   */
  pregenerate: (input: Omit<CreateStudySessionInput, "startCheck">) =>
    rpc<{ sessionId: string; reused: boolean } | null>("studySession.pregenerate", "mutation", input),

  /**
   * A Quick 5's follow-on (server session-pregen.ts): written while the Quick 5
   * is answered, hidden and uncharged until "Keep going" starts it. Asked
   * again, it says whether it is written yet. Null when nothing is
   * pregenerated; older servers fail the call, and callers treat that as null.
   */
  pregenerateFollowOn: (sessionId: string) =>
    rpc<{ sessionId: string; reused: boolean; ready: boolean } | null>("studySession.pregenerateFollowOn", "mutation", { sessionId }),

  getStats: (id: string) =>
    rpc<ApiSessionStats>("studySession.getStats", "query", { id }),

  /** Before a session in a subject: whether to ask for a confidence, and the papers to choose between. */
  startCheck: (workspaceId: string) =>
    rpc<StartCheckOptions>("studySession.startCheck", "query", { workspaceId }),

  /** The notes-first screen for a session on the learner's own material. */
  getPrimer: (id: string) => rpc<MaterialPrimer>("studySession.getPrimer", "query", { id }),

  /** Practice papers this subject can take, in its board's format. */
  paperOptions: (input: { workspaceId: string; board?: string }) =>
    rpc<ApiPaperOptions>("studySession.paperOptions", "query", input),

  /** Starts a practice paper (a session generated as one paper). */
  createPaper: (input: { workspaceId: string; paperId: string; length: "full" | "short"; topics?: string }) =>
    rpc<ApiStudySession>("studySession.createPaper", "mutation", input),
  getDebrief: (id: string) =>
    rpc<ApiSessionDebrief>("studySession.getDebrief", "query", { id }),

  getWarmupQuiz: (workspaceId: string) =>
    rpc<ApiWarmupQuestion[]>("studySession.getWarmupQuiz", "query", {
      workspaceId,
    }),

  updateStatus: (id: string, status: ApiSessionStatus) =>
    rpc<ApiStudySession>("studySession.updateStatus", "mutation", { id, status }),

  remove: (id: string) =>
    rpc<ApiStudySession>("studySession.remove", "mutation", { id }),

  retryGeneration: (id: string) =>
    rpc<ApiStudySession>("studySession.retryGeneration", "mutation", { id }),

  addComment: (sessionId: string, content: string) =>
    rpc<ApiSessionComment>("studySession.addComment", "mutation", {
      sessionId,
      content,
    }),

  removeComment: (commentId: string) =>
    rpc<ApiSessionComment>("studySession.removeComment", "mutation", {
      commentId,
    }),

  updateActivityStatus: (
    activityId: string,
    status: ApiActivityStatus,
    timeSpentSeconds?: number,
  ) =>
    rpc<ApiSessionActivity>("studySession.updateActivityStatus", "mutation", {
      activityId,
      status,
      timeSpentSeconds,
    }),

  saveActivityDraft: (activityId: string, draft: Record<string, unknown>) =>
    rpc<ApiSessionActivity>("studySession.saveActivityDraft", "mutation", {
      activityId,
      draft,
    }),

  markWorksheetAnswer: (input: {
    activityId: string;
    stepIndex: number;
    partIndex: number;
    answer: string;
    answerImage?: string;
    /** Answers to the question's earlier parts: a later part is marked error carried forward. */
    earlier?: { partIndex: number; answer: string }[];
    /** Timed writing: how it went against the timer. */
    timing?: ApiWritingTiming;
    /** Coding (Python): the student's code run in their browser against the question's tests. */
    codeRun?: { results: { passed: boolean; got?: string; error?: string }[] };
    /** "Recover your last mark": a second go at a marked answer; the first try stays on record. */
    recovery?: { attempt: number; before?: number };
  }) =>
    rpc<ApiPartMarking>("studySession.markWorksheetAnswer", "mutation", input),

  /** A subject's coding choices: how much of a session is coding, the language, how hard. */
  codingSettings: (workspaceId: string) => rpc<ApiCodingSettings>("studySession.codingSettings", "query", { workspaceId }),

  setCodingPreference: (input: {
    workspaceId: string;
    proportion?: ApiCodingSettings["proportion"] & string;
    language?: ApiCodingSettings["language"];
    difficulty?: ApiCodingSettings["difficulty"];
  }) => rpc<ApiCodingSettings>("studySession.setCodingPreference", "mutation", input),

  /** "Your writing": marked timed writing and long answers in a subject, newest first. */
  writtenPieces: (workspaceId: string) =>
    rpc<ApiWrittenPiece[]>("studySession.writtenPieces", "query", { workspaceId }),

  markClozeAnswers: (input: {
    activityId: string;
    passageIndex: number;
    answers: string[];
  }) =>
    rpc<{ results: Array<{ correct: boolean; feedback: string }> }>(
      "studySession.markClozeAnswers",
      "mutation",
      input,
    ),

  submitComprehensionRewrite: (input: {
    activityId: string;
    rewrite: string;
    /** Recall checks: the option picked. */
    choiceIndex?: number;
  }) =>
    rpc<{
      evaluation: {
        attempt: number;
        score: number;
        feedback: string;
        passed: boolean;
        points?: { point: string; made: boolean }[];
      };
      content: Record<string, unknown>;
    }>("studySession.submitComprehensionRewrite", "mutation", input),

  addActivities: (sessionId: string, activities: AddActivityInput[]) =>
    rpc<{ count: number }>("studySession.addActivities", "mutation", {
      sessionId,
      activities,
    }),

  addHighlight: (input: {
    activityId: string;
    text: string;
    color: string;
    note?: string;
    paragraph?: number;
    startChar?: number;
    endChar?: number;
  }) => rpc<ApiReadingHighlight>("studySession.addHighlight", "mutation", input),

  updateHighlight: (input: {
    highlightId: string;
    note?: string | null;
    color?: string;
  }) =>
    rpc<ApiReadingHighlight>("studySession.updateHighlight", "mutation", input),

  removeHighlight: (highlightId: string) =>
    rpc<ApiReadingHighlight>("studySession.removeHighlight", "mutation", {
      highlightId,
    }),

  activityCalendar: (days: number) =>
    rpc<{ date: string; count: number }[]>(
      "studySession.activityCalendar",
      "query",
      { days },
    ),

  pullFromBank: (input: {
    workspaceId: string;
    count: number;
    topic?: string;
    kinds?: ApiArtifactKind[];
  }) => rpc<ApiArtifactBankItem[]>("studySession.pullFromBank", "mutation", input),

  listBank: (input: { workspaceId: string; kind?: ApiArtifactKind }) =>
    rpc<ApiArtifactBankItem[]>("studySession.listBank", "query", input),

  /** Kick off a flashcard deck from a prompt; the workspace's primary set flips to generating. */
  generateFlashcards: (input: { workspaceId: string; prompt: string; title?: string; numCards?: number }) =>
    rpc<{ artifact: { id: string } }>("flashcards.generateFromPrompt", "mutation", input),

  flashcardsGenerating: (workspaceId: string) =>
    rpc<{ generating: boolean; metadata: { quantity?: number; difficulty?: string } | null }>(
      "flashcards.isGenerating",
      "query",
      { workspaceId },
    ),

  updateBankItem: (input: {
    workspaceId: string;
    id: string;
    title?: string;
    topic?: string | null;
    syllabusRef?: string | null;
    difficulty?: number;
    content?: Record<string, unknown>;
  }) => rpc<ApiArtifactBankItem>("studySession.updateBankItem", "mutation", input),

  deleteBankItem: (input: { workspaceId: string; id: string }) =>
    rpc<{ deleted: boolean }>("studySession.deleteBankItem", "mutation", input),

  generateBank: (input: {
    workspaceId: string;
    fileIds?: string[];
    visibility?: ApiArtifactVisibility;
  }) => rpc<{ started: boolean }>("studySession.generateBank", "mutation", input),

  setBankVisibility: (input: {
    workspaceId: string;
    ids: string[];
    visibility: ApiArtifactVisibility;
  }) =>
    rpc<{ updated: number }>("studySession.setBankVisibility", "mutation", input),
};

export type ApiArtifactVisibility = "workspace" | "private" | "public";

export interface ApiArtifactFinderResult {
  id: string;
  workspaceId: string;
  workspaceTitle: string;
  title: string;
  type: string;
  kind: ApiArtifactKind | null;
  topic: string | null;
  snippet: string;
  reason: string;
  source: "mine" | "community";
}

/** RAG + LLM search across the user's artifacts. Costs 1 token per search. */
export function findArtifacts(query: string) {
  return rpc<ApiArtifactFinderResult[]>("workspace.findArtifacts", "mutation", {
    query,
  });
}

export interface ApiMarketplaceArtifact {
  id: string;
  workspaceId: string;
  workspaceTitle: string;
  title: string;
  type: string;
  kind: ApiArtifactKind | null;
  topic: string | null;
  content: Record<string, unknown> | null;
  visibility: ApiArtifactVisibility;
  createdAt: string;
  source: "mine" | "community";
}

/** Recent artifacts for the marketplace browse grid (own + public). Free. */
export function marketplaceArtifacts(limit?: number) {
  return rpc<ApiMarketplaceArtifact[]>("workspace.marketplaceArtifacts", "query", {
    limit,
  });
}

export interface ApiExportArtifact {
  id: string;
  workspaceId: string;
  workspaceTitle: string;
  title: string;
  type: string;
  kind: ApiArtifactKind | null;
  topic: string | null;
  content: Record<string, unknown> | null;
}

/** Full content for selected artifacts (multi-select export). */
export function getArtifactsForExport(ids: string[]) {
  return rpc<ApiExportArtifact[]>("workspace.getArtifactsForExport", "query", {
    ids,
  });
}

export interface ExportDoc {
  title: string;
  themeId: string;
  sections: { heading: string; body: string }[];
}

/** AI edit/restyle of the export editor document. Costs 4 tokens. */
export function assistExport(input: {
  instruction: string;
  doc: ExportDoc;
  themeIds: string[];
}) {
  return rpc<ExportDoc & { note: string }>(
    "workspace.assistExport",
    "mutation",
    input,
  );
}

/**
 * Best-effort draft save during page unload — `keepalive` lets the request
 * outlive the document. Browsers cap keepalive bodies at ~64KB, so oversized
 * drafts (e.g. with drawings) are skipped; the debounced save covers those.
 */
export function saveActivityDraftKeepalive(
  activityId: string,
  draft: Record<string, unknown>,
) {
  const body = JSON.stringify(superjson.serialize({ activityId, draft }));
  if (body.length > 60_000) return;
  fetch(`${apiUrl}/trpc/studySession.saveActivityDraft`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

// ---------- artifact progress (session activities backed by pools) ----------

/** Records an SRS study attempt against a pooled `Flashcard` row. */
export const recordFlashcardAttempt = (input: {
  flashcardId: string;
  isCorrect: boolean;
  timeSpentMs?: number;
  studySessionId?: string;
  /** What the learner typed (vocab recall), kept with the mistake. */
  answer?: string;
  /** An MCQ or cloze blank over this card: that activity logs its own mistake. */
  fromQuiz?: boolean;
}) => rpc<unknown>("flashcards.recordStudyAttempt", "mutation", input);

export interface DeckCardProgress {
  flashcardId: string;
  progress: {
    timesStudied: number;
    masteryLevel: number;
    nextReviewAt: string | Date | null;
  } | null;
}

export interface DueReviewCard {
  flashcardId: string;
  front: string;
  back: string;
  deckId: string;
  deckTitle: string;
  workspaceId: string | null;
  progress: {
    timesStudied: number;
    masteryLevel: number;
    nextReviewAt: string | Date | null;
  };
}

/** Cards due for spaced review across all the user's workspaces. */
export const fetchDueReview = () =>
  rpc<{ total: number; cards: DueReviewCard[] }>(
    "flashcards.getDueReview",
    "query",
    {},
  );

/** Per-card SRS progress for a flashcard deck artifact. */
export const fetchDeckProgress = (artifactId: string) =>
  rpc<DeckCardProgress[]>("flashcards.getSetProgress", "query", {
    artifactId,
  });

/** AI-grades a typed answer against a pooled `Flashcard` row. */
export const gradeFlashcardTypedAnswer = (input: {
  flashcardId: string;
  userAnswer: string;
}) =>
  rpc<{ isCorrect: boolean; reason: string }>(
    "flashcards.gradeTypedAnswer",
    "mutation",
    input,
  );

/** Opens Test mode on a deck; rejects with a plan-limit error on the free cap. */
export const startFlashcardTest = (setId: string) =>
  rpc<{ runId: string }>("flashcards.startTest", "mutation", { setId });

/** Records a batch of SRS study attempts (one full study round). */
export const recordFlashcardStudySession = (input: {
  attempts: { flashcardId: string; isCorrect: boolean; timeSpentMs?: number }[];
}) => rpc<unknown>("flashcards.recordStudySession", "mutation", input);

export interface MasteryMatrixRow {
  topic: string;
  /** 0-100, or null when the topic has never been studied. */
  proficiency: number | null;
  /** Graded items (flashcards + worksheet questions) under this topic. */
  cardsTotal: number;
  cardsStudied: number;
  attempts: number;
}

/** Per-topic proficiency matrix for a workspace, weakest first. */
export const fetchMasteryMatrix = (workspaceId: string) =>
  rpc<MasteryMatrixRow[]>("flashcards.getMasteryMatrix", "query", {
    workspaceId,
  });

/** Records answer/correctness progress against a pooled `WorksheetQuestion`. */
export const recordWorksheetQuestionProgress = (input: {
  problemId: string;
  completed: boolean;
  answer?: string;
  correct?: boolean;
}) => rpc<unknown>("worksheets.updateProblemStatus", "mutation", input);

// ---------- artifact bank (precomputed content pulled into plans) ----------

export type ApiArtifactKind =
  | "WORKSHEET"
  | "MCQ_POOL"
  | "FLASHCARD_DECK"
  | "VOCAB_DECK"
  | "CLOZE_PASSAGE"
  | "READING_CHUNK"
  | "FIGURE";

export interface ApiArtifactBankItem {
  id: string;
  workspaceId: string;
  fileId: string | null;
  kind: ApiArtifactKind;
  title: string;
  topic: string | null;
  syllabusRef: string | null;
  difficulty: number;
  content: Record<string, unknown>;
  usedCount: number;
  visibility?: ApiArtifactVisibility;
  createdById?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

// ---------- mappers (wire enums <-> frontend camel/lower types) ----------

const typeFromApi: Record<ApiActivityType, ActivityType> = {
  MCQ: "mcq",
  COMPREHENSION_CHECK: "comprehension_check",
  FLASHCARD_REVIEW: "flashcard_review",
  READING: "reading",
  WORKSHEET: "worksheet",
  INTERACTIVE: "interactive",
  VOCAB_RECALL: "vocab_recall",
  CLOZE: "cloze",
  EXPLAIN_ALOUD: "explain_aloud",
  SPEAKING: "speaking",
};

export const typeToApi = Object.fromEntries(
  Object.entries(typeFromApi).map(([k, v]) => [v, k]),
) as Record<ActivityType, ApiActivityType>;

const statusFromApi: Record<ApiActivityStatus, ActivityStatus> = {
  PENDING: "pending",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  SKIPPED: "skipped",
};

export const statusToApi = Object.fromEntries(
  Object.entries(statusFromApi).map(([k, v]) => [v, k]),
) as Record<ActivityStatus, ApiActivityStatus>;

const depthFromApi: Record<ApiSessionDepth, SessionDepth> = {
  LIGHT: "light",
  MODERATE: "moderate",
  DEEP: "deep",
};

export const depthToApi = Object.fromEntries(
  Object.entries(depthFromApi).map(([k, v]) => [v, k]),
) as Record<SessionDepth, ApiSessionDepth>;

export function mapActivity(a: ApiSessionActivity): SessionActivity {
  return {
    id: a.id,
    sessionId: a.sessionId,
    type: typeFromApi[a.type],
    title: a.title,
    description: a.description ?? undefined,
    content: normalizeActivityContent(typeFromApi[a.type], a.content),
    order: a.order,
    status: statusFromApi[a.status],
    estimatedMinutes: a.estimatedMinutes,
    timeSpentSeconds: a.timeSpentSeconds ?? undefined,
    draft: a.meta?.draft,
    ...(a.meta?.optional === true ? { optional: true } : {}),
    highlights: (a.highlights ?? []).map((h) => ({
      id: h.id,
      activityId: h.activityId,
      text: h.text,
      color: h.color,
      note: h.note ?? undefined,
      paragraph: h.paragraph,
      startChar: h.startChar,
      endChar: h.endChar,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export function mapSession(s: ApiStudySession): StudySession {
  return {
    id: s.id,
    workspaceId: s.workspaceId,
    title: s.title,
    description: s.description ?? undefined,
    depth: depthFromApi[s.depth],
    durationMinutes: s.durationMinutes,
    comments: (s.comments ?? []).map((c) => ({
      id: c.id,
      content: c.content,
      createdAt: c.createdAt.toISOString(),
    })),
    activities: (s.activities ?? []).map(mapActivity),
    progress: s.progress,
    generating: s.generating ?? false,
    generationProgress: s.generationProgress ?? undefined,
    quickStart: s.quickStart ?? false,
    mistakesPractice: s.mistakesPractice ?? false,
    autoCreated: s.autoCreated ?? false,
    confidenceBefore: typeof s.confidenceBefore === "number" ? s.confidenceBefore : undefined,
    notesFirst: s.notesFirst === true,
    courseTopic: s.courseTopic ?? undefined,
    paperFocus: s.paperFocus ?? undefined,
    mode: s.mode === "study" ? "study" : undefined,
    topics: s.topics ?? undefined,
    subject: s.subject ?? undefined,
    status: s.status.toLowerCase() as StudySession["status"],
    startDate: s.startDate.toISOString(),
    endDate: s.endDate?.toISOString(),
    examBoard: s.examBoard ?? undefined,
    syllabus: s.syllabus ?? undefined,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}
