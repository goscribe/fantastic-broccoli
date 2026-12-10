import { api } from "./trpc-client";
import { apiUrl } from "./config";
import { rpc } from "./study-session";
import { createRenderReporter, type RenderReportState } from "../render-report";

/**
 * Data layer for the copilot chat, backed by the server's `copilot` tRPC
 * router (conversations persisted per workspace).
 */

export interface CopilotConversation {
  id: string;
  title: string;
}

type ListConversationsInput = Parameters<
  typeof api.copilot.listConversations.query
>[0];
type CreateConversationInput = Parameters<
  typeof api.copilot.createConversation.mutate
>[0];

export async function listConversations(
  workspaceId: string,
  studySessionId?: string,
): Promise<CopilotConversation[]> {
  // studySessionId is newer than the published @goscribe/server types.
  const rows = await api.copilot.listConversations.query({
    workspaceId,
    studySessionId,
  } as ListConversationsInput);
  return rows.map((r) => ({ id: r.id, title: r.title }));
}

export async function createConversation(
  workspaceId: string,
  title?: string,
  studySessionId?: string,
): Promise<CopilotConversation> {
  const row = await api.copilot.createConversation.mutate({
    workspaceId,
    title,
    studySessionId,
  } as CreateConversationInput);
  return { id: row.id, title: row.title };
}

/** A tool the copilot ran while producing a reply (persisted with the message). */
export interface CopilotToolCall {
  name: string;
  label: string;
  detail: string;
  /** Where a materials search found its answer. */
  sources?: Array<{ document: string; snippet: string }>;
}

export interface CopilotHistoryMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  widgets: string[];
  visualizations: CopilotVisualization[];
  highlights: CopilotHighlight[];
  toolCalls: CopilotToolCall[];
  /** Artifact cards attached in that reply (persisted so they survive a reload). */
  artifacts: CopilotAttachedArtifact[];
  /** Sessions created or attached in that reply. */
  sessionIds: string[];
}

export async function getConversationMessages(
  workspaceId: string,
  conversationId: string,
): Promise<CopilotHistoryMessage[]> {
  const conv = await api.copilot.getConversation.query({
    workspaceId,
    conversationId,
  });
  // The aids fields are newer than the published @goscribe/server types.
  return conv.messages.map((m) => {
    const aids = m as unknown as {
      widgets?: string[];
      visualizations?: CopilotVisualization[];
      highlights?: CopilotHighlight[];
      toolCalls?: CopilotToolCall[];
      artifacts?: CopilotAttachedArtifact[];
      sessionIds?: string[];
    };
    return {
      id: m.id,
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
      widgets: aids.widgets ?? [],
      visualizations: aids.visualizations ?? [],
      highlights: aids.highlights ?? [],
      toolCalls: aids.toolCalls ?? [],
      artifacts: aids.artifacts ?? [],
      sessionIds: aids.sessionIds ?? [],
    };
  });
}

export interface CopilotVisualization {
  title?: string;
  html: string;
}

export interface CopilotHighlight {
  text: string;
  label?: string;
}

export interface CopilotAttachedArtifact {
  id: string;
  title: string;
  type: string;
  kind: string | null;
}

export interface CopilotAnswer {
  answer: string;
  widgets: string[];
  visualizations: CopilotVisualization[];
  highlights: CopilotHighlight[];
  /** Tools the copilot ran for this reply, in call order. */
  toolCalls: CopilotToolCall[];
  /** True when the copilot modified the study session via a tool call. */
  sessionModified?: boolean;
  /** Set when the copilot created a study session via a tool call. */
  createdSessionId?: string;
  /** Existing study sessions the copilot attached to its reply. */
  attachedSessionIds?: string[];
  /** Artifacts (flashcards/guides/podcasts) the copilot attached to its reply. */
  attachedArtifacts?: CopilotAttachedArtifact[];
  /** True when the copilot changed workspace metadata via a tool call. */
  workspaceModified?: boolean;
}

