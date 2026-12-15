import { previewConfig } from "@/lib/preview/config";
import { handOff } from "@/lib/start-handoff";
import {
  studySessionApi,
  mapSession,
  typeToApi,
  statusToApi,
  depthToApi,
  type ApiArtifactKind,
  type ApiWritingTiming,
  type StartCheckAnswers,
} from "./study-session";
import { normalizeActivityContent } from "./activity-content";
import type {
  ActivityStatus,
  ActivityType,
  ExamBoard,
  PartMarking,
  SessionActivity,
  SessionDepth,
  SessionHighlight,
  SessionNote,
  StudySession,
} from "@/types";

/** Data layer for study sessions (goscribe/server studySession router). */

export async function fetchStudySessions(
  workspaceId: string,
): Promise<StudySession[]> {
  const rows = await studySessionApi.list(workspaceId);
  return rows.map(mapSession);
}

export async function fetchStudySession(
  id: string,
): Promise<StudySession | undefined> {
  return mapSession(await studySessionApi.get(id));
}

export interface CreateSessionInput {
  workspaceId: string;
  title: string;
  description?: string;
  depth: SessionDepth;
  durationMinutes: number;
  examBoard?: ExamBoard;
  syllabus?: string;
  topics?: string;
  subject?: string;
  quickStart?: boolean;
  /** "Just study the topic": readings with their figures, no practice questions. */
  mode?: "study";
  /** The start step's answers (src/lib/start-step-client.ts `prepareStart`), when it was shown. */
  startCheck?: StartCheckAnswers;
  /** "Keep going" after a Quick 5: its follow-on, on the Quick 5's own material (lib/follow-on.ts). Older servers ignore it. */
  followOn?: { sessionId: string };
}

/**
 * Starts a session in a subject. What a learner is asked first (how long,
 * practice or just study, how confident, which paper) is asked by
 * `prepareStart` before this is called, and arrives here in the input, so
 * the session is written with the answers.
 */
export async function createStudySession(
  input: CreateSessionInput,
): Promise<StudySession | undefined> {
  const row = await studySessionApi.create({
    ...input,
    depth: depthToApi[input.depth],
  });
  if (!row) return undefined;
  const session = mapSession(row);
  // The session page opens straight on its wait screen (no skeleton in between).
  handOff(session.id, { title: session.title, quickStart: session.quickStart, studyOnly: input.mode === "study" });
  return session;
}

export async function retryStudySession(id: string): Promise<StudySession> {
  return mapSession(await studySessionApi.retryGeneration(id));
}

export async function deleteStudySession(id: string): Promise<void> {
  await studySessionApi.remove(id);
}

export async function markWorksheetAnswer(input: {
  activityId: string;
  stepIndex: number;
  partIndex: number;
  answer: string;
  answerImage?: string;
  earlier?: { partIndex: number; answer: string }[];
  /** Timed writing: how it went against the timer (kept with the piece). */
  timing?: ApiWritingTiming;
  /** Coding (Python): which tests passed when the code ran in the browser. */
  codeRun?: { results: { passed: boolean; got?: string; error?: string }[] };
  /** "Recover your last mark": which try this is and what the answer had scored (lib/mark-recovery.ts). */
  recovery?: { attempt: number; before?: number };
}): Promise<PartMarking> {
  const result = await studySessionApi.markWorksheetAnswer(input);
  const summary = result.summary ?? result.marking.summary;
  return {
    points: result.marking.points,
    achievedPoints: result.achievedPoints,
    totalPoints: result.totalPoints,
    correct: result.correct,
    ...(summary ? { summary } : {}),
    ...(result.figureNote ? { figureNote: result.figureNote } : {}),
    ...(result.corrections?.length ? { corrections: result.corrections } : {}),
    ...(result.cells?.length ? { cells: result.cells } : {}),
    ...(result.note ? { note: result.note } : {}),
    ...(result.code ? { code: result.code } : {}),
  };
}

