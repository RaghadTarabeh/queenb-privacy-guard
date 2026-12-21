import test from "node:test";
import assert from "node:assert/strict";
import { scanImage, getServerInfo, ScanError } from "../../client/src/api/scanApi.js";

test("failed health check hides online AI and only explicit true sends consent", async t => {
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/health")) throw Error("offline");
    sent.push(options.body.getAll("allowExternalAI"));
    return Response.json({ riskLevel: "safe", findings: [], metadata: {} });
  });
  assert.deepEqual(await getServerInfo(), { visionAvailable: false });
  const file = new Blob(["synthetic"]);
  await scanImage(file);
  await scanImage(file, { allowExternalAI: true });
  await scanImage(file);
  await scanImage(file, { allowExternalAI: "true" });
  assert.deepEqual(sent, [[], ["true"], [], []]);
});

test("malformed successes cannot display a safe report or invalid blur areas", async t => {
  const valid = { riskLevel: "safe", findings: [], metadata: {} };
  const hit = { type: "phone", severity: "high", label: "Phone", source: "image", tip: "Hide" };
  let reply;
  t.mock.method(globalThis, "fetch", async () => Response.json(reply));
  for (reply of [{ ...valid, error: "private" }, { ...valid, riskLevel: "unknown" },
    { ...valid, metadata: null }, { ...valid, findings: [hit] },
    { ...valid, riskLevel: "high", findings: [{ ...hit, confidence: null }] },
    { ...valid, riskLevel: "high", findings: [{ ...hit, box: { x: 1, y: 0, width: .2, height: .2 } }] }]) {
    await assert.rejects(scanImage(new Blob()), ScanError);
  }
  reply = valid;
  assert.deepEqual(await scanImage(new Blob()), valid);
});

test("scan errors show only safe messages", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw Error("private"); });
  const check = pattern => assert.rejects(scanImage(new Blob()), error =>
    error instanceof ScanError && pattern.test(error.message) && !error.message.includes("private"));
  await check(/reach/);
  fetch.mock.mockImplementation(async () => ({ json: async () => { throw new TypeError(); } }));
  await check(/interrupted/);
  for (const [status, pattern, error = "private"] of [
    [400, /opened/, "The image could not be decoded."],
    [413, /10 MB/], [503, /busy/], [504, /too long/, "Detector timed out"],
    [500, /server/], [504, /server/],
  ]) {
    fetch.mock.mockImplementation(async () => Response.json({ error }, { status }));
    await check(pattern);
  }
});

test("new image errors map to their own safe messages", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ error: "private" }, { status: 400 }));
  for (const [error, pattern] of [["HEIC photos are not supported.", /HEIC.*JPEG or PNG/],
    ["The image is too large to check.", /too large/]]) {
    fetch.mock.mockImplementation(async () => Response.json({ error }, { status: 400 }));
    await assert.rejects(scanImage(new Blob()), e => e instanceof ScanError && pattern.test(e.message));
  }
});

test("a scan that never answers ends with a timeout message", async t => {
  // The fetch stub ends only when its signal aborts, like a real hung request.
  const hang = (url, { signal }) => new Promise((_, reject) => {
    const stop = () => reject(new DOMException("aborted", "AbortError"));
    // Like real fetch: an already-aborted signal rejects at once.
    if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true });
  });
  t.mock.method(globalThis, "fetch", hang);
  const started = Date.now();
  await assert.rejects(scanImage(new Blob(), { timeoutMs: 50 }),
    e => e instanceof ScanError && /too long/.test(e.message));
  assert.ok(Date.now() - started < 2000);

  // Headers arrive, then the body stalls.
  globalThis.fetch.mock.mockImplementation(async (url, { signal }) => ({
    status: 200, ok: true, json: () => hang(url, { signal }),
  }));
  await assert.rejects(scanImage(new Blob(), { timeoutMs: 50 }),
    e => e instanceof ScanError && /too long/.test(e.message));
});

test("choosing another photo is not reported as a timeout", async t => {
  t.mock.method(globalThis, "fetch", (url, { signal }) => new Promise((_, reject) => {
    const stop = () => reject(new DOMException("aborted", "AbortError"));
    // Like real fetch: an already-aborted signal rejects at once.
    if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true });
  }));
  const user = new AbortController();
  const pending = scanImage(new Blob(), { signal: user.signal, timeoutMs: 5000 });
  user.abort();
  await assert.rejects(pending, e => e instanceof ScanError && !/too long/.test(e.message));
  // Already cancelled before the request starts.
  await assert.rejects(scanImage(new Blob(), { signal: user.signal, timeoutMs: 5000 }),
    e => e instanceof ScanError && !/too long/.test(e.message));
});

test("a finished scan leaves no timer or listener behind", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ riskLevel: "safe", findings: [], metadata: {} }));
  const user = new AbortController();
  let added = 0, removed = 0;
  t.mock.method(user.signal, "addEventListener", () => added++);
  t.mock.method(user.signal, "removeEventListener", () => removed++);
  const timers = t.mock.method(globalThis, "clearTimeout");
  await scanImage(new Blob(), { signal: user.signal });
  assert.equal(added, 1);
  assert.equal(removed, 1);
  assert.equal(timers.mock.callCount(), 1);
});
