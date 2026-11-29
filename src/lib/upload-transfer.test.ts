import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PUT_ATTEMPTS,
  URL_RESUME_GRACE_MS,
  URL_TIMEOUT_MS,
  requestFailure,
  UploadIncompleteError,
  backoffMs,
  initialProgress,
  isUploadIncomplete,
  progressAfter,
  putWithRetry,
  retryIncompleteUpload,
  uploadReliably,
  uploadStatusLine,
  type TransferEnv,
  type TransferEvent,
  type UploadApi,
  type UploadProgress,
} from "./upload-transfer";

type Answer = number | "network" | { status: number; body: string } | (() => number | "network");

/** A fetch that answers from a script, one entry per call, plus a page that can be hidden. */
function harness(script: Answer[] = []) {
  const calls: string[] = [];
  const sleeps: number[] = [];
  let hidden = false;
  const hiddenListeners = new Set<() => void>();
  let visibleWaits = 0;
  const timers = new Set<{ ms: number; cb: () => void }>();
  const env: TransferEnv = {
    fetch: (async (url: string) => {
      calls.push(url);
      let next = script.shift() ?? 200;
      if (typeof next === "function") next = next();
      if (next === "network") throw new TypeError("Failed to fetch");
      const status = typeof next === "number" ? next : next.status;
      const body = typeof next === "number" ? "" : next.body;
      return { ok: status >= 200 && status < 300, status, text: async () => body } as Response;
    }) as typeof fetch,
    sleep: async (ms) => void sleeps.push(ms),
    isHidden: () => hidden,
    whenVisible: async () => {
      visibleWaits += 1;
      hidden = false;
    },
    onHidden: (cb) => {
      hiddenListeners.add(cb);
      return () => hiddenListeners.delete(cb);
    },
    timer: (ms, cb) => {
      const t = { ms, cb };
      timers.add(t);
      return () => timers.delete(t);
    },
  };
  /** Fires the pending timers of `ms` (time passing; nothing fires on its own). */
  const fireTimers = (ms: number) => {
    for (const t of [...timers]) {
      if (t.ms !== ms) continue;
      timers.delete(t);
      t.cb();
    }
  };
  const goBackground = () => {
    hidden = true;
    for (const cb of hiddenListeners) cb();
  };
  return { env, calls, sleeps, goBackground, fireTimers, pendingTimers: () => timers.size, visibleWaits: () => visibleWaits };
}

const file = (name = "notes.jpg", size = 2048) => new File([new Uint8Array(size)], name, { type: "image/jpeg" });

test("a dropped connection is retried with exponential backoff and succeeds", async () => {
  const h = harness(["network", 503, 200]);
  const events: TransferEvent[] = [];
  const out = await putWithRetry("https://s/u1", file(), "image/jpeg", h.env, (e) => events.push(e));
  assert.deepEqual(out, { ok: true, attempts: 3, backgrounded: false });
  assert.equal(h.calls.length, 3);
  assert.deepEqual(h.sleeps, [backoffMs(1), backoffMs(2)]);
  assert.ok(h.sleeps[1] === h.sleeps[0] * 2);
  assert.deepEqual(
    events.filter((e) => e.type === "retrying").map((e) => (e as { attempt: number }).attempt),
    [2, 3],
  );
});

test(`after ${PUT_ATTEMPTS} failed tries it gives up and says so`, async () => {
  const h = harness(["network", "network", "network", 200]);
  const out = await putWithRetry("https://s/u1", file(), "image/jpeg", h.env);
  assert.equal(out.ok, false);
  assert.equal(h.calls.length, PUT_ATTEMPTS);
  if (!out.ok) assert.deepEqual([out.status, out.urlRefused, out.attempts], [null, false, 3]);
});

test("a refused signed URL is not hammered; an 'already exists' after a lost response counts as uploaded", async () => {
  const refused = harness([400]);
  const out = await putWithRetry("https://s/u1", file(), "image/jpeg", refused.env);
  assert.equal(refused.calls.length, 1);
  assert.ok(!out.ok && out.urlRefused);

  const landed = harness(["network", { status: 400, body: '{"error":"Duplicate","message":"The resource already exists"}' }]);
  assert.deepEqual(await putWithRetry("https://s/u1", file(), "image/jpeg", landed.env), { ok: true, attempts: 2, backgrounded: false });
});

