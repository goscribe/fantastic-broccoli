import { test } from "node:test";
import assert from "node:assert/strict";
import {
  carryWait,
  expectedWaitMs,
  fileWaitLabel,
  shortLabel,
  withServerTitle,
  sessionWaitKey,
  START_TIMEOUT_MS,
  startWaitKey,
  StartRegistry,
  StartTimeoutError,
  WAIT_BAR_MAX,
  WAIT_START_TTL_MS,
  WAIT_STORAGE_PREFIX,
  waitHint,
  waitLine,
  waitProgress,
  waitStartedAt,
  waitTitle,
  waitTopic,
  type StartResult,
  type WaitStorage,
} from "./session-wait";

const store = (): WaitStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

const t = (key: string) =>
  ({
    "quick5Wait.writing": "Writing your 5 questions on {topic}…",
    "quick5Wait.writingThis": "Writing your 5 questions…",
    "sessionWait.session": "Writing your session on {topic}…",
    "sessionWait.sessionThis": "Writing your session…",
    "sessionWait.study": "Writing your notes on {topic}…",
    "sessionWait.studyThis": "Writing your notes…",
    "mistakes.building": "Getting your mistakes ready…",
    "firstRun.busyHint": "This takes about a minute. Your session opens by itself.",
    "sessionWait.hintSession": "This takes a minute or two. Your session opens by itself.",
    "sessionWait.hintQuick": "This only takes a moment. Your session opens by itself.",
    "session.takingLonger": "Taking longer than usual",
    "firstRun.waitTitle": "Your first 5 questions",
    "sessionWait.sessionTitle": "Your session",
    "sessionWait.mistakesTitle": "Your mistakes",
    "sessionWait.yourNotes": "your notes",
    "sessionWait.yourNotesTitle": "Your notes",
  })[key] ?? key;

test("a wait keeps its start time across screens, and a new one starts now", () => {
  const s = store();
  assert.equal(waitStartedAt(s, startWaitKey("a"), 1000), 1000);
  // The next screen of the same wait reads the same start.
  assert.equal(waitStartedAt(s, startWaitKey("a"), 5000), 1000);
  // A fallback (the server's own start time on a reload) is used only when nothing was kept, and never in the future.
  assert.equal(waitStartedAt(s, sessionWaitKey("x"), 5000, 4000), 4000);
  assert.equal(waitStartedAt(s, sessionWaitKey("y"), 5000, 9000), 5000);
  // Too old: a different visit.
  assert.equal(waitStartedAt(s, startWaitKey("a"), 1000 + WAIT_START_TTL_MS + 1), 1000 + WAIT_START_TTL_MS + 1);
  assert.ok([...s.map.keys()].every((k) => k.startsWith(WAIT_STORAGE_PREFIX)));
});

test("the start's clock carries on under the session's key (the earlier one wins)", () => {
  const s = store();
  waitStartedAt(s, startWaitKey("p"), 1000);
  carryWait(s, startWaitKey("p"), sessionWaitKey("s1"), 2500);
  assert.equal(waitStartedAt(s, sessionWaitKey("s1"), 3000), 1000);
  // The session page got there first (it saw the session before the hand-over): the start's earlier time still wins.
  waitStartedAt(s, startWaitKey("q"), 1000);
  waitStartedAt(s, sessionWaitKey("s2"), 2000);
  carryWait(s, startWaitKey("q"), sessionWaitKey("s2"), 2500);
  assert.equal(waitStartedAt(s, sessionWaitKey("s2"), 3000), 1000);
  // Nothing to carry: nothing changes.
  carryWait(s, startWaitKey("none"), sessionWaitKey("s3"), 2500);
  assert.equal(s.map.has(WAIT_STORAGE_PREFIX + sessionWaitKey("s3")), false);
});

