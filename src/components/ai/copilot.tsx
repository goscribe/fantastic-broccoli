"use client";

import { Mascot, type MascotPose } from "@/components/rewards/mascot";
import { useEffect, useLayoutEffect, useRef, useState, useCallback, type RefObject } from "react";
import { BUBBLE_GAP, bubbleRoom } from "@/lib/copilot-bubble";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useNewUi } from "@/lib/new-ui";
import "@/app/design/design.css";
import { toastError } from "@/lib/toast";
import {
  ArrowUp,
  BookOpen,
  Check,
  CircleHelp,
  Feather,
  Lightbulb,
  ListChecks,
  PanelRightClose,
  PanelRightOpen,
  PencilLine,
  Plus,
  Shapes,
  Shuffle,
  Sparkles,
  Square,
  TrendingUp,
  X,
} from "lucide-react";
import Image from "next/image";
import { EquationEmbed, GraphEmbed, CitationEmbed } from "@/components/ai/embeds";
import {
  InteractiveWidget,
  WidgetId,
  widgetRegistry,
} from "@/components/interactive";
import { HtmlWidget } from "@/components/interactive/html-widget";
import {
  ChatMessage,
  EmbedPart,
  TextPart,
  ToolCallPart,
  WORKSPACE_SUGGESTIONS,
} from "@/components/ai/chat-types";
import { ToolCallChip } from "@/components/ai/tool-call-chip";
import {
  askCopilotStream,
  createConversation,
  getConversationMessages,
  listConversations,
} from "@/lib/api/copilot";
import type {
  CopilotHighlight,
  CopilotToolCall,
  CopilotVisualization,
} from "@/lib/api/copilot";
import { InlineMarkdown, MarkdownText } from "@/components/ui/markdown-text";
import { StreamingContent } from "@/components/content/content-repair";
import {
  MAX_HINTS,
  WHY_CHIPS,
  chipsFor,
  chunkReply,
  hintMessage,
  localChipLabel,
  parseQuickCheck,
  pinnedQuestion,
  safeIntent,
  type Chip,
  type ItemStatus,
  type QuickCheck,
} from "@/lib/copilot-chat";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/misc";
import "@/lib/i18n/copilot-chat";
import { inputBoxClass, bareInputClass } from "@/components/ui/input";

let idCounter = 0;
const nextId = () => `m-${++idCounter}-${Date.now()}`;

/** Completed chips for the tools the server ran while answering. */
function buildToolParts(toolCalls: CopilotToolCall[]): ToolCallPart[] {
  return toolCalls.map((tc) => ({
    kind: "tool",
    id: nextId(),
    tool: tc.name,
    label: tc.label,
    args: tc.detail,
    result: "",
    status: "done",
    sources: tc.sources,
  }));
}

/** Tool chip + widget/visualization embed parts for a set of study aids. */
function buildAidParts(aids: {
  widgets: string[];
  visualizations: CopilotVisualization[];
  highlights: CopilotHighlight[];
}): (ToolCallPart | EmbedPart)[] {
  const aidBits = [
    aids.visualizations.length &&
      `${aids.visualizations.length} visualization${aids.visualizations.length > 1 ? "s" : ""}`,
    aids.widgets.length &&
      `${aids.widgets.length} widget${aids.widgets.length > 1 ? "s" : ""}`,
    aids.highlights.length &&
      `${aids.highlights.length} highlight${aids.highlights.length > 1 ? "s" : ""}`,
  ].filter((b): b is string => Boolean(b));
  const aidDetails = [
    ...aids.visualizations.map((v) => v.title ?? "Custom visualization"),
    ...aids.widgets,
    ...aids.highlights.map((h) => h.label ?? `"${h.text.slice(0, 60)}"`),
  ].join(" · ");
  const toolParts: ToolCallPart[] = aidBits.length
    ? [
        {
          kind: "tool",
          id: nextId(),
          tool: "attach_study_aids",
          label: "Attached study aids",
          args: aidBits.join(" · "),
          result: aidDetails,
          status: "done",
        },
      ]
    : [];
  return [
    ...toolParts,
    ...aids.widgets
      .filter((id): id is WidgetId => id in widgetRegistry)
      .map(
        (id) =>
          ({
            kind: "embed",
            id: nextId(),
            embed: "widget",
            widget: id,
          }) as EmbedPart,
      ),
    ...aids.visualizations.map(
      (v) =>
        ({
          kind: "embed",
          id: nextId(),
          embed: "html",
          html: v.html,
          title: v.title,
        }) as EmbedPart,
    ),
  ];
}

const availableWidgets = (
  Object.keys(widgetRegistry) as WidgetId[]
).map((id) => ({ id, description: widgetRegistry[id].label }));

interface ChatTab {
  id: string;
  title: string;
}

/** What the chat knows about the item on screen (see the session page). */
export interface CopilotItem {
  /** Changes when the student moves to another item (resets the hint ladder). */
  key: string;
  /** 1-based, as the student sees it. */
  number?: number;
  status: ItemStatus;
  /** The part's label ("b") when one part of the question is on screen. */
  part?: string;
  /** The question text, pinned at the top of the chat. */
  text?: string;
}

/** The cat in the header: a pose, a one-off move, and what it says under "Scribe". */
interface CatReaction {
  pose: MascotPose;
  move: "hop" | "tilt" | null;
  line: string;
  id: number;
}