export async function markClozeAnswers(input: {
  activityId: string;
  passageIndex: number;
  answers: string[];
}): Promise<Array<{ correct: boolean; feedback: string }>> {
  const result = await studySessionApi.markClozeAnswers(input);
  return result.results;
}

export async function submitComprehensionRewrite(input: {
  activityId: string;
  rewrite: string;
  choiceIndex?: number;
}): Promise<{
  attempt: number;
  score: number;
  feedback: string;
  passed: boolean;
  points?: { point: string; made: boolean }[];
}> {
  const result = await studySessionApi.submitComprehensionRewrite(input);
  return result.evaluation;
}

export async function setActivityStatus(
  activityId: string,
  status: ActivityStatus,
  timeSpentSeconds?: number,
): Promise<void> {
  await studySessionApi.updateActivityStatus(
    activityId,
    statusToApi[status],
    timeSpentSeconds,
  );
}

export async function saveActivityDraft(
  activityId: string,
  draft: Record<string, unknown>,
): Promise<void> {
  await studySessionApi.saveActivityDraft(activityId, draft);
}

export async function addSessionNote(
  sessionId: string,
  content: string,
): Promise<SessionNote> {
  const row = await studySessionApi.addComment(sessionId, content);
  return {
    id: row.id,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function removeSessionNote(noteId: string): Promise<void> {
  await studySessionApi.removeComment(noteId);
}

export async function addReadingHighlight(input: {
  activityId: string;
  text: string;
  color: string;
  note?: string;
  paragraph?: number;
  startChar?: number;
  endChar?: number;
}): Promise<SessionHighlight> {
  const row = await studySessionApi.addHighlight(input);
  return {
    id: row.id,
    activityId: row.activityId,
    text: row.text,
    color: row.color,
    note: row.note ?? undefined,
    paragraph: row.paragraph,
    startChar: row.startChar,
    endChar: row.endChar,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function updateReadingHighlight(
  highlightId: string,
  input: { note?: string | null; color?: string },
): Promise<void> {
  await studySessionApi.updateHighlight({ highlightId, ...input });
}

export async function removeReadingHighlight(
  highlightId: string,
): Promise<void> {
  await studySessionApi.removeHighlight(highlightId);
}

export interface PlanGenerationEvent {
  sessionId: string;
  error?: string;
}

export type PlanGenerationStage =
  | "gathering"
  | "outlining"
  | "generating"
  | "verifying"
  | "finalizing";

export interface PlanProgressEvent {
  sessionId: string;
  stage: PlanGenerationStage;
  /** Units finished so far within `stage` (activities written, revisions applied). */
  completed?: number;
  total?: number;
  /** Title of the unit that just finished, e.g. "Ionization energy worksheet". */
  label?: string;
  activityType?: string;
  /** Full outline, sent once the planner has decided what to write. */
  activities?: { title: string; type: string }[];
  /** Milliseconds since the server started generating this plan. */
  elapsedMs?: number;
  timestamp?: string;
}

/**
 * Subscribe to live plan-generation progress (`study_plan_progress`) emitted
 * by the server at real milestones: context gathered, outline planned (with
 * the activity list), each activity written (n of N), verification, and
 * persistence. Returns an unsubscribe function; no-op without Pusher config,
 * in which case no progress is ever reported (callers must not fake it).
 */
export function subscribePlanProgress(
  workspaceId: string,
  onEvent: (event: PlanProgressEvent) => void,
): () => void {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  // No realtime connection from the admin onboarding preview (its progress is polled from mocks).
  if (!key || !cluster || previewConfig()) return () => {};

  let cleanup: (() => void) | undefined;
  let cancelled = false;

  import("pusher-js").then(({ default: Pusher }) => {
    if (cancelled) return;
    const pusher = new Pusher(key, { cluster });
    const channel = pusher.subscribe(`workspace_${workspaceId}`);
    channel.bind("study_plan_progress", onEvent);
    cleanup = () => {
      channel.unbind("study_plan_progress", onEvent);
      pusher.unsubscribe(`workspace_${workspaceId}`);
      pusher.disconnect();
    };
  });

  return () => {
    cancelled = true;
    cleanup?.();
  };
}

/**
 * Subscribe to background plan-generation events for a workspace. The server
 * generates session plans on its job queue and emits `study_plan_complete` /
 * `study_plan_error` on the workspace's Pusher channel when done. Returns an
 * unsubscribe function. No-op without Pusher config (callers should also poll
 * while a session is generating).
 */
export function subscribePlanGeneration(
  workspaceId: string,
  onEvent: (event: PlanGenerationEvent) => void,
): () => void {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  // No realtime connection from the admin onboarding preview (its progress is polled from mocks).
  if (!key || !cluster || previewConfig()) return () => {};

  let cleanup: (() => void) | undefined;
  let cancelled = false;

  import("pusher-js").then(({ default: Pusher }) => {
    if (cancelled) return;
    const pusher = new Pusher(key, { cluster });
    const channel = pusher.subscribe(`workspace_${workspaceId}`);
    channel.bind("study_plan_complete", onEvent);
    channel.bind("study_plan_error", onEvent);
    // Question one is saved while the rest is written (server first-question.ts): refetch and play it.
    channel.bind("study_plan_first_question", onEvent);
    cleanup = () => {
      channel.unbind("study_plan_complete", onEvent);
      channel.unbind("study_plan_error", onEvent);
      channel.unbind("study_plan_first_question", onEvent);
      pusher.unsubscribe(`workspace_${workspaceId}`);
      pusher.disconnect();
    };
  });

  return () => {
    cancelled = true;
    cleanup?.();
  };
}

export interface DailyActivityPoint {
  date: string;
  count: number;
}

export async function fetchActivityCalendar(
  days = 180,
): Promise<DailyActivityPoint[]> {
  return studySessionApi.activityCalendar(days);
}

const activityTypeFromKind: Record<ApiArtifactKind, ActivityType> = {
  WORKSHEET: "worksheet",
  MCQ_POOL: "mcq",
  FLASHCARD_DECK: "flashcard_review",
  VOCAB_DECK: "vocab_recall",
  CLOZE_PASSAGE: "cloze",
  READING_CHUNK: "reading",
  FIGURE: "reading",
};

/**
 * Precomputed activities offered when the learner nears the end of a plan —
 * a balanced mix pulled from the workspace's artifact bank.
 */
export async function fetchExtensionActivities(
  workspaceId: string,
  sessionId: string,
  startOrder: number,
): Promise<SessionActivity[]> {
  const items = await studySessionApi.pullFromBank({
    workspaceId,
    count: 3,
    kinds: ["WORKSHEET", "MCQ_POOL", "CLOZE_PASSAGE"],
  });
  return items.map((item, i) => ({
    id: `bank-${item.id}`,
    sessionId,
    type: activityTypeFromKind[item.kind],
    title: item.title,
    description: item.topic ?? undefined,
    content: normalizeActivityContent(
      activityTypeFromKind[item.kind],
      item.content,
    ),
    order: startOrder + i,
    status: "pending" as const,
    estimatedMinutes: 8,
  }));
}

/** Appends precomputed activities (e.g. from the worksheet bank) to a plan. */
export async function appendActivities(
  sessionId: string,
  activities: SessionActivity[],
): Promise<void> {
  await studySessionApi.addActivities(
    sessionId,
    activities.map((a) => ({
      type: typeToApi[a.type],
      title: a.title,
      description: a.description,
      content: a.content as unknown as Record<string, unknown>,
      order: a.order,
      estimatedMinutes: a.estimatedMinutes,
    })),
  );
}

/** `createStudySession` under its older name (onboarding, sessions made in bulk, mistake practice). */
export const createStudySessionQuietly = (input: CreateSessionInput) => createStudySession(input);