test("storage that throws (blocked) never breaks the wait", () => {
  const blocked: WaitStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(waitStartedAt(blocked, startWaitKey("a"), 1000), 1000);
  assert.doesNotThrow(() => carryWait(blocked, startWaitKey("a"), sessionWaitKey("b"), 2000));
  assert.equal(waitStartedAt(null, startWaitKey("a"), 1000), 1000);
});

test("the bar only moves forward with time, never fills on time alone, and follows the server when it is further", () => {
  const exp = expectedWaitMs({ quickStart: true });
  let last = -1;
  for (let ms = 0; ms <= 10 * exp; ms += 1000) {
    const p = waitProgress(ms, exp);
    assert.ok(p >= last, `moved back at ${ms}`);
    assert.ok(p <= WAIT_BAR_MAX);
    last = p;
  }
  assert.equal(waitProgress(0, exp), 0);
  assert.ok(waitProgress(exp, exp) > 0.6 && waitProgress(exp, exp) < WAIT_BAR_MAX);
  // The server says it is nearly done: the bar is there, not where the clock is.
  assert.ok(waitProgress(1000, exp, 0.9) > waitProgress(1000, exp));
  assert.ok(waitProgress(1000, exp, 5) <= WAIT_BAR_MAX);
  assert.equal(waitProgress(-50, exp), 0);
});

test("a Quick 5 is expected sooner than a full session; a mistakes round sooner still", () => {
  assert.ok(expectedWaitMs({ mistakes: true }) < expectedWaitMs({ quickStart: true }));
  assert.ok(expectedWaitMs({ quickStart: true }) < expectedWaitMs({ quickStart: false }));
});

test("the one line says what is written, on what", () => {
  assert.equal(waitLine(t, { title: "1.9 The binomial theorem", quickStart: true }), "Writing your 5 questions on The binomial theorem…");
  assert.equal(waitLine(t, { quickStart: true }), "Writing your 5 questions…");
  assert.equal(waitLine(t, { title: "Water" }), "Writing your session on Water…");
  assert.equal(waitLine(t, {}), "Writing your session…");
  assert.equal(waitLine(t, { title: "Water", studyOnly: true, quickStart: false }), "Writing your notes on Water…");
  assert.equal(waitLine(t, { mistakes: true, title: "x" }), "Getting your mistakes ready…");
});

test("a long title (pasted notes) is cut at a word in the line", () => {
  const topic = waitTopic("Photosynthesis happens in the chloroplasts. Light-dependent reactions in the thylakoid membranes split water");
  assert.ok(topic.length <= 60, topic);
  assert.ok(topic.endsWith("…"));
  assert.ok(!/\s…$/.test(topic));
  assert.equal(waitTopic("  Water  "), "Water");
  assert.equal(waitTopic("A2.1 Origins of cells"), "Origins of cells");
  assert.equal(waitTopic(null), "");
});

test("the hint and the heading", () => {
  assert.match(waitHint(t, { quickStart: true }), /about a minute/);
  assert.match(waitHint(t, { quickStart: false }), /minute or two/);
  assert.match(waitHint(t, { mistakes: true }), /moment/);
  assert.equal(waitHint(t, { quickStart: true }, true), "Taking longer than usual");
  assert.equal(waitTitle(t, { title: " Water " }), "Water");
  assert.equal(waitTitle(t, { quickStart: true }), "Your first 5 questions");
  assert.equal(waitTitle(t, {}), "Your session");
  assert.equal(waitTitle(t, { mistakes: true }), "Your mistakes");
});

const flush = () => new Promise((r) => setTimeout(r, 0));

test("a start runs at once, and its result is read back by id", async () => {
  const reg = new StartRegistry(() => 0, START_TIMEOUT_MS, (n) => `s${n}`);
  let seen = 0;
  reg.subscribe(() => seen++);
  const result: StartResult = { workspaceId: "w", sessionId: "x" };
  const id = reg.begin({ title: "Water", quickStart: true }, async () => result, "/home");
  assert.equal(id, "s1");
  assert.equal(reg.get(id)?.state.status, "running");
  assert.equal(reg.get(id)?.backHref, "/home");
  await flush();
  await flush();
  assert.deepEqual(reg.get(id)?.state, { status: "done", result });
  assert.ok(seen >= 2);
  assert.equal(reg.get("nope"), null);
});