test("the phone going to the background mid-upload pauses, then resumes on return without using up a try", async () => {
  const script: Answer[] = [];
  const h = harness(script);
  // The OS kills the request as the page is hidden, twice; then it goes through.
  script.push(() => (h.goBackground(), "network"), () => (h.goBackground(), "network"), 200);
  const events: string[] = [];
  const out = await putWithRetry("https://s/u1", file(), "image/jpeg", h.env, (e) => events.push(e.type));
  assert.deepEqual(out, { ok: true, attempts: 1, backgrounded: true });
  assert.equal(h.calls.length, 3);
  assert.equal(h.visibleWaits(), 2);
  assert.deepEqual(h.sleeps, [], "no backoff while waiting for the page to come back");
  assert.deepEqual(events, ["attempt", "paused", "resumed", "attempt", "paused", "resumed", "attempt"]);
});

test("an upload started while the page is hidden waits for it to be visible first", async () => {
  const h = harness([200]);
  h.goBackground();
  const events: string[] = [];
  assert.deepEqual(await putWithRetry("https://s/u1", file(), "image/jpeg", h.env, (e) => events.push(e.type)), { ok: true, attempts: 1, backgrounded: true });
  assert.deepEqual(events, ["paused", "resumed", "attempt"]);
});

test("progress reads honestly: files done, a retry, a pause", () => {
  let p: UploadProgress = initialProgress(2);
  assert.equal(uploadStatusLine(p), "Uploading your notes · 0 of 2 files");
  p = progressAfter(p, { type: "retrying", attempt: 2, delayMs: 1500 });
  assert.equal(uploadStatusLine(p), "Connection dropped — trying again (2 of 3)");
  p = progressAfter(p, { type: "paused" });
  assert.match(uploadStatusLine(p), /Paused while Scribe is in the background/);
  p = progressAfter(p, { type: "file_done" });
  assert.equal(uploadStatusLine(p), "Uploading your notes · 1 of 2 files");
  assert.equal(uploadStatusLine(initialProgress(1)), "Uploading your notes…");
});

function fakeApi(over: Partial<UploadApi> = {}, firstId = 0) {
  const tracked: Array<[string, Record<string, unknown>]> = [];
  const reported: string[][] = [];
  const renewed: string[] = [];
  let n = firstId;
  const api: UploadApi = {
    requestUrls: async (files) => files.map(() => ({ fileId: `f${++n}`, uploadUrl: `https://s/f${n}?token=1` })),
    reportFailed: async (ids) => void reported.push(ids),
    retryUrl: async (id) => (renewed.push(id), `https://s/${id}?token=2`),
    track: (event, props) => void tracked.push([event, props]),
    ...over,
  };
  return { api, tracked, reported, renewed };
}

test("several files: all in returns their ids; one that never lands is reported (kept, not deleted) and throws", async () => {
  const ok = harness();
  const a = fakeApi();
  const seen: UploadProgress[] = [];
  assert.deepEqual(await uploadReliably([file("a.jpg"), file("b.jpg")], a.api, ok.env, (p) => seen.push(p)), ["f1", "f2"]);
  assert.equal(seen.at(-1)?.done, 2);
  assert.deepEqual(a.reported, []);

  // f1 lands; f2's PUT fails every try.
  const h = harness();
  h.env.fetch = (async (url: string) => {
    h.calls.push(url);
    if (String(url).includes("f2")) throw new TypeError("Failed to fetch");
    return { ok: true, status: 200, text: async () => "" } as Response;
  }) as typeof fetch;
  const b = fakeApi();
  const err = await uploadReliably([file("a.jpg"), file("b.jpg", 4096)], b.api, h.env).catch((e: unknown) => e);
  assert.ok(err instanceof UploadIncompleteError && isUploadIncomplete(err));
  assert.equal(err.message, "Your upload didn't finish — try again");
  assert.deepEqual(err.uploaded, ["f1"]);
  assert.deepEqual(err.failed.map((f) => [f.fileId, f.file.name]), [["f2", "b.jpg"]]);
  assert.deepEqual(b.reported, [["f2"]]);
  assert.deepEqual(b.tracked, [["upload.failed", { stage: "transfer", fileCount: 1, attempts: 3, backgrounded: false, sizeKb: 4 }]]);
});

/** A tRPC error the server sent (it carries `data`), as opposed to a dropped connection. */
const serverError = (message: string, code: string, httpStatus: number) =>
  Object.assign(new Error(message), { data: { code, httpStatus } });

test("no upload URL because the server refused: tracked as the url stage, asked once, the server's reason passed on", async () => {
  let asked = 0;
  const a = fakeApi({
    requestUrls: async () => (asked++, Promise.reject(serverError("Storage limit exceeded. Maximum allowed storage is 1.0GB.", "FORBIDDEN", 403))),
  });
  await assert.rejects(uploadReliably([file()], a.api, harness().env), /Storage limit exceeded/);
  assert.equal(asked, 1, "a refusal is not retried");
  assert.deepEqual(a.tracked, [["upload.failed", { stage: "url", fileCount: 1 }]]);
});