const CHIP_ICONS: Record<string, React.ElementType> = {
  explain: BookOpen,
  "explain-simply": BookOpen,
  similar: Shapes,
  quiz: ListChecks,
  simpler: Feather,
  another: Shuffle,
  harder: TrendingUp,
  worked: PencilLine,
};
const chipIcon = (c: Chip) => (c.intent === "hint" ? Lightbulb : c.intent === "why" ? CircleHelp : CHIP_ICONS[c.id] ?? Sparkles);

export function Copilot({
  open,
  onClose,
  context,
  workspaceId,
  studySessionId,
  activity,
  page,
  initialPrompt,
  draft,
  ask,
  item,
  sheet = false,
  variant = "panel",
}: {
  open: boolean;
  /** "page": full-width centred chat (workspace Copilot route) instead of the docked side panel. */
  variant?: "panel" | "page";
  /** Sent once as the first message when the panel is ready (Learn one-offs like "Quiz me on …"). */
  initialPrompt?: string;
  /**
   * Text put in the input (not sent) when `id` changes, e.g. a one-tap
   * "Ask Copilot about what you got wrong" on the end-of-session screen.
   */
  draft?: { text: string; id: number };
  /**
   * A Hint / Why? tap on the question card: sent once per `id`, as `intent`
   * with no typed text; `label` is what the chat shows for it, `pinned` the
   * question it is about (shown at the top of the panel).
   */
  ask?: { intent: "hint" | "why"; id: number; label: string; pinned?: string; itemKey?: string; prepare?: () => Promise<void> };
  /** The item on screen and whether the student has answered it: picks the chips and guards the answer. */
  item?: CopilotItem;
  /** Phones: a half-sheet over the bottom of the screen, so the question stays in view. */
  sheet?: boolean;
  onClose: () => void;
  context?: string;
  workspaceId: string;
  studySessionId?: string;
  /** Activity on screen right now, so "question 2" means what the learner sees. */
  activity?: { activityId: string; itemIndex?: number };
  /** Where the learner is in the app (page + position), for the model. */
  page?: string;
}) {
  const { t } = useI18n();
  const newUi = useNewUi();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chats, setChats] = useState<ChatTab[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [chatsLoading, setChatsLoading] = useState(true);
  const loadedChats = useRef(new Set<string>());
  const queryClient = useQueryClient();
  const status: ItemStatus = item?.status ?? "none";
  const itemKey = item?.key ?? "";

  useEffect(() => {
    setChatsLoading(true);
    listConversations(workspaceId, studySessionId)
      .then((rows) => {
        setChats(rows);
        setActiveChat(rows[0]?.id ?? null);
      })
      .catch(() => {})
      .finally(() => setChatsLoading(false));
  }, [workspaceId, studySessionId]);

  // Hydrate persisted history the first time a conversation becomes active.
  useEffect(() => {
    if (!activeChat || loadedChats.current.has(activeChat)) return;
    loadedChats.current.add(activeChat);
    setHydrating(true);
    getConversationMessages(workspaceId, activeChat)
      .then((history) => {
        const hydrated: ChatMessage[] = history.map((m) => ({
          id: `hist-${m.id}`,
          chatId: activeChat,
          role: m.role,
          history: true,
          parts: [
            ...(m.role === "assistant" ? buildToolParts(m.toolCalls) : []),
            {
              kind: "text",
              id: `hist-part-${m.id}`,
              text: m.content,
              done: true,
            },
            ...(m.role === "assistant" ? buildAidParts(m) : []),
          ],
        }));
        if (!hydrated.length) return;
        // Prepend history; any messages sent while hydrating are newer and stay.
        setMessages((prev) => [...hydrated, ...prev]);
      })
      .catch(() => {
        loadedChats.current.delete(activeChat);
      })
      .finally(() => setHydrating(false));
  }, [activeChat, workspaceId]);
  const [hydrating, setHydrating] = useState(false);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const draftId = useRef<number | null>(null);
  useEffect(() => {
    if (!draft || !open || draftId.current === draft.id) return;
    draftId.current = draft.id;
    setInput(draft.text);
    // After the panel has rendered open; caret at the end so Enter sends.
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, [draft, open]);
  const [busy, setBusy] = useState(false);
  // The answer being streamed; aborting it lets the learner interrupt.
  const inFlight = useRef<AbortController | null>(null);
  const stop = useCallback(() => inFlight.current?.abort(), []);
  const [width, setWidth] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const resizing = useRef(false);
  const keyboard = useKeyboardInset(open && variant === "panel");

  // The hint ladder for the item on screen: hint 1, then "Next hint" for 2 and 3.
  const [hints, setHints] = useState<{ key: string; n: number }>({ key: "", n: 0 });
  const hintsGiven = hints.key === itemKey ? hints.n : 0;
  // Chips tapped for the item on screen, so "Why was I wrong?" isn't offered twice.
  const [used, setUsed] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const usedIds = used.key === itemKey ? used.ids : [];
  // Quick-check options the student tapped, per message.
  const [picked, setPicked] = useState<Record<string, string>>({});

  // The cat reacts: a hop for a right answer, a tilt for a wrong one or a call for help.
  const [reaction, setReaction] = useState<CatReaction | null>(null);
  const [seenStatus, setSeenStatus] = useState({ key: itemKey, status });
  if (seenStatus.key !== itemKey || seenStatus.status !== status) {
    setSeenStatus({ key: itemKey, status });
    if (seenStatus.key === itemKey && status === "right")
      setReaction({ pose: "cheer", move: "hop", line: t("copilotChat.cat.right"), id: Date.now() });
    else if (seenStatus.key === itemKey && status === "wrong")
      setReaction({ pose: "think", move: "tilt", line: t("copilotChat.cat.wrong"), id: Date.now() });
    else setReaction(null);
  }

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizing.current) return;
      e.preventDefault();
      const w = window.innerWidth - e.clientX;
      setWidth(Math.min(Math.max(w, 380), Math.round(window.innerWidth * 0.75)));
    };
    const onUp = () => {
      resizing.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: still ? "auto" : "smooth" });
  }, [messages, busy]);

  /**
   * Sends `text` (what the student's bubble shows). `opts.message` is what the
   * copilot gets instead, `opts.intent` a Hint / Why?; `opts.hint` numbers a
   * hint on the ladder. The intent goes through the answer guard first.
   */
  const send = useCallback(
    async (text: string, opts: { intent?: "hint" | "why"; message?: string; hint?: number } = {}) => {
      if (!text.trim()) return;
      const intent = safeIntent(opts.intent, status);
      const hint = intent === "hint" ? (opts.hint ?? hintsGiven + 1) : undefined;
      if (hint) setHints({ key: itemKey, n: hint });
      if (intent === "hint") setReaction({ pose: "think", move: "tilt", line: t("copilotChat.cat.hint"), id: Date.now() });
      // Sending while an answer is still coming in interrupts it.
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;
      setInput("");
      setBusy(true);
      const pendingChatId = activeChat ?? "pending";
      const userMsg: ChatMessage = {
        id: nextId(),
        chatId: pendingChatId,
        role: "user",
        parts: [{ kind: "text", id: nextId(), text, done: true }],
      };
      const assistantId = nextId();
      let streamedRef: () => string = () => "";
      setMessages((prev) => [
        ...prev,
        userMsg,
        { id: assistantId, chatId: pendingChatId, role: "assistant", parts: [], hint },
      ]);
      try {
        let conversationId = activeChat;
        if (!conversationId) {
          const conv = await createConversation(
            workspaceId,
            undefined,
            studySessionId,
          );
          conversationId = conv.id;
          setChats((prev) => [...prev, conv]);
          setMessages((prev) =>
            prev.map((m) =>
              m.chatId === pendingChatId ? { ...m, chatId: conv.id } : m,
            ),
          );
          setActiveChat(conv.id);
        }
        const streamPartId = nextId();
        let streamed = "";
        streamedRef = () => streamed;
        let toolStatus = "";
        const paintStream = () => {
          const textSoFar = streamed;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    parts: [
                      {
                        kind: "text",
                        id: streamPartId,
                        text: textSoFar,
                        done: false,
                        status: toolStatus || undefined,
                      },
                    ],
                  }
                : m,
            ),
          );
        };
        const result = await askCopilotStream(
          {
            workspaceId,
            conversationId,
            // A Hint / Why? tap sends its intent; the server words the question
            // unless the chip has its own wording (hint 2 and 3).
            message: intent ? opts.message : (opts.message ?? text),
            intent,
            documentContent: context,
            availableWidgets,
            activity,
            page,
          },
          (delta) => {
            streamed += delta;
            toolStatus = "";
            paintStream();
          },
          (label) => {
            toolStatus = label;
            paintStream();
          },
          controller.signal,
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  parts: [
                    ...buildToolParts(result.toolCalls),
                    {
                      kind: "text",
                      id: streamPartId,
                      text: result.answer,
                      done: true,
                    },
                    ...buildAidParts(result),
                  ],
                }
              : m,
          ),
        );
        if (result.sessionModified && studySessionId) {
          queryClient.invalidateQueries({
            queryKey: ["study-session", studySessionId],
          });
        }
      } catch (err) {
        if (controller.signal.aborted) {
          // Keep what was said so far, marked as cut off.
          const partial = streamedRef().trim();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    parts: [
                      {
                        kind: "text",
                        id: nextId(),
                        text: partial ? `${partial} …` : `*${t("misc.copilotStopped")}*`,
                        done: true,
                      },
                    ],
                  }
                : m,
            ),
          );
          if (inFlight.current === controller) {
            inFlight.current = null;
            setBusy(false);
          }
          return;
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  parts: [
                    {
                      kind: "text",
                      id: nextId(),
                      text:
                        err instanceof Error
                          ? err.message
                          : t("misc.somethingWentWrong"),
                      done: true,
                    },
                  ],
                }
              : m,
          ),
        );
      }
      if (inFlight.current === controller) {
        inFlight.current = null;
        setBusy(false);
      }
    },
    [
      activeChat,
      workspaceId,
      context,
      studySessionId,
      activity,
      page,
      queryClient,
      t,
      status,
      itemKey,
      hintsGiven,
    ],
  );

  const autoSent = useRef(false);
  useEffect(() => {
    if (!initialPrompt || autoSent.current || chatsLoading || hydrating || busy) return;
    autoSent.current = true;
    void send(initialPrompt);
  }, [initialPrompt, chatsLoading, hydrating, busy, send]);

  // A Hint / Why? tap: once per id, after any history has loaded.
  const askedId = useRef<number | null>(null);
  useEffect(() => {
    if (!ask || !open || askedId.current === ask.id || chatsLoading || hydrating) return;
    askedId.current = ask.id;
    const prepared = ask.prepare ? ask.prepare().catch(() => {}) : Promise.resolve();
    // A second Hint tap on the same question climbs the ladder.
    const n = hintsGiven + 1;
    void prepared.then(() => {
      // "Why?" on the question is the why chip, asked: what is offered next is "Try one like it".
      if (ask.intent === "why") setUsed((u) => ({ key: itemKey, ids: [...(u.key === itemKey ? u.ids : []), ...WHY_CHIPS] }));
      return send(
        ask.intent === "hint" && n > 1
          ? (item?.number ? t("copilotChat.hint.askN").replace("{q}", String(item.number)) : t("copilotChat.hint.ask")).replace("{n}", String(n))
          : ask.label,
        {
          intent: ask.intent,
          message: ask.intent === "hint" ? hintMessage(n) : undefined,
          hint: ask.intent === "hint" ? Math.min(n, MAX_HINTS) : undefined,
        },
      );
    });
  }, [ask, open, chatsLoading, hydrating, send, hintsGiven, item?.number, itemKey, t]);

  const chatMessages = messages.filter(
    (m) => (m.chatId ?? "pending") === (activeChat ?? "pending"),
  );

  const newChat = async () => {
    try {
      const conv = await createConversation(
        workspaceId,
        undefined,
        studySessionId,
      );
      setChats((prev) => [...prev, conv]);
      setActiveChat(conv.id);
    } catch (err) {
      // keep current chat; the next send retries conversation creation
      toastError(err, t("misc.couldntStartChat"));
    }
  };

  if (!open) return null;

  const inSession = !!studySessionId;
  const replied = chatMessages.some((m) => m.role === "assistant" && m.parts.some((p) => p.kind === "text" && p.done));
  const chips = chipsFor({ status, hintsGiven, replied, inSession, used: usedIds });
  const lastAssistant = [...chatMessages].reverse().find((m) => m.role === "assistant");
  // The student sees the chip in their language; the copilot still gets the
  // English request from chipsFor (an intent chip without wording lets the
  // server word it), so the answer guard sees the same chips in every language.
  const chipLabel = (c: Chip) => localChipLabel(c, t);
  const tapChip = (c: Chip) => {
    setUsed({ key: itemKey, ids: [...usedIds, c.id] });
    void send(chipLabel(c), { intent: c.intent, message: c.message ?? (c.intent ? undefined : c.label) });
  };
  // "…question 3" when the item has a number, "…this question" when not.
  const aboutItem = (key: string) =>
    item?.number ? t(`${key}N`).replace("{n}", String(item.number)) : t(`${key}This`);
  // The question on screen, never one left from an earlier Hint (lib/copilot-chat.ts).
  const pinned = pinnedQuestion({ item, ask, questionN: t("copilotChat.questionN"), thisQuestion: t("copilotChat.thisQuestion") });
  const catLine = busy
    ? t("misc.thinking")
    : reaction?.line ??
      (!inSession || status === "none"
        ? t("copilotChat.cat.idle")
        : status === "wrong"
          ? t("copilotChat.cat.wrong")
          : status === "right"
            ? aboutItem("copilotChat.cat.got")
            : aboutItem("copilotChat.cat.idle"));
  const catPose: MascotPose = busy ? "think" : reaction?.pose ?? (status === "right" ? "cheer" : status === "wrong" ? "think" : "wave");
  // A quick check waiting for a tap: its options are the next step, so the chips wait.
  const lastText = lastAssistant?.parts.find((p): p is TextPart => p.kind === "text");
  const awaitingPick = !!lastAssistant && !picked[lastAssistant.id] && !!lastText?.done && !!parseQuickCheck(lastText.text);

  return (
    <div
      className={cn(
        "flex flex-col bg-card border-border min-h-0",
        variant === "page"
          ? "relative mx-auto h-full w-full max-w-3xl flex-1"
          : sheet
            ? // Phones: the bottom half only, so the question above stays readable; it rides up with the keyboard.
              "max-sm:fixed max-sm:inset-x-0 max-sm:bottom-[var(--kb,0px)] max-sm:z-50 max-sm:h-[52dvh] max-sm:w-full max-sm:rounded-t-[22px] max-sm:border-t max-sm:shadow-[0_-18px_40px_-20px_rgba(0,0,0,0.35)] sm:relative sm:self-stretch sm:shrink-0 sm:border-l sm:w-[var(--copilot-width)] sm:min-w-[380px]"
            : // Phones: full screen; the bottom padding keeps the input above the keyboard.
              "max-sm:fixed max-sm:inset-0 max-sm:z-50 max-sm:w-full max-sm:pb-[var(--kb,0px)] sm:relative sm:self-stretch sm:shrink-0 sm:border-l sm:w-[var(--copilot-width)] sm:min-w-[380px]",
      )}
      data-copilot={sheet ? "sheet" : "panel"}
      style={
        variant === "page"
          ? undefined
          : ({ "--copilot-width": width ? `${width}px` : newUi ? "380px" : "40vw", "--kb": `${keyboard}px` } as React.CSSProperties)
      }
    >
      {/* Resize handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("misc.resizeCopilot")}
        onMouseDown={() => {
          resizing.current = true;
          document.body.style.cursor = "col-resize";
          document.body.style.userSelect = "none";
        }}
        className={cn("absolute left-0 inset-y-0 w-1.5 -translate-x-1/2 cursor-col-resize z-10 hover:bg-accent/40 active:bg-accent/60 transition-colors max-sm:hidden", variant === "page" && "hidden")}
      />
      {/* Header: the cat, who it is, and what it's doing right now. */}
      <div className={cn("flex h-14 shrink-0 items-center gap-2.5 border-b border-border pl-3 pr-2", variant === "page" && "hidden")}>
        <span className="grid size-10 shrink-0 place-items-end justify-center overflow-hidden rounded-full bg-[var(--accent-tint,var(--accent-soft))]" aria-hidden>
          <Mascot
            key={reaction?.id ?? (busy ? "busy" : "idle")}
            pose={catPose}
            className={cn(
              "h-9 translate-y-1",
              busy ? "animate-cat-bob-small" : reaction?.move === "hop" ? "animate-cat-hop" : reaction?.move === "tilt" ? "animate-cat-tilt" : undefined,
            )}
          />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-[15px] font-bold">Scribe</p>
          <p className="truncate text-[12.5px] text-muted-foreground" role="status" aria-live="polite">
            {catLine}
          </p>
        </div>
        <div className={cn("flex items-center gap-1 min-w-0 overflow-x-auto", newUi && "hidden")}>
          {chatsLoading &&
            [0, 1].map((i) => (
              <span
                key={i}
                className="h-5 w-14 rounded-full bg-muted animate-pulse shrink-0"
              />
            ))}
          {chats.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveChat(c.id)}
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0",
                c.id === activeChat
                  ? "bg-foreground text-background"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {c.title}
            </button>
          ))}
          <button
            type="button"
            aria-label={t("misc.newChat")}
            onClick={() => void newChat()}
            className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("copilotChat.close")}
          className={cn("grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground", variant === "page" && "hidden")}
        >
          {newUi ? <PanelRightClose className="h-[18px] w-[18px]" /> : <X className="h-4 w-4" />}
        </button>
      </div>

      {pinned && <PinnedQuestion text={pinned} status={status} />}

      {/* Messages */}
      <div
        ref={scrollRef}
        data-copilot-scroll
        className={cn("flex-1 overflow-y-auto overflow-x-hidden px-3.5 py-4 sm:px-4", variant === "page" && "px-0 py-6")}
      >
        {chatMessages.length === 0 && hydrating && (
          <div className="flex flex-col gap-3 px-1 pt-2" aria-busy="true">
            <div className="h-10 w-3/5 animate-pulse rounded-2xl bg-muted" />
            <div className="ml-auto h-9 w-1/2 animate-pulse rounded-2xl bg-muted" />
            <div className="h-14 w-4/5 animate-pulse rounded-2xl bg-muted" />
          </div>
        )}
        {chatMessages.length === 0 && !hydrating && (
          <EmptyState
            newUi={newUi}
            inSession={inSession}
            status={status}
            aboutItem={aboutItem}
            chipLabel={chipLabel}
            chips={inSession ? chips : WORKSPACE_SUGGESTIONS.map((s) => ({ id: s, label: s }))}
            onChip={tapChip}
            fallbackBlurb={`${context ? `${context} — ` : ""}${t("misc.copilotEmptyBlurb")}`}
            fallbackTitle={t("misc.copilotEmptyTitle")}
          />
        )}

        <div className="flex flex-col gap-4">
          {chatMessages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className="flex justify-end pl-10">
                <div
                  className={cn(
                    "max-w-full rounded-[18px] rounded-br-[6px] bg-accent px-3.5 py-2 text-[14.5px] font-medium leading-snug text-accent-foreground [overflow-wrap:anywhere]",
                    !msg.history && "animate-chat-pop",
                  )}
                  style={{ transformOrigin: "bottom right" }}
                >
                  {msg.parts[0].kind === "text" && <InlineMarkdown text={msg.parts[0].text} />}
                </div>
              </div>
            ) : (
              <AssistantMessage
                key={msg.id}
                msg={msg}
                newUi={newUi}
                latest={msg === lastAssistant}
                picked={picked[msg.id]}
                onPick={(letter, text) => {
                  setPicked((p) => ({ ...p, [msg.id]: letter }));
                  void send(`${letter}) ${text}`, { message: letter });
                }}
              />
            ),
          )}
          {/* Chips under the latest reply: follow-ups and what to do next. */}
          {chatMessages.length > 0 && !busy && !awaitingPick && chips.length > 0 && (
            <div className="flex flex-wrap gap-2 pl-9" aria-label={t("copilotChat.suggestions")}>
              {chips.map((c, i) => {
                const Icon = chipIcon(c);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => tapChip(c)}
                    className={cn(
                      "chat-chip animate-chat-pop inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold",
                      c.intent === "hint"
                        ? "border-accent/40 bg-[var(--accent-tint,var(--accent-soft))] text-accent-dim"
                        : "border-border bg-card text-foreground hover:border-accent/40 hover:bg-[var(--accent-tint,var(--accent-soft))]",
                    )}
                    style={{ "--i": i + 1 } as React.CSSProperties}
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden />
                    {chipLabel(c)}
                  </button>
                );
              })}
            </div>
          )}
          {chatMessages.length > 0 && !busy && status === "unanswered" && hintsGiven >= MAX_HINTS && (
            <p className="pl-9 text-[12.5px] text-muted-foreground">
              {t("copilotChat.hint.allUsed").replace("{max}", String(MAX_HINTS))}
            </p>
          )}
        </div>
      </div>

      {/* Input */}
      <div className={cn("shrink-0 border-t border-border px-3 pb-3 pt-2.5", variant === "page" && "border-t-0 px-0 pb-6 pt-2")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className={cn(
            inputBoxClass,
            "items-end gap-2 rounded-[18px] border-2 py-1.5 pl-3.5 pr-1.5 transition-colors focus-within:border-accent/60",
          )}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            // Grows a little for a pre-filled prompt so it can be read before sending.
            rows={Math.min(4, Math.max(1, Math.ceil(input.length / 52)))}
            aria-label={t("misc.copilotPlaceholder")}
            placeholder={inSession && status !== "none" ? aboutItem("copilotChat.placeholder") : t("misc.copilotPlaceholder")}
            // 16px on phones so iOS doesn't zoom into the field.
            className={cn(bareInputClass, "resize-none py-1.5 text-[16px] sm:text-[14.5px]")}
          />
          {busy && !input.trim() ? (
            <button
              type="button"
              onClick={stop}
              aria-label={t("misc.copilotStop")}
              title={t("misc.copilotStop")}
              className="chat-chip flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
            >
              <Square className="h-3.5 w-3.5" fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label={busy ? t("misc.copilotInterrupt") : t("misc.send")}
              className="chat-chip flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground disabled:opacity-30"
            >
              <ArrowUp className="h-[18px] w-[18px]" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

/**
 * Before the first message: what Scribe can do for this question right now,
 * as big tappable chips. Before an answer it promises not to give it away.
 */
function EmptyState({
  newUi,
  inSession,
  status,
  aboutItem,
  chipLabel,
  chips,
  onChip,
  fallbackTitle,
  fallbackBlurb,
}: {
  newUi: boolean;
  inSession: boolean;
  status: ItemStatus;
  /** "…question 3" or "…this question", from a key with N / This variants. */
  aboutItem: (key: string) => string;
  chipLabel: (c: Chip) => string;
  chips: Chip[];
  onChip: (c: Chip) => void;
  fallbackTitle: string;
  fallbackBlurb: string;
}) {
  const { t } = useI18n();
  const copy: Record<ItemStatus, { title: string; blurb: string; pose: MascotPose }> = {
    unanswered: { title: aboutItem("copilotChat.empty.unanswered"), blurb: t("copilotChat.empty.unansweredBlurb"), pose: "pencil" },
    wrong: { title: t("copilotChat.empty.wrong"), blurb: t("copilotChat.empty.wrongBlurb"), pose: "think" },
    right: { title: t("copilotChat.empty.right"), blurb: t("copilotChat.empty.rightBlurb"), pose: "cheer" },
    answered: { title: aboutItem("copilotChat.empty.answered"), blurb: t("copilotChat.empty.answeredBlurb"), pose: "book" },
    none: { title: t("copilotChat.empty.none"), blurb: t("copilotChat.empty.noneBlurb"), pose: "pencil" },
  };
  const c = inSession ? copy[status] : null;
  return (
    <div className="animate-chat-pop flex flex-col items-center gap-4 pt-4 text-center">
      {newUi ? (
        <Mascot pose={c?.pose ?? "pencil"} className="cat-float pointer-events-none mx-auto block h-20" />
      ) : (
        <Image
          src="/illustrations/bot.png"
          alt=""
          width={160}
          height={160}
          className="pointer-events-none mx-auto h-20 w-20 select-none object-contain"
        />
      )}
      <div className="max-w-[300px]">
        <p className="text-[17px] font-bold leading-snug">{c?.title ?? (newUi ? t("copilotChat.empty.newUi") : fallbackTitle)}</p>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{c?.blurb ?? fallbackBlurb}</p>
      </div>
      <div className="flex w-full flex-col gap-2" aria-label={t("copilotChat.suggestions")}>
        {chips.map((chip, i) => {
          const Icon = chipIcon(chip);
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onChip(chip)}
              className={cn(
                "chat-chip animate-chat-pop flex min-h-12 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-[14px] font-semibold",
                i === 0
                  ? "border-accent/40 bg-[var(--accent-tint,var(--accent-soft))] text-foreground"
                  : "border-border bg-card text-foreground hover:border-accent/40",
              )}
              style={{ "--i": i + 1 } as React.CSSProperties}
            >
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", i === 0 ? "bg-accent text-accent-foreground" : "bg-muted text-accent-dim")}>
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">{chipLabel(chip)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Three hopping dots in a Scribe bubble; with a tool label when Scribe is looking something up. */
function TypingBubble({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="animate-chat-pop inline-flex items-center gap-2.5 rounded-[18px] rounded-tl-[6px] bg-[var(--accent-tint,var(--accent-soft))] px-4 py-3" role="status" aria-label={label ?? t("copilotChat.typing")}>
      <span className="flex items-center gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-dot size-2 rounded-full bg-accent" style={{ "--i": i } as React.CSSProperties} />
        ))}
      </span>
      {label && <span className="text-[13px] font-semibold text-muted-foreground">{label}…</span>}
    </div>
  );
}

/**
 * One Scribe turn: what it looked up (quiet lines), then the reply cut into
 * short bubbles that spring in one after another, embeds, and a lettered
 * quick-check question as buttons. A hint is labelled with its rung.
 */
function AssistantMessage({
  msg,
  newUi,
  latest,
  picked,
  onPick,
}: {
  msg: ChatMessage;
  newUi: boolean;
  latest: boolean;
  picked?: string;
  onPick: (letter: string, text: string) => void;
}) {
  const { t } = useI18n();
  const textPart = msg.parts.find((p): p is TextPart => p.kind === "text");
  const waiting = msg.parts.length === 0 || (!!textPart && !textPart.done && !textPart.text);
  const check = textPart?.done && latest ? parseQuickCheck(textPart.text) : null;
  return (
    <div className="flex gap-2">
      {newUi ? (
        <span className="mt-0.5 grid size-7 shrink-0 place-items-end justify-center overflow-hidden rounded-full bg-[var(--accent-tint,var(--accent-soft))]" aria-hidden>
          <Mascot pose={msg.hint ? "think" : "wave"} className={cn("h-[26px] translate-y-0.5", waiting && "animate-cat-bob-small")} />
        </span>
      ) : (
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent" aria-hidden>
          <Sparkles className="size-3.5" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <span className="sr-only">Scribe:</span>
        {waiting && <TypingBubble label={textPart?.status} />}
        {msg.parts.map((part) =>
          part.kind === "tool" ? (
            <div key={part.id} className="w-full">
              <ToolCallChip part={part} />
            </div>
          ) : part.kind === "embed" ? (
            <div key={part.id} className="w-full">
              {part.embed === "equation" ? (
                <EquationEmbed latex={part.latex} caption={part.caption} />
              ) : part.embed === "graph" ? (
                <GraphEmbed data={part.graph} />
              ) : part.embed === "widget" ? (
                <InteractiveWidget id={part.widget} />
              ) : part.embed === "html" ? (
                <HtmlWidget html={part.html} title={part.title} surface="copilot_visualization" />
              ) : (
                <CitationEmbed data={part.citation} />
              )}
            </div>
          ) : !part.text ? null : (
            <ReplyBubbles key={part.id} part={part} hint={msg.hint} check={check} animate={!msg.history} />
          ),
        )}
        {check && (
          <div className="animate-chat-pop w-full rounded-2xl border border-border bg-card p-2.5" style={{ "--i": 2 } as React.CSSProperties}>
            <p className="px-1 pb-2 text-[12.5px] font-semibold text-muted-foreground">{picked ? t("copilotChat.check.sent") : t("copilotChat.check.tap")}</p>
            <div className="flex flex-col gap-1.5">
              {check.options.map((o) => (
                <button
                  key={o.letter}
                  type="button"
                  disabled={!!picked}
                  onClick={() => onPick(o.letter, o.text)}
                  className={cn(
                    "chat-chip flex min-h-11 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-[14.5px]",
                    picked === o.letter
                      ? "border-accent bg-[var(--accent-tint,var(--accent-soft))]"
                      : "border-border hover:border-accent/50 disabled:opacity-55",
                  )}
                >
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold", picked === o.letter ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
                    {picked === o.letter ? <Check className="size-3.5" /> : o.letter}
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <InlineMarkdown text={o.text} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ReplyBubbles({ part, hint, check, animate }: { part: TextPart; hint?: number; check: QuickCheck | null; animate: boolean }) {
  const { t } = useI18n();
  const text = check ? [check.stem, check.after].filter(Boolean).join("\n\n") : part.text;
  const chunks = chunkReply(text);
  return (
    <>
      {chunks.map((chunk, i) => {
        const last = i === chunks.length - 1;
        return (
          <div
            key={i}
            className={cn(
              "max-w-full rounded-[18px] px-3.5 py-2.5 text-[14.5px] leading-relaxed text-foreground [overflow-wrap:anywhere]",
              i === 0 ? "rounded-tl-[6px]" : "",
              hint ? "border border-accent/25 bg-[var(--accent-tint,var(--accent-soft))]" : "bg-muted/70",
              animate && "animate-chat-pop",
            )}
            style={{ "--i": i, transformOrigin: "top left" } as React.CSSProperties}
          >
            {hint && i === 0 && (
              <p className="mb-1 flex items-center gap-1.5 text-[12.5px] font-bold text-accent-dim">
                <Lightbulb className="size-3.5" aria-hidden />
                {t("copilotChat.hint.label").replace("{n}", String(hint)).replace("{max}", String(MAX_HINTS))}
                <span className="ml-1 flex gap-1" aria-hidden>
                  {Array.from({ length: MAX_HINTS }, (_, k) => (
                    <span key={k} className={cn("h-1.5 w-3 rounded-full", k < hint ? "bg-accent" : "bg-accent/20")} />
                  ))}
                </span>
              </p>
            )}
            {/* While streaming, the caret sits at the end of the last line (chat-caret, globals.css). */}
            <StreamingContent streaming={!part.done}>
              <MarkdownText text={chunk} className={cn("block space-y-2", last && !part.done && !part.status && "chat-caret")} />
            </StreamingContent>
            {last && !part.done && part.status && (
              <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-muted-foreground" role="status">
                <span className="size-1.5 shrink-0 rounded-full bg-accent animate-pulse-dot" aria-hidden />
                <span className="animate-shimmer">{part.status}…</span>
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}

/**
 * Phones: how much of the layout viewport the on-screen keyboard covers, so
 * the input can sit above it (iOS lays the keyboard over fixed elements).
 */
function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!active || !vv) return;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return active ? inset : 0;
}

/**
 * Opens Copilot. New UI: an edge tab on tablets and up; on phones the tab
 * would cover the right edge of the content, so it is hidden there and the
 * player's top bar shows the `compact` button instead.
 */
export function CopilotTrigger({
  onClick,
  compact = false,
  bubble,
  nudge = 0,
}: {
  onClick: () => void;
  compact?: boolean;
  /** New UI edge tab only: the "Stuck? Tap me" bubble, when the page wants it shown. */
  bubble?: { onDismiss: () => void; avoid: RefObject<HTMLElement | null> };
  /** Bumped to make the cat tab bounce (a wrong answer, the bubble showing); 0 is still. */
  nudge?: number;
}) {
  const tabRef = useRef<HTMLButtonElement>(null);
  const { t } = useI18n();
  const newUi = useNewUi();
  if (compact) {
    if (!newUi) return null;
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={t("misc.askScribe")}
        title={t("misc.askScribe")}
        className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-accent-soft hover:bg-muted sm:hidden"
      >
        <Mascot key={nudge} pose="wave" className={cn("mt-1.5 h-8", nudge > 0 && "animate-cat-hop")} />
      </button>
    );
  }
  if (newUi) {
    return (
      <>
      {bubble && <CopilotBubble tabRef={tabRef} avoid={bubble.avoid} onOpen={onClick} onDismiss={bubble.onDismiss} />}
      <button
        ref={tabRef}
        key={nudge}
        type="button"
        onClick={onClick}
        aria-label={t("misc.askScribe")}
        // Sits against the docked calculator when there is one, not under it; bounces on a nudge.
        className={cn(
          "fixed right-[var(--calc-dock,0px)] top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 border-border bg-card px-2 py-3 shadow-md hover:bg-muted max-sm:hidden",
          nudge > 0 && "animate-tab-nudge",
        )}
      >
        <Mascot pose="wave" className="cat-wiggle h-9" />
        <PanelRightOpen className="h-4 w-4 text-muted-foreground" />
      </button>
      </>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-5 right-5 z-40 flex items-center gap-2 h-11 pl-4 pr-5 rounded-full bg-accent text-accent-foreground font-semibold text-sm hover:bg-accent-dim active:scale-95 transition-all"
    >
      <Sparkles className="h-4 w-4" />
      {t("misc.askScribe")}
    </button>
  );
}

/** Where the cat's face sits on the edge tab: border + py-3 + half the h-9 cat. */
const TAB_CAT_CENTER = 1 + 12 + 18;

/**
 * A speech bubble from the cat on the edge tab: tapping it opens Copilot, the ×
 * dismisses it. It only renders when it fits in the gutter between the content
 * column and the tab (wrapping to two lines in a narrow one); otherwise it stays
 * away rather than cover the question.
 */
function CopilotBubble({
  tabRef,
  avoid,
  onOpen,
  onDismiss,
}: {
  tabRef: RefObject<HTMLButtonElement | null>;
  avoid: RefObject<HTMLElement | null>;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  const [pos, setPos] = useState<{ right: number; top: number; maxWidth: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const tab = tabRef.current?.getBoundingClientRect();
      const column = avoid.current?.getBoundingClientRect();
      // The tab is display:none on phones: no tab, no bubble.
      if (!tab || !tab.width || !column) return setPos(null);
      const room = bubbleRoom(column.right, tab.left);
      if (room === null) return setPos(null);
      setPos({ right: window.innerWidth - tab.left + BUBBLE_GAP, top: tab.top + TAB_CAT_CENTER, maxWidth: room });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [tabRef, avoid]);

  if (!pos) return null;
  return (
    <div
      data-copilot-bubble
      style={{ right: pos.right, top: pos.top, maxWidth: pos.maxWidth }}
      className="animate-bubble-in fixed z-40 flex -translate-y-1/2 items-center rounded-2xl border border-border bg-card shadow-[0_14px_34px_-18px_rgba(0,0,0,0.35)] max-sm:hidden"
    >
      <button
        type="button"
        onClick={onOpen}
        className="rounded-l-2xl py-2.5 pl-4 pr-1 text-left text-[14px] font-bold leading-tight text-foreground hover:text-foreground/80"
      >
        {t("misc.copilotBubble")}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("misc.copilotBubbleDismiss")}
        className="mr-1 grid size-8 shrink-0 place-items-center rounded-full text-faint hover:bg-muted hover:text-foreground"
      >
        <X className="size-3.5" />
      </button>
      {/* The tail, toward the cat. */}
      <span
        aria-hidden
        className="absolute -right-[6px] top-1/2 size-3 -translate-y-1/2 rotate-45 border-r border-t border-border bg-card"
      />
    </div>
  );
}

/**
 * The question the chat is about, pinned above it: a "Question 3" tag, then
 * the question with its maths rendered, three lines at most (tap for all of
 * it). The clamp is on the inner text (padding on an element with line-clamp
 * shows a sliver of the next line).
 */
function PinnedQuestion({ text, status }: { text: string; status: ItemStatus }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  // "Question 3 · A parcel classifier…" ("Pregunta 3 · …", "第 3 题 · …"): the
  // short label before the first " · " as a tag, the question after it.
  const m = text.match(/^([^·\n]{1,24}?)\s+·\s+([\s\S]*)$/);
  const tag = status === "right" ? t("copilotChat.gotIt") : status === "wrong" ? t("copilotChat.notYet") : null;
  return (
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      className="shrink-0 border-b border-border bg-card px-3.5 py-3 text-left transition-colors hover:bg-muted/50 sm:px-4"
      data-pinned
    >
      <span className="mb-1 flex items-center gap-1.5">
        <span className="rounded-full bg-[var(--accent-tint,var(--accent-soft))] px-2 py-0.5 text-[12px] font-bold text-accent-dim">
          {m ? m[1] : t("copilotChat.thisQuestion")}
        </span>
        {tag && (
          <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-bold", status === "right" ? "bg-green-50 text-green-700" : "bg-rose-50 text-rose-700")}>
            {tag}
          </span>
        )}
      </span>
      <span className={cn("block text-[14px] font-medium leading-[1.5] text-foreground [overflow-wrap:anywhere]", !open && "line-clamp-3")}>
        <InlineMarkdown text={m ? m[2] : text} />
      </span>
    </button>
  );
}