export async function askCopilot(input: {
  workspaceId: string;
  conversationId?: string;
  /** Optional with `intent` (the question card's Hint / Why?). */
  message?: string;
  /** "hint": a nudge for the question on screen (never its answer); "why": why the answer is what it is. */
  intent?: "hint" | "why";
  documentContent?: string;
  availableWidgets?: { id: string; description: string }[];
  /** Enables workspace-assistant tools (rename, proficiency, create session). */
  workspaceAgent?: boolean;
  /** Session activity currently on screen (and which item within it). */
  activity?: { activityId: string; itemIndex?: number };
  /** Human-readable description of the page the learner has open. */
  page?: string;
}): Promise<CopilotAnswer> {
  type AskInput = Parameters<typeof api.copilot.ask.mutate>[0];
  // availableWidgets is newer than the published @goscribe/server types.
  const context = {
    workspaceId: input.workspaceId,
    artifactId: input.workspaceId,
    artifactType: "study-guide",
    documentContent: input.documentContent?.trim() ? input.documentContent : WORKSPACE_CHAT_CONTEXT,
    availableWidgets: input.availableWidgets,
    workspaceAgent: input.workspaceAgent,
    metadata: { ...input.activity, page: input.page },
  } as AskInput["context"];
  // `intent` (and a missing message with it) is newer than the published @goscribe/server types.
  const result = await api.copilot.ask.mutate({
    context,
    message: input.message,
    conversationId: input.conversationId,
    ...(input.intent ? { intent: input.intent } : {}),
  } as Parameters<typeof api.copilot.ask.mutate>[0]);
  return {
    answer: result.answer,
    widgets: (result as { widgets?: string[] }).widgets ?? [],
    visualizations:
      (result as { visualizations?: CopilotVisualization[] }).visualizations ??
      [],
    highlights: (result as { highlights?: CopilotHighlight[] }).highlights ?? [],
    toolCalls: (result as { toolCalls?: CopilotToolCall[] }).toolCalls ?? [],
    sessionModified:
      (result as { sessionModified?: boolean }).sessionModified ?? false,
    createdSessionId: (result as { createdSessionId?: string }).createdSessionId,
    attachedSessionIds:
      (result as { attachedSessionIds?: string[] }).attachedSessionIds ?? [],
    attachedArtifacts:
      (result as { attachedArtifacts?: CopilotAttachedArtifact[] })
        .attachedArtifacts ?? [],
    workspaceModified:
      (result as { workspaceModified?: boolean }).workspaceModified ?? false,
  };
}

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "tool"; label: string }
  | ({ type: "final" } & CopilotAnswer & { sessionModified?: boolean })
  | { type: "error"; message: string };

/**
 * Streaming variant of askCopilot backed by the server's `/copilot/stream`
 * SSE endpoint: `onDelta` fires with answer text as it generates; resolves
 * with the full structured payload. Falls back to the non-streaming
 * mutation if the endpoint is unavailable (e.g. older server deploys).
 */
/** Sent when no activity is open: the server requires some document context, and this tells the model where the learner is. */
const WORKSPACE_CHAT_CONTEXT =
  "Workspace chat — the learner is not inside a study session. Use the workspace tools (search knowledge, create a study session, create flashcards) to act on requests about their material.";