test("an expired URL is renewed once for the same record", async () => {
  const h = harness([403, 200]);
  const a = fakeApi();
  assert.deepEqual(await uploadReliably([file()], a.api, h.env), ["f1"]);
  assert.deepEqual(a.renewed, ["f1"]);
  assert.deepEqual(h.calls, ["https://s/f1?token=1", "https://s/f1?token=2"]);
});

test("Try again: the failed file goes up under its own record; an older server without retryUpload gets a new one", async () => {
  const failure = new UploadIncompleteError(["f1"], [{ fileId: "f2", file: file("b.jpg") }], 3, true);
  const a = fakeApi();
  const h = harness([200]);
  assert.deepEqual(await retryIncompleteUpload(failure, a.api, h.env), ["f1", "f2"]);
  assert.deepEqual(h.calls, ["https://s/f2?token=2"]);
  assert.deepEqual(a.tracked, [["upload.retried", { attempts: 3, fileCount: 1 }]]);

  const old = fakeApi({ retryUrl: async () => Promise.reject(new Error("No procedure found")) }, 10);
  assert.deepEqual(await retryIncompleteUpload(failure, old.api, harness().env), ["f1", "f11"]);

  const stillDown = fakeApi();
  const again = await retryIncompleteUpload(failure, stillDown.api, harness(["network", "network", "network"]).env).catch((e: unknown) => e);
  assert.ok(again instanceof UploadIncompleteError);
  assert.deepEqual(again.uploaded, ["f1"]);
  assert.deepEqual(stillDown.reported, [["f2"]]);
});

/**
 * The server's side of uploadFiles as it is now: records are made even when
 * the answer never reaches the phone, and the same `uploadId` gets the same
 * records back. `answers` scripts each call: "lost" (made, answer dropped),
 * "network" (never arrived), "hang" (never answers until aborted), or "ok".
 */
