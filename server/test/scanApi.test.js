import test from "node:test";
import assert from "node:assert/strict";
import { scanImage, getServerInfo, ScanError } from "../../client/src/api/scanApi.js";

test("failed health check hides online AI and only explicit true sends consent", async t => {
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/health")) throw Error("offline");
    sent.push(options.body.getAll("allowExternalAI"));
    return Response.json({ findings: [] });
  });
  assert.deepEqual(await getServerInfo(), { visionAvailable: false });
  const file = new Blob(["synthetic"]);
  await scanImage(file);
  await scanImage(file, { allowExternalAI: true });
  await scanImage(file);
  await scanImage(file, { allowExternalAI: "true" });
  assert.deepEqual(sent, [[], ["true"], [], []]);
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