export async function askCopilotStream(
  input: Parameters<typeof askCopilot>[0],
  onDelta: (text: string) => void,
  onTool?: (label: string) => void,
  signal?: AbortSignal,
): Promise<CopilotAnswer> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl}/copilot/stream`, {
      method: "POST",
      credentials: "include",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        context: {
          workspaceId: input.workspaceId,
          artifactId: input.workspaceId,
          artifactType: "study-guide",
          documentContent: input.documentContent?.trim() ? input.documentContent : WORKSPACE_CHAT_CONTEXT,
          availableWidgets: input.availableWidgets,
          workspaceAgent: input.workspaceAgent,
          metadata: { ...input.activity, page: input.page },
        },
        message: input.message,
        conversationId: input.conversationId,
        ...(input.intent ? { intent: input.intent } : {}),
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    return askCopilot(input);
  }
  if (!res.ok || !res.body) {
    if (res.status === 404 || res.status === 405) return askCopilot(input);
    throw new Error(
      res.status === 401
        ? "Please sign in again to use the copilot."
        : "Copilot request failed — try again.",
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let final: CopilotAnswer | null = null;

  const handleLine = (line: string) => {
    if (!line.startsWith("data: ")) return;
    let event: StreamEvent;
    try {
      event = JSON.parse(line.slice(6)) as StreamEvent;
    } catch {
      return;
    }
    if (event.type === "delta") onDelta(event.text);
    else if (event.type === "tool") onTool?.(event.label);
    else if (event.type === "final")
      final = {
        answer: event.answer,
        widgets: event.widgets ?? [],
        visualizations: event.visualizations ?? [],
        highlights: event.highlights ?? [],
        toolCalls: event.toolCalls ?? [],
        sessionModified: event.sessionModified ?? false,
        createdSessionId: event.createdSessionId,
        attachedSessionIds: event.attachedSessionIds ?? [],
        attachedArtifacts: event.attachedArtifacts ?? [],
        workspaceModified: event.workspaceModified ?? false,
      };
    else if (event.type === "error") throw new Error(event.message);
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) handleLine(line.trim());
  }
  if (buffer.trim()) handleLine(buffer.trim());

  if (!final) throw new Error("Copilot stream ended unexpectedly — try again.");
  return final;
}

export type RepairBlockKind = "mermaid" | "latex" | "widget" | "markdown";

/** Where a broken generated block lives, so the server can save the fix. */
export type RepairTarget =
  | { kind: "activity"; id: string }
  | { kind: "artifact"; id: string }
  | { kind: "artifactVersion"; id: string };

export interface RepairContentBlockResult {
  source: string;
  persisted: boolean;
}

/** Asks the workspace agent to rewrite a block that failed to render. */
export function repairContentBlock(input: {
  workspaceId: string;
  target?: RepairTarget;
  block: { kind: RepairBlockKind; source: string; error?: string };
}): Promise<RepairContentBlockResult> {
  // Newer than the published @goscribe/server types, so go through the raw
  // tRPC helper.
  return rpc<RepairContentBlockResult>(
    "copilot.repairContentBlock",
    "mutation",
    input,
  );
}

export type RenderIssueSurface =
  | "copilot_visualization"
  | "reading_figure"
  | "worksheet_figure"
  | "widget"
  | "markdown"
  | "flashcard"
  | "other";
export type RenderIssueKind =
  | "unrendered_math"
  | "bare_latex"
  | "script_error"
  | "latex"
  | "mermaid"
  | "markdown"
  | "widget";

export interface RenderIssueReport {
  surface: RenderIssueSurface;
  kind: RenderIssueKind;
  detail: string;
  snippet: string;
  workspaceId?: string;
  path?: string;
}

/**
 * Tells the server a generated block rendered broken on this screen (raw
 * LaTeX left in a visualization, a widget script error, a block the
 * renderer rejected). Fire-and-forget; deduplicated per page load. Nothing
 * is sent while the content is still streaming (lib/render-report.ts).
 */
const sendRenderIssue = createRenderReporter<RenderIssueReport>((input) => {
  const path =
    input.path ??
    (typeof window !== "undefined" ? window.location.pathname : undefined);
  const workspaceId =
    input.workspaceId ?? path?.match(/^\/workspace\/([^/?#]+)/)?.[1];
  rpc<{ id: string; count: number }>("copilot.reportRenderIssue", "mutation", {
    ...input,
    detail: input.detail.slice(0, 600),
    snippet: input.snippet.slice(0, 2000),
    workspaceId,
    path: path?.slice(0, 300),
  }).catch(() => {});
});

export function reportRenderIssue(input: RenderIssueReport, state?: RenderReportState): void {
  sendRenderIssue(input, state);
}