function fakeServer(answers: Array<"lost" | "network" | "hang" | "ok" | Error>) {
  const records = new Map<string, string[]>();
  const uploadIds: string[] = [];
  let n = 0;
  const made = () => [...records.values()].flat();
  const requestUrls: UploadApi["requestUrls"] = (files, { uploadId, signal }) => {
    uploadIds.push(uploadId);
    const answer = answers.shift() ?? "ok";
    if (answer instanceof Error) return Promise.reject(answer);
    if (answer === "network") return Promise.reject(new TypeError("Load failed"));
    const ids = records.get(uploadId) ?? files.map(() => `f${++n}`);
    records.set(uploadId, ids);
    const signed = ids.map((id) => ({ fileId: id, uploadUrl: `https://s/${id}?token=${uploadIds.length}` }));
    if (answer === "lost") return Promise.reject(new TypeError("Load failed"));
    if (answer === "hang") {
      return new Promise((_, reject) => signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError"))));
    }
    return Promise.resolve(signed);
  };
  return { requestUrls, made, uploadIds };
}

const photos = (n: number) => Array.from({ length: n }, (_, i) => file(`IMG_${3411 + i}.jpeg`, 1700));

test("requestUrls classifies: a server answer is a refusal (or a server error); no answer is unreachable", () => {
  assert.equal(requestFailure(serverError("Storage limit exceeded.", "FORBIDDEN", 403)), "refused");
  assert.equal(requestFailure(serverError("Failed to upload file", "INTERNAL_SERVER_ERROR", 500)), "server_error");
  assert.equal(requestFailure(new TypeError("Load failed")), "unreachable");
  assert.equal(requestFailure(new DOMException("aborted", "AbortError")), "unreachable");
  assert.equal(requestFailure(Object.assign(new Error("Failed to fetch"), { data: undefined })), "unreachable");
});

test("upload URLs lost on the way back: asked again with the same batch id, the server's 11 records are reused, every file goes up", async () => {
  const server = fakeServer(["lost", "ok"]);
  const h = harness();
  const a = fakeApi({ requestUrls: server.requestUrls });
  const ids = await uploadReliably(photos(11), a.api, h.env);
  assert.equal(ids.length, 11);
  assert.equal(server.made().length, 11, "no duplicate records");
  assert.deepEqual(ids, server.made());
  assert.equal(server.uploadIds.length, 2);
  assert.equal(server.uploadIds[0], server.uploadIds[1], "the retry carries the same batch id");
  assert.equal(h.calls.length, 11, "each file PUT once");
  assert.deepEqual(a.tracked, [], "recovered: nothing failed");
  assert.equal(h.pendingTimers(), 0, "no timer left behind");
});

test("the photo picker backgrounds the tab and Safari drops the request: it waits for the page, asks again, and the try does not count", async () => {
  const h = harness();
  const server = fakeServer([]);
  let call = 0;
  const a = fakeApi({
    requestUrls: (files, opts) => {
      call += 1;
      if (call <= 2) {
        // Hidden, then the request fails (twice): neither uses up a try.
        h.goBackground();
        return server.requestUrls(files, opts).then(() => Promise.reject(new TypeError("Load failed")));
      }
      return server.requestUrls(files, opts);
    },
  });
  const ids = await uploadReliably(photos(3), a.api, h.env);
  assert.equal(ids.length, 3);
  assert.equal(server.made().length, 3);
  assert.equal(call, 3);
  assert.ok(h.visibleWaits() >= 2);
  assert.deepEqual(h.sleeps, [], "no backoff while waiting for the page to come back");
});

test("a request left hanging is abandoned after the timeout and asked again (same records)", async () => {
  const server = fakeServer(["hang", "ok"]);
  const h = harness();
  const a = fakeApi({ requestUrls: server.requestUrls });
  const run = uploadReliably(photos(2), a.api, h.env);
  await new Promise((r) => setImmediate(r));
  h.fireTimers(URL_TIMEOUT_MS);
  assert.equal((await run).length, 2);
  assert.equal(server.made().length, 2);
  assert.equal(server.uploadIds.length, 2);
});

test("back from the background with the request still hanging: asked again after a short grace, not after the full timeout", async () => {
  const server = fakeServer(["hang", "ok"]);
  const h = harness();
  const a = fakeApi({ requestUrls: server.requestUrls });
  const run = uploadReliably(photos(2), a.api, h.env);
  await new Promise((r) => setImmediate(r));
  h.goBackground(); // and back (whenVisible resolves at once here)
  await new Promise((r) => setImmediate(r));
  h.fireTimers(URL_RESUME_GRACE_MS);
  assert.equal((await run).length, 2);
  assert.equal(server.made().length, 2);
});

test("still unreachable after the retry: \"didn't finish — try again\" with the files kept; Try again reuses the server's records", async () => {
  const server = fakeServer(["lost", "network", "ok"]);
  const h = harness();
  const a = fakeApi({ requestUrls: server.requestUrls });
  const picked = photos(11);
  const err = await uploadReliably(picked, a.api, h.env).catch((e: unknown) => e);
  assert.ok(err instanceof UploadIncompleteError && isUploadIncomplete(err));
  assert.equal(err.message, "Your upload didn't finish — try again");
  assert.deepEqual(err.files, picked, "the screen keeps the 11 photos: nothing to pick again");
  assert.deepEqual(err.uploaded, []);
  assert.deepEqual(a.tracked, [["upload.failed", { stage: "url", fileCount: 11, attempts: 2, backgrounded: false }]]);
  assert.deepEqual(a.reported, [], "no record ids to report: the server's are reused on retry");
  assert.equal(h.calls.length, 0);

  const ids = await retryIncompleteUpload(err, a.api, h.env);
  assert.equal(ids.length, 11);
  assert.equal(server.made().length, 11, "no duplicate records across the failed run and the retry");
  assert.deepEqual(ids, server.made());
  assert.equal(new Set(server.uploadIds).size, 1);
  assert.equal(h.calls.length, 11);
  assert.deepEqual(a.tracked.at(-1), ["upload.retried", { attempts: 2, fileCount: 11 }]);
});

test("Try again while still offline: the same screen again, the batch kept for the next try", async () => {
  const server = fakeServer(["network", "network", "network", "network", "ok"]);
  const a = fakeApi({ requestUrls: server.requestUrls });
  const first = (await uploadReliably(photos(2), a.api, harness().env).catch((e: unknown) => e)) as UploadIncompleteError;
  const second = (await retryIncompleteUpload(first, a.api, harness().env).catch((e: unknown) => e)) as UploadIncompleteError;
  assert.ok(second instanceof UploadIncompleteError);
  assert.equal(second.unsigned?.uploadId, first.unsigned?.uploadId);
  assert.equal(second.files.length, 2);
  assert.equal((await retryIncompleteUpload(second, a.api, harness().env)).length, 2);
  assert.equal(server.made().length, 2);
});

test("a server error is asked once more, then its own message is shown (not \"didn't finish\")", async () => {
  const boom = () => serverError("Failed to upload file", "INTERNAL_SERVER_ERROR", 500);
  const server = fakeServer([boom(), boom()]);
  const a = fakeApi({ requestUrls: server.requestUrls });
  const err = await uploadReliably(photos(2), a.api, harness().env).catch((e: unknown) => e);
  assert.ok(!(err instanceof UploadIncompleteError));
  assert.match((err as Error).message, /Failed to upload file/);
  assert.equal(server.uploadIds.length, 2);

  const recovered = fakeServer([boom(), "ok"]);
  assert.equal((await uploadReliably(photos(2), fakeApi({ requestUrls: recovered.requestUrls }).api, harness().env)).length, 2);
});
