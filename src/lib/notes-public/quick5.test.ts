import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  decodePendingQuick5,
  encodePendingQuick5,
  nextUnanswered,
  PENDING_QUICK5_TTL_MS,
  quick5Headline,
  quick5Message,
  quick5Path,
  quick5RefusalOf,
  quick5Result,
  quick5SignupHref,
} from "./quick5";

describe("notes Quick 5 without an account", () => {
  test("refusals are read off the server's message prefix", () => {
    assert.equal(quick5RefusalOf("anon_browser_limit: You've used today's free tries."), "anon_browser_limit");
    assert.equal(quick5RefusalOf("anon_locked: This topic comes with a plan."), "anon_locked");
    assert.equal(quick5RefusalOf("No procedure found on path \"anon.startNotes\""), null);
    assert.equal(quick5RefusalOf(undefined), null);
    assert.equal(quick5Message("anon_ip_limit: Lots of people on this network."), "Lots of people on this network.");
    assert.equal(quick5Message("Something else"), "Something else");
  });

  test("signup names the course and topic and comes back to the Quick 5", () => {
    const back = quick5Path("/notes/ib-math-aa/1-1-scientific-notation");
    assert.equal(back, "/notes/ib-math-aa/1-1-scientific-notation/quick5");
    const href = quick5SignupHref("ib-math-aa", "1-1", back);
    const url = new URL(href, "https://scribe.study");
    assert.equal(url.pathname, "/signup");
    assert.equal(url.searchParams.get("course"), "ib-math-aa");
    assert.equal(url.searchParams.get("topic"), "1-1");
    assert.equal(url.searchParams.get("from"), "notes");
    assert.equal(url.searchParams.get("redirect"), back);
    const login = new URL(quick5SignupHref("ib-math-aa", "1-1", back, true), "https://scribe.study");
    assert.equal(login.pathname, "/login");
    assert.equal(login.searchParams.get("redirect"), back);
  });

  test("the pending attempt round-trips, and expires with the server's 7 days", () => {
    const now = 1_800_000_000_000;
    const p = { attemptId: "cmabc123", courseId: "ib-math-aa", topicId: "1-1", at: now };
    assert.deepEqual(decodePendingQuick5(encodePendingQuick5(p), now + 1000), p);
    assert.equal(decodePendingQuick5(encodePendingQuick5(p), now + PENDING_QUICK5_TTL_MS + 1), null);
    assert.equal(decodePendingQuick5(encodePendingQuick5({ ...p, attemptId: "../x" }), now), null);
    assert.equal(decodePendingQuick5(encodePendingQuick5({ ...p, courseId: "IB Maths" }), now), null);
    assert.equal(decodePendingQuick5("{not json", now), null);
    assert.equal(decodePendingQuick5(null, now), null);
  });

  test("results: score, the wrong ones (skipped count as wrong), headline", () => {
    const qs = [0, 1, 2, 3, 0].map((correctIndex) => ({ correctIndex }));
    assert.deepEqual(quick5Result(qs, [0, 1, 0, null, 0]), { correct: 3, total: 5, wrong: [2, 3] });
    assert.equal(quick5Headline(5, 5), "Full marks!");
    assert.equal(quick5Headline(3, 5), "Nice work");
    assert.equal(quick5Headline(1, 5), "A good start");
    assert.equal(quick5Headline(0, 5), "Now you know what to work on");
  });

  test("a resumed attempt picks up at the first unanswered question", () => {
    assert.equal(nextUnanswered([1, 2, null, null, null], 5), 2);
    assert.equal(nextUnanswered([], 5), 0);
    assert.equal(nextUnanswered([1, 1, 1, 1, 1], 5), 5);
  });
});
