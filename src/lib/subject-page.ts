/**
 * The subject page's decisions, kept free of framework imports so they can be
 * tested: the one next thing (the band's only primary), the scope of "New
 * session" when nothing is picked, the composer chips that can be offered
 * truthfully, the one review line, and which of the student's files belong
 * to which course topic.
 */

import { translate, type Locale } from "./i18n-registry";
import "./i18n/session-titles";
import "./i18n/subjects";
import { countLabel } from "./plural";

/** A title the app writes itself, in `locale` (the subject's content language; see content-language.ts `titleLanguage`). */
export function sessionTitleText(locale: Locale, key: "title.allTopics" | "title.andMore" | "title.thisSubject" | "title.review", vars: Record<string, string | number> = {}): string {
  return translate(locale, key).replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** "a.pdf + b.pdf", or "a.pdf + 2 more" in `locale` (fr "a.pdf et 2 autres"). */
export function joinedTitle(titles: string[], locale: Locale = "en"): string {
  return titles.length <= 2 ? titles.join(" + ") : sessionTitleText(locale, "title.andMore", { first: titles[0], n: titles.length - 1 });
}

/** `review.summary` (goscribe/server services/review/review.service.ts). */
export type ReviewNextKind = "mistakes" | "review_items" | "cards" | "none";

export interface ReviewNextAction {
  kind: ReviewNextKind;
  count: number;
  workspaceId: string | null;
  via: "mistakes.startPractice" | "studySession.create" | "flashcards.getDueReview" | null;
  label: string;
}

export interface ReviewQueueEntry {
  type: "mistake" | "item" | "card";
  id: string;
  workspaceId: string;
  workspaceTitle: string;
  label: string;
  at: Date | string;
}

export interface ReviewSummary {
  mistakes: number;
  dueItems: number;
  dueCards: number;
  total: number;
  nextAction: ReviewNextAction;
  queue: ReviewQueueEntry[];
}

export interface SubjectSessionInput {
  id: string;
  title: string;
  /** App statuses are lower-case: active | paused | completed | failed. */
  status: string;
  generating: boolean;
  quickStart: boolean;
  createdAt: string;
  activities: { status: string; title: string; estimatedMinutes: number }[];
}

export interface SubjectPlanTask {
  id: string;
  label: string;
  minutes: number;
  status: string;
}

export type SubjectNext =
  | { kind: "loading" }
  | { kind: "mistakes"; count: number; minutes: number }
  | { kind: "plan"; taskId: string; label: string; minutes: number }
  | { kind: "continue"; sessionId: string; title: string; activityTitle: string | null; minutes: number; started: boolean; quick: boolean }
  | { kind: "building"; sessionId: string; title: string }
  | { kind: "review"; review: "review_items" | "cards"; count: number; minutes: number }
  | { kind: "topic"; topicId: string; title: string; course: string }
  | { kind: "quick5"; fromFiles: boolean };

const openActivity = (s: string) => s !== "completed" && s !== "skipped";
/** Mirrors the server's practice round: 8 at most, about 30 s each. */
export const practiceMinutes = (n: number) => Math.max(1, Math.ceil(Math.min(n, 8) / 2));

/**
 * The one thing to do next in this subject, in the same order as Home's
 * action: mistakes first (a two-minute fix), then today's exam-plan task,
 * then work already started, then what is due for review, then the next
 * course topic, then five questions on the subject.
 */
export function pickSubjectNext(input: {
  loading: boolean;
  sessions: SubjectSessionInput[];
  review: Pick<ReviewSummary, "mistakes" | "dueItems" | "dueCards"> | null;
  planTasks: SubjectPlanTask[];
  courseNext: { topicId: string; title: string; course: string } | null;
  materialCount: number;
}): SubjectNext {
  if (input.loading) return { kind: "loading" };
  const mistakes = input.review?.mistakes ?? 0;
  if (mistakes > 0) return { kind: "mistakes", count: mistakes, minutes: practiceMinutes(mistakes) };

  const task = input.planTasks.find((t) => t.status === "planned");
  if (task) return { kind: "plan", taskId: task.id, label: task.label, minutes: Math.max(1, task.minutes) };

  // Oldest unfinished first: carry on where you left off, not the newest thing generated.
  const byStart = [...input.sessions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const ready = byStart.find((s) => s.status !== "completed" && !s.generating && s.activities.some((a) => openActivity(a.status)));
  if (ready) {
    const open = ready.activities.filter((a) => openActivity(a.status));
    return {
      kind: "continue",
      sessionId: ready.id,
      title: ready.title,
      activityTitle: open[0]?.title ?? null,
      minutes: Math.max(1, Math.round(open.reduce((n, a) => n + (a.estimatedMinutes || 0), 0)) || 1),
      started: open.length < ready.activities.length,
      quick: ready.quickStart,
    };
  }
  const building = byStart.find((s) => s.status !== "completed" && s.generating);
  if (building) return { kind: "building", sessionId: building.id, title: building.title };

  const dueItems = input.review?.dueItems ?? 0;
  if (dueItems > 0) return { kind: "review", review: "review_items", count: dueItems, minutes: Math.max(2, Math.ceil(dueItems / 2)) };
  // Due flashcards are never the subject's next thing: reviews are optional
  // and live on the Flashcards page for whoever wants them.

  if (input.courseNext) return { kind: "topic", ...input.courseNext };
  return { kind: "quick5", fromFiles: input.materialCount > 0 };
}

type Translate = (key: string) => string;
const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

/**
 * The strip's copy in the UI's language: one sentence (what), the quieter
 * line under it (why it is this, how long), the one button, and the part of
 * the sentence worth the highlighter (the session, task or topic by name).
 * `t` needs the keys of i18n/subjects.ts and the `home.*` ones of i18n/today.ts.
 */
export function subjectNextCopy(next: Exclude<SubjectNext, { kind: "loading" }>, subject: string, t: Translate): { title: string; meta: string; cta: string; mark: string | null } {
  const min = (m: number) => fill(t("home.min"), { m });
  const line = (...parts: (string | null)[]) => parts.filter(Boolean).join(" · ");
  const one = (n: number) => (n === 1 ? "One" : "");
  switch (next.kind) {
    case "mistakes":
      return {
        title: countLabel(t, "subj.wrong", next.count),
        meta: line(t(`subj.wrongWhy${one(next.count)}`), min(next.minutes)),
        cta: fill(t(`home.fixAny${one(next.count)}`), { n: next.count }),
        mark: null,
      };
    case "plan":
      return { title: fill(t("subj.plan"), { task: next.label }), meta: min(next.minutes), cta: t("home.start"), mark: next.label };
    case "continue":
      if (next.quick) return { title: fill(t("subj.finishFive"), { title: next.title }), meta: min(next.minutes), cta: t("home.continue"), mark: next.title };
      return {
        title: fill(t(next.started ? "subj.carryOn" : "subj.startTitle"), { title: next.title }),
        meta: line(next.activityTitle ? fill(t("subj.nextIs"), { title: next.activityTitle }) : null, next.started ? fill(t("subj.minLeft"), { m: next.minutes }) : min(next.minutes)),
        cta: t(next.started ? "home.continue" : "home.start"),
        mark: next.title,
      };
    case "building":
      return { title: fill(t("subj.written"), { title: next.title }), meta: t("subj.writtenWhy"), cta: t("subj.open"), mark: next.title };
    case "review":
      return next.review === "review_items"
        ? { title: countLabel(t, "subj.due", next.count), meta: line(t(`subj.dueWhy${one(next.count)}`), min(next.minutes)), cta: countLabel(t, "subj.dueCta", next.count), mark: null }
        : { title: countLabel(t, "subj.cards", next.count), meta: min(next.minutes), cta: countLabel(t, "subj.cardsCta", next.count), mark: null };
    case "topic":
      return { title: fill(t("home.nextIn"), { subject: next.course, title: next.title }), meta: line(t("subj.topicWhy"), t("subj.fiveQuestions")), cta: t("home.start"), mark: next.title };
    case "quick5":
      return {
        title: next.fromFiles ? t("subj.fiveNotes") : fill(t("subj.fiveOn"), { subject }),
        meta: line(t("subj.fresh"), min(5)),
        cta: t("subj.fiveCta"),
        mark: next.fromFiles ? null : subject,
      };
  }
}

/**
 * What "New session" studies. Picked files when there are some; with
 * nothing picked, the whole subject (its topics), never silently the first
 * file. Never an empty title, so a course-only subject with no files works.
 * The title is in `locale`, the subject's content language (fr "Optique :
 * tous les thèmes"), like the titles the server writes.
 */
export function newSessionScope(
  input: {
    subject: string;
    picked: string[];
    topics: string[];
    materials: string[];
  },
  locale: Locale = "en",
): { title: string; topics: string } {
  const subject = input.subject.trim() || sessionTitleText(locale, "title.thisSubject");
  if (input.picked.length > 0) {
    const t = input.picked;
    return { title: joinedTitle(t, locale).slice(0, 200), topics: t.join(", ").slice(0, 2000) };
  }
  const scope = input.topics.length ? input.topics : input.materials.length ? input.materials : [subject];
  return { title: sessionTitleText(locale, "title.allTopics", { subject }).slice(0, 200), topics: scope.join(", ").slice(0, 2000) };
}

export type ChipId = "flashcards" | "mistakes";

/**
 * Composer chips that do exactly what they say, and only when they can:
 * a deck from the newest uploaded file (not a Scribe note), and practice of
 * this subject's open mistakes. "Make a study session from everything here"
 * is gone: "New session" does exactly that.
 */
export function subjectChips(input: { latestUploadTitle: string | null; openMistakes: number }): { id: ChipId; label: string }[] {
  const out: { id: ChipId; label: string }[] = [];
  if (input.latestUploadTitle) out.push({ id: "flashcards", label: "Flashcards from my latest upload" });
  if (input.openMistakes > 0) out.push({ id: "mistakes", label: "Explain what I got wrong last time" });
  return out;
}

/**
 * What a chip does: a deck made from that one file (the same path as picking
 * the file and tapping Flashcards), or this subject's mistakes practice.
 */
export function chipAction(id: ChipId, ctx: { workspaceId: string; latestUploadId: string | null }): { kind: "deck"; fileId: string } | { kind: "go"; href: string } | null {
  if (id === "flashcards") return ctx.latestUploadId ? { kind: "deck", fileId: ctx.latestUploadId } : null;
  return { kind: "go", href: `/mistakes/practice?workspace=${encodeURIComponent(ctx.workspaceId)}` };
}

/** The newest uploaded file: what "my latest upload" means. */
export function latestUpload<M extends { id: string; updatedAt: string }>(materials: M[], exclude: (m: M) => boolean = () => false): M | null {
  return [...materials].filter((m) => !exclude(m)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}

/**
 * "3 mistakes · 4 questions", only the parts there are, in the UI's language.
 * Due flashcards are not part of it: reviews are optional and live on the
 * Flashcards page.
 */
export function reviewBreakdown(r: Pick<ReviewSummary, "mistakes" | "dueItems">, t: Translate): string {
  return [r.mistakes ? countLabel(t, "subj.mistakesCount", r.mistakes) : null, r.dueItems ? countLabel(t, "subj.questionsCount", r.dueItems) : null].filter(Boolean).join(" · ");
}

// ---------- the student's files on the course's topics ----------

const STOP = new Set(["and", "the", "of", "in", "a", "an", "to", "for", "on", "with", "notes", "note", "slides", "worksheet", "unit", "chapter", "topic", "pdf", "pptx", "docx"]);

/** Lower-case word stems: "Membranes and membrane transport" → membrane, transport. */
export function stems(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/\.[a-z0-9]{2,4}$/, "")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)),
  );
}

