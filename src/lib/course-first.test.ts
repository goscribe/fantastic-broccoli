import { test } from "node:test";
import assert from "node:assert/strict";
import { FIRST_SESSION_DEFAULTS, FIRST_SESSION_QUIET_MS, boardTabs, boardTiles, guessBoard, isFreshStudent, quietStamp } from "./course-first";
import { boardOrder } from "./courses";
import { SKIP_QUIET_MS, skippedRecently } from "./start-check";
import type { CatalogBoard } from "./api/courses";

const c = (id: string, board: CatalogBoard, subject: string) => ({ id, board, subject });
const CATALOGUE = [
  c("ib-biology", "IB", "Biology"),
  c("ib-physics", "IB", "Physics"),
  c("ap-biology", "AP", "Biology"),
  c("ap-calc-ab", "AP", "Mathematics"),
  c("ap-calc-bc", "AP", "Mathematics"),
  c("ap-physics-1", "AP", "Physics"),
  c("aqa-gcse-bio", "GCSE", "Biology"),
  c("aqa-alevel-bio", "A_LEVEL", "Biology"),
];

test("the first screen's board is guessed from the time zone, then the browser language", () => {
  const guess = (locale: string, tz: string) => guessBoard({ courses: CATALOGUE, order: boardOrder(locale, tz), lead: [] });
  assert.equal(guess("en-US", "America/Chicago"), "AP");
  assert.equal(guess("en-US", "Europe/London"), "GCSE"); // a UK student with a US-English browser
  assert.equal(guess("en-GB", "UTC"), "GCSE");
  assert.equal(guess("de-DE", "Europe/Berlin"), "IB");
  assert.equal(guess("en", "Asia/Singapore"), "IB");
});

test("a course the app already knows about picks its board", () => {
  assert.equal(guessBoard({ courses: CATALOGUE, order: boardOrder("en-US", "America/New_York"), lead: ["ib-physics"] }), "IB");
  // An unknown lead changes nothing.
  assert.equal(guessBoard({ courses: CATALOGUE, order: boardOrder("en-US", "America/New_York"), lead: ["gone"] }), "AP");
  assert.equal(guessBoard({ courses: [], order: ["IB"], lead: [] }), null);
});

test("the four board tabs follow the student's order and skip empty boards", () => {
  assert.deepEqual(boardTabs(CATALOGUE, boardOrder("en-GB", "Europe/London")), ["GCSE", "A_LEVEL", "IB", "AP"]);
  assert.deepEqual(boardTabs(CATALOGUE, boardOrder("en-US", "America/Denver")), ["AP", "IB", "GCSE", "A_LEVEL"]);
  assert.deepEqual(boardTabs(CATALOGUE.filter((x) => x.board !== "GCSE"), ["GCSE", "A_LEVEL", "IB", "AP"]), ["A_LEVEL", "IB", "AP"]);
});

test("a board's tiles: known course first, one per subject, then the rest", () => {
  assert.deepEqual(
    boardTiles(CATALOGUE, "AP").map((x) => x.id),
    ["ap-biology", "ap-calc-ab", "ap-physics-1", "ap-calc-bc"],
  );
  assert.deepEqual(
    boardTiles(CATALOGUE, "AP", ["ap-physics-1", "ib-biology"]).map((x) => x.id),
    ["ap-physics-1", "ap-biology", "ap-calc-ab", "ap-calc-bc"],
  );
  assert.deepEqual(boardTiles(CATALOGUE, "AP", [], 2).map((x) => x.id), ["ap-biology", "ap-calc-ab"]);
});

test("a brand-new student's first session asks nothing: a light Quick 5", () => {
  assert.deepEqual({ ...FIRST_SESSION_DEFAULTS }, { depth: "light", durationMinutes: 15, quickStart: true });
});

test("the first session's quiet lasts that session, not the week a Skip gives", () => {
  const now = Date.UTC(2026, 11, 2, 10);
  const stamp = quietStamp(now);
  assert.equal(skippedRecently(stamp, now), true);
  assert.equal(skippedRecently(stamp, now + FIRST_SESSION_QUIET_MS - 60_000), true);
  assert.equal(skippedRecently(stamp, now + FIRST_SESSION_QUIET_MS + 60_000), false);
  // Never longer than a Skip, never negative.
  assert.equal(quietStamp(now, SKIP_QUIET_MS * 4), now);
  assert.equal(skippedRecently(quietStamp(now, -5), now), false);
});

test("the app frame is Home only until something is finished", () => {
  assert.equal(isFreshStudent({ current: 0, longest: 0, todayDone: false }), true);
  assert.equal(isFreshStudent({ current: 0, longest: 3, todayDone: false }), false);
  assert.equal(isFreshStudent({ current: 0, longest: 0, todayDone: true }), false);
  // Still loading or failed: the full frame, never a returning student without navigation.
  assert.equal(isFreshStudent(undefined), false);
  assert.equal(isFreshStudent(null), false);
});

test("a board with only a few courses is filled out with its companion's, so the grid is never two lonely tiles", async () => {
  const { companionBoard, firstScreenTiles, FILL_BELOW } = await import("./course-first");
  const tabs = boardTabs(CATALOGUE, boardOrder("en-GB", "Europe/London"));
  assert.equal(companionBoard("GCSE", tabs), "A_LEVEL");
  assert.equal(companionBoard("A_LEVEL", tabs), "GCSE");
  assert.equal(companionBoard("IB", ["IB", "AP"]), "AP");
  assert.equal(companionBoard("AP", ["IB", "AP"]), "IB");
  assert.equal(companionBoard("AP", ["AP"]), null);
  const gcse = firstScreenTiles(CATALOGUE, "GCSE", tabs);
  assert.equal(gcse.own, 1);
  assert.deepEqual(gcse.tiles.map((x) => x.id), ["aqa-gcse-bio", "aqa-alevel-bio"]);
  // A full board stays itself.
  const many = Array.from({ length: FILL_BELOW }, (_, i) => c(`ap-${i}`, "AP", `S${i}`));
  const ap = firstScreenTiles([...many, ...CATALOGUE], "AP", ["AP", "IB"]);
  assert.ok(ap.tiles.every((x) => x.board === "AP"));
  assert.equal(ap.own, ap.tiles.length);
  // Never more than the limit.
  assert.ok(firstScreenTiles(CATALOGUE, "GCSE", tabs, [], 1).tiles.length <= 1);
});
