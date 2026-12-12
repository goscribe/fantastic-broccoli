import { cache } from "react";
import { publicNotesApi } from "@/lib/api/public-notes";
import { draftsIndexed, isTopicIndexable } from "./seo";

/**
 * Server-side data for the public note pages, memoised per request (metadata
 * and page share one fetch) on top of fetch's ISR cache.
 */
export const getCourses = cache(() => publicNotesApi.courses());
export const getCourse = cache((courseId: string) => publicNotesApi.course(courseId));
export const getTopic = cache((courseId: string, topicId: string) => publicNotesApi.topic(courseId, topicId));
export const getSitemapRows = cache(() => publicNotesApi.sitemap());

/** Whether drafts are indexed for this course's data (see `draftsIndexed`). */
export const indexDrafts = (course: { checkedLabel?: boolean } | null | undefined) => draftsIndexed(course);

/** Topic indexability from a course-outline row of `course`. */
export const rowIndexable =
  (course: { checkedLabel?: boolean } | null | undefined) =>
  (row: { note: "reviewed" | "checked" | "draft" | null; questionCount: number }) =>
    isTopicIndexable({ note: row.note, questionCount: row.questionCount, indexDrafts: indexDrafts(course) });