/** Share of the topic's words that `text` also has. */
function overlap(topic: Set<string>, text: Set<string>): number {
  if (topic.size === 0) return 0;
  let hit = 0;
  for (const w of topic) if (text.has(w)) hit += 1;
  return hit / topic.size;
}

/**
 * Which of the student's files go with which course topic: a file whose name
 * names the topic, or the files of an organised-outline topic that matches
 * it. Outline topics that match no course topic come back in `unmatched`,
 * so nothing the student uploaded disappears from the list.
 */
export function filesForCourseTopics<O extends { title: string; fileIds: string[] }>(
  topics: { id: string; name: string }[],
  outline: O[],
  materials: { id: string; title: string }[],
): { byTopic: Map<string, string[]>; unmatched: O[] } {
  const byTopic = new Map<string, string[]>();
  const add = (topicId: string, ids: string[]) => {
    const cur = byTopic.get(topicId) ?? [];
    for (const id of ids) if (!cur.includes(id)) cur.push(id);
    byTopic.set(topicId, cur);
  };
  const topicStems = topics.map((t) => ({ id: t.id, s: stems(t.name) }));
  const best = (text: string) => {
    const s = stems(text);
    let top: { id: string; score: number } | null = null;
    for (const t of topicStems) {
      const score = overlap(t.s, s);
      if (score >= 0.5 && (!top || score > top.score)) top = { id: t.id, score };
    }
    return top?.id ?? null;
  };
  const unmatched: O[] = [];
  for (const o of outline) {
    const hit = best(o.title);
    if (hit) add(hit, o.fileIds);
    else unmatched.push(o);
  }
  for (const m of materials) {
    const hit = best(m.title);
    if (hit) add(hit, [m.id]);
  }
  return { byTopic, unmatched };
}

/**
 * Whether to ask the server for the subject's course progress.
 *  - "wait": the subject has not loaded yet;
 *  - "skip": it is not the student's subject, or it follows no course (most
 *    subjects: the student's own notes), so there is nothing to ask for;
 *  - "ask": it follows a course, or an older server did not say.
 */
export type CourseLookup = "wait" | "skip" | "ask";

export function courseLookup(subject: { courseId?: string | null } | null | undefined): CourseLookup {
  if (subject === undefined) return "wait";
  if (subject === null || subject.courseId === null) return "skip";
  return "ask";
}
