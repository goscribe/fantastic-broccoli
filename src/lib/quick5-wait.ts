/**
 * What the wait screen of a Quick 5 shows when its questions were not
 * written ahead (pregenerated): no question to answer and no slider, just
 * what is happening, in one calm line ("Writing your 5 questions on The
 * binomial theorem…"), and no "1 activity planned" / "1 step" row, since a
 * Quick 5 is one activity. Pure, so the rules are tested.
 */

/** "1.9 The binomial theorem" → "The binomial theorem": the syllabus code is for lists, not for a sentence. */
export function quick5WaitTopic(title: string | null | undefined): string {
  const t = (title ?? "").trim();
  // A code is "1.9", "A2.1", "10.2b" or "C3": digits with a separator, or letters then digits. "3 ways…" is not one.
  const bare = t.replace(/^(?:[A-Z]{0,3}\d+(?:[.\-]\d+)+[a-z]?|[A-Z]{1,3}\d+[a-z]?)[.:)]?\s+(?=\S)/, "").trim();
  return bare || t;
}

/** The status line: "Writing your 5 questions on {topic}…", or without a topic when there is no title. */
export function quick5WaitLine(t: (key: string) => string, title: string | null | undefined): string {
  const topic = quick5WaitTopic(title);
  return topic ? t("quick5Wait.writing").replace("{topic}", topic) : t("quick5Wait.writingThis");
}
