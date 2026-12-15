/**
 * What crawlers may fetch (app/robots.ts writes these into robots.txt).
 * Pure, so the rules are tested (robots-rules.test.ts).
 */

export const ROBOTS_DISALLOW: readonly string[] = [
  "/admin",
  "/workspace/",
  "/folder/",
  "/settings",
  "/shared/",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/restore-account",
  "/accept-invite",
  "/review",
  // The signed-in notes library; the public note pages are /notes.
  "/library",
  // A topic's Quick 5 with no account starts an attempt on the server as soon
  // as the page loads, and search engines run a page's JavaScript, so every
  // crawl used up a signed-out try. The topic page above it is the one to rank.
  "/notes/*/quick5",
];

/** A robots.txt path pattern as a regex: `*` is any run of characters, a final `$` ends the URL. */
function patternRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/**
 * Whether a crawler that follows robots.txt may fetch `path` (with its query
 * string), the way Google and Bing read the rules: the longest matching
 * pattern wins, and Allow wins a tie.
 */
export function robotsAllows(path: string, rules: { allow?: readonly string[]; disallow?: readonly string[] }): boolean {
  let best = { length: -1, allow: true };
  for (const [patterns, allow] of [
    [rules.allow ?? [], true],
    [rules.disallow ?? [], false],
  ] as const) {
    for (const pattern of patterns) {
      if (!pattern || !patternRegex(pattern).test(path)) continue;
      if (pattern.length > best.length || (pattern.length === best.length && allow)) best = { length: pattern.length, allow };
    }
  }
  return best.allow;
}
