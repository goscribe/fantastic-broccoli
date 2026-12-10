"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { coursesApi, type CatalogTopic, type Course, type CourseLevel } from "@/lib/api/courses";
import { emitTreeChanged } from "@/lib/tree-events";
import { isPlanLimitError } from "@/lib/api/plan-limit";
import { launchStart } from "@/lib/pending-start";
import { topicPregenKey } from "@/lib/pregen-on-view";
import { pregeneratedOnView } from "@/components/session/use-pregen-on-view";
import { prepareTopicStart, type TopicStart } from "@/lib/start-step-client";
import { MAX_SELECTED_TOPICS, mixedSessionMinutes } from "@/lib/topic-select";

/**
 * One session over several picked topics of a course (the server reuses or
 * creates the course's subject, so this also adds the subject). A single pick
 * is that topic's usual 5 questions. What is asked first (how long, practice
 * or just study, how confident) is asked on one screen, and passed on.
 */
export async function startPickedTopics(
  input: { courseId: string; topicIds: string[]; level?: CourseLevel; /** Topic names by id, for the start step's title. */ topicNames?: Record<string, string> },
  /** Called once the length is settled and the session is being made. */
  onBuilding?: () => void,
  /** False for a brand-new student's first session: nothing is asked, the defaults apply (see lib/course-first). */
  ask = true,
): Promise<{ workspaceId: string; sessionId: string }> {
  const topicIds = input.topicIds.slice(0, MAX_SELECTED_TOPICS);
  const several = topicIds.length > 1;
  // One screen, before anything is made: how long (several topics, a learner's first sessions), practice or
  // just study, and how confident they are (once per course).
  const step: TopicStart = !ask ? { started: () => {} } : await prepareTopicStart({
    courseId: input.courseId,
    topics: topicIds.map((id) => ({ id, name: input.topicNames?.[id] ?? "" })),
    quickStart: !several,
    durationMinutes: several ? mixedSessionMinutes(topicIds.length) : 15,
    askLength: several,
  });
  onBuilding?.();
  const out = await coursesApi.startTopics({
    courseId: input.courseId,
    topicIds,
    ...(input.level ? { level: input.level } : {}),
    ...(step.durationMinutes ? { durationMinutes: step.durationMinutes } : {}),
    ...(step.mode ? { mode: step.mode } : {}),
    ...(step.startCheck ? { startCheck: step.startCheck } : {}),
  });
  step.started(out.workspaceId);
  return out;
}

/**
 * Starts a Quick 5 on a catalog topic (the server reuses or creates the
 * course's subject); `startMany` does the same for several picked topics as
 * one mixed session. The tap goes straight to the one wait
 * (lib/session-wait.ts): the start step and the start run there, not behind
 * a spinning button. One start at a time.
 */
export function useStartCourseTopic(opts: { onStarted?: (workspaceId: string) => void; onError?: (message: string) => void } = {}) {
  const router = useRouter();
  const started = useRef(false);
  // Navigating away: the guard only stops a double tap (a later visit to this screen is a new one).
  const guard = () => {
    if (started.current) return false;
    started.current = true;
    window.setTimeout(() => (started.current = false), 1500);
    return true;
  };
  /** A refusal the caller handles itself (the notes page sends a locked topic to its paywall). */
  const refused = async (err: unknown): Promise<never> => {
    if (opts.onError && isPlanLimitError(err)) {
      opts.onError((err as Error).message);
      // The caller is leaving for its own page.
      return new Promise<never>(() => {});
    }
    throw err;
  };

  const start = (course: Course, topic: CatalogTopic, level?: CourseLevel, mode?: "quick5" | "session") => {
    if (!guard()) return;
    const quick = mode !== "session";
    launchStart(router, { title: topic.name, quickStart: quick, likelyReady: quick && pregeneratedOnView(topicPregenKey(course.id, topic.id)) }, async (update) => {
      try {
        // One screen first, once per course: practice or just study, and how confident they are (over the wait).
        const step = await prepareTopicStart({
          courseId: course.id,
          topics: [{ id: topic.id, name: topic.name }],
          quickStart: quick,
          durationMinutes: quick ? 15 : 30,
          askLength: false,
        });
        if (step.mode === "study") update({ studyOnly: true, quickStart: false, likelyReady: false });
        const out = await coursesApi.startTopic({
          courseId: course.id,
          topicId: topic.id,
          ...(level ? { level } : {}),
          ...(step.mode ? { mode: step.mode } : mode ? { mode } : {}),
          ...(step.startCheck ? { startCheck: step.startCheck } : {}),
        });
        step.started(out.workspaceId);
        emitTreeChanged();
        opts.onStarted?.(out.workspaceId);
        return out;
      } catch (err) {
        return refused(err);
      }
    });
  };

  /** Several topics picked together: one mixed session over them. */
  const startMany = (course: Course, topics: CatalogTopic[], level?: CourseLevel) => {
    if (topics.length === 0 || !guard()) return;
    const several = topics.length > 1;
    launchStart(router, { title: several ? course.title : topics[0].name, quickStart: !several }, async () => {
      try {
        const out = await startPickedTopics({ courseId: course.id, topicIds: topics.map((x) => x.id), level, topicNames: Object.fromEntries(topics.map((x) => [x.id, x.name])) });
        emitTreeChanged();
        opts.onStarted?.(out.workspaceId);
        return out;
      } catch (err) {
        return refused(err);
      }
    });
  };

  // Nothing spins on the screen that was tapped any more: the wait is the next screen.
  return { start, busyTopicId: null as string | null, busyMode: null as "quick5" | "session" | null, startMany, startingMany: false };
}