test("what the wait says can change while it runs (Just study chosen on the start step)", async () => {
  const reg = new StartRegistry();
  let release!: () => void;
  const id = reg.begin({ title: "Water", quickStart: true }, async (update) => {
    update({ studyOnly: true, quickStart: false });
    await new Promise<void>((r) => (release = r));
    return { workspaceId: "w", sessionId: "x" };
  });
  await flush();
  assert.deepEqual(reg.get(id)?.info, { title: "Water", quickStart: false, studyOnly: true });
  release();
});

test("nothing made is 'empty'; a failure keeps its error and one retry runs the work again", async () => {
  const reg = new StartRegistry();
  const empty = reg.begin({}, async () => null);
  await flush();
  await flush();
  assert.equal(reg.get(empty)?.state.status, "empty");

  let calls = 0;
  const id = reg.begin({}, async () => {
    calls++;
    if (calls === 1) throw new Error("offline");
    return { workspaceId: "w", sessionId: "x" };
  });
  await flush();
  await flush();
  const failed = reg.get(id)?.state;
  assert.equal(failed?.status, "failed");
  assert.equal((failed as { error: Error }).error.message, "offline");
  reg.retry(id);
  assert.equal(reg.get(id)?.state.status, "running");
  await flush();
  await flush();
  assert.equal(reg.get(id)?.state.status, "done");
  assert.equal(calls, 2);
  // A retry of a start that did not fail does nothing.
  reg.retry(id);
  assert.equal(calls, 2);
});

test("a start that never answers fails with a timeout (one clear retry, not a spinner forever)", async () => {
  const reg = new StartRegistry(() => 0, 5);
  const id = reg.begin({}, () => new Promise(() => {}));
  await new Promise((r) => setTimeout(r, 20));
  const state = reg.get(id)?.state;
  assert.equal(state?.status, "failed");
  assert.ok((state as { error: unknown }).error instanceof StartTimeoutError);
});

test("pasted notes are named \"your notes\", never by the text", () => {
  const info = { title: "Photosynthesis happens in the chloroplasts. Light-dependent", source: "notes" as const, quickStart: true };
  assert.equal(waitTitle(t, info), "Your notes");
  assert.equal(waitLine(t, info), "Writing your 5 questions on your notes…");
  // The server echoing the start's own title back is not a name; a short title of its own is.
  assert.deepEqual(withServerTitle(info, info.title), info);
  assert.equal(waitTitle(t, withServerTitle(info, "Photosynthesis")), "Photosynthesis");
  assert.equal(waitTitle(t, withServerTitle(info, "A very long title the server made up for these notes of yours")), "Your notes");
});

test("a file is named by its name, without the extension, cut to about 40 characters", () => {
  assert.equal(fileWaitLabel("Cell_biology-unit 3.pdf"), "Cell biology unit 3");
  assert.equal(fileWaitLabel("C:\\notes\\week1.docx"), "week1");
  const long = fileWaitLabel("The complete and unabridged revision notes for organic chemistry.pdf");
  assert.ok(long.length <= 40, long);
  assert.ok(long.endsWith("…"));
  assert.equal(waitTitle(t, { title: fileWaitLabel("Osmosis.pdf"), source: "file" }), "Osmosis");
  assert.equal(shortLabel("Short"), "Short");
});

test("a topic's own title stays; a missing one takes the server's", () => {
  assert.deepEqual(withServerTitle({ title: "Water" }, "IB Biology"), { title: "Water" });
  assert.deepEqual(withServerTitle({}, "IB Biology"), { title: "IB Biology" });
});
