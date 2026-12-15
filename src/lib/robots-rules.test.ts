import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROBOTS_DISALLOW, robotsAllows } from "./robots-rules";
import { quick5Path } from "./notes-public/quick5";
import { coursePath, topicPath, unitPath } from "./notes-public/slug";
import { notesSitemapEntries } from "./notes-public/sitemap";

/** The rules app/robots.ts serves (it can't be imported here: it reads the sitemap from the API). */
const RULES = { allow: ["/"], disallow: ROBOTS_DISALLOW };
const allowed = (path: string) => robotsAllows(path, RULES);

const water = topicPath("ib-biology", { id: "a1-1", name: "Water" });

test("crawlers never fetch a topic's Quick 5 with no account (it starts one on load)", () => {
  assert.equal(quick5Path(water), "/notes/ib-biology/a1-1-water/quick5");
  for (const path of [
    quick5Path(water),
    quick5Path(topicPath("ap-calculus-ab", { id: "1-1", name: "Limits & continuity" })),
    // Old ids and stale slugs redirect to the canonical Quick 5; blocked before that too.
    "/notes/ib-biology/a1-1/quick5",
    `${quick5Path(water)}/`,
    `${quick5Path(water)}?utm_source=x`,
  ]) {
    assert.equal(allowed(path), false, path);
  }
});

test("the note pages themselves stay crawlable", () => {
  for (const path of [
    "/",
    "/notes",
    coursePath("ib-biology"),
    unitPath("ib-biology", { id: "a", name: "Unity and diversity" }),
    water,
    topicPath("ib-chemistry", { id: "r2-1", name: "Quick reactions" }),
    "/notes/sitemap/0.xml",
    "/pricing",
  ]) {
    assert.equal(allowed(path), true, path);
  }
  const rows = [
    { courseId: "ib-biology", unitId: "a", unitName: "Unity and diversity", topicId: "a1-1", topicName: "Water", note: "reviewed" as const, questionCount: 10, updatedAt: null },
    { courseId: "ib-biology", unitId: "a", unitName: "Unity and diversity", topicId: "a1-2", topicName: "Nucleic acids", note: "checked" as const, questionCount: 8, updatedAt: null },
  ];
  for (const { path } of notesSitemapEntries([{ id: "ib-biology", checkedLabel: true }], rows)) {
    assert.equal(allowed(path), true, `in the sitemap but blocked: ${path}`);
  }
});

test("the private areas stay blocked", () => {
  for (const path of ["/admin", "/workspace/abc/session/s1", "/settings", "/library", "/review", "/verify-email?token=x"]) {
    assert.equal(allowed(path), false, path);
  }
});

test("rule matching follows robots.txt: * is any run, $ ends the URL, the longest rule wins", () => {
  assert.equal(robotsAllows("/a/b/c", { disallow: ["/a/*/c"] }), false);
  assert.equal(robotsAllows("/a/b/cd", { disallow: ["/a/*/c$"] }), true);
  assert.equal(robotsAllows("/a/b/c", { disallow: ["/a/*/c$"] }), false);
  assert.equal(robotsAllows("/axb", { disallow: ["/a.b"] }), true, "regex characters are literal");
  assert.equal(robotsAllows("/a.b", { disallow: ["/a.b"] }), false);
  assert.equal(robotsAllows("/folder/page", { allow: ["/folder/page"], disallow: ["/folder/"] }), true);
  assert.equal(robotsAllows("/folder/page", { allow: ["/folder"], disallow: ["/folder/"] }), false);
});

test("app/robots.ts serves this list", () => {
  const source = readFileSync(new URL("../app/robots.ts", import.meta.url), "utf8");
  assert.match(source, /disallow: \[\.\.\.ROBOTS_DISALLOW\]/);
});
