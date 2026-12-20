import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { blank, setup, box, secret } from "./fixtures/visionHarness.js";
import { post, imageForm } from "./fixtures/scanHttp.js";

const second = await sharp(blank).negate().png().toBuffer();
const handlers = {};
const { state, origin, server, close } = await setup({ detectors: {
  ocr: async bytes => handlers.ocr(bytes),
  codes: async () => handlers.codes(),
} });
after(close);
const detect = bytes => [{ type: bytes.equals(blank) ? "phone" : "email", box, confidence: .85 }];
beforeEach(() => {
  handlers.ocr = detect;
  handlers.codes = () => [];
  state.writes.length = 0;
  state.calls = 0;
  state.coverage = { face: "ok", person: "ok" };
});
const fail = () => { throw new Error(secret); };
const error = "Something went wrong on the server";
const scan = (bytes = blank) => post(origin, imageForm(bytes));

for (const [name, ocr, codes, status, message] of [
  ["OCR unavailable", fail, () => [], 500, error],
  ["OCR timeout", () => { throw Object.assign(Error(secret), { status: 504 }); }, () => [], 504, "Detector timed out"],
  ["barcode worker failed", detect, fail, 500, error],
  ["all local checks failed", fail, fail, 500, error],
]) test(name + " returns no safe result and releases capacity", async () => {
  handlers.ocr = ocr;
  handlers.codes = codes;
  if (codes === fail && ocr === fail) state.coverage = { face: "failed", person: "failed" };
  await post(origin, imageForm(blank), status, message);
  assert.equal(state.writes.length, 0);
  handlers.ocr = detect;
  handlers.codes = () => [];
  state.coverage = { face: "ok", person: "ok" };
  assert.equal((await scan()).findings[0].type, "phone");
});

for (const kind of ["face", "person"]) test(kind + " failure preserves OCR with incomplete coverage", async () => {
  state.coverage[kind] = "failed";
  const report = await scan();
  assert.deepEqual(report.metadata.peopleDetection, state.coverage);
  assert.equal(report.findings[0].type, "phone");
  assert.match(report.findings[0].tip, /unavailable/);
  assert.equal(report.riskLevel, "high");
});

test("repeated scans, concurrent images, isolated consent and bounded admission", { timeout: 15000 }, async () => {
  for (let i = 0; i < 4; i++) assert.equal((await scan()).findings[0].type, "phone");
  const ready = Promise.withResolvers(), gate = Promise.withResolvers();
  let started = 0;
  handlers.ocr = async bytes => {
    if (++started === 2) ready.resolve();
    await gate.promise;
    return detect(bytes);
  };
  const form = imageForm(blank);
  form.append("allowExternalAI", "true");
  const pending = Promise.all([post(origin, form), scan(second)]);
  try {
    await ready.promise;
    await post(origin, imageForm(second), 503, "Scanner busy. Please retry.");
    assert.equal(started, 2);
  } finally { gate.resolve(); }
  const [a, b] = await pending;
  assert.deepEqual(a.findings.map(f => f.type), ["phone"]);
  assert.deepEqual(b.findings.map(f => f.type), ["email"]);
  assert.deepEqual(a.metadata.coverage, { vision: "ok" });
  assert.equal(b.metadata.coverage, undefined);
  assert.equal(state.calls, 1);
  assert.equal((await scan(second)).findings[0].type, "email");
});

test("client disconnect during detection releases the slot after work settles", { timeout: 15000 }, async () => {
  const started = Promise.withResolvers(), gate = Promise.withResolvers(), done = Promise.withResolvers();
  handlers.ocr = async bytes => {
    started.resolve();
    await gate.promise;
    done.resolve();
    return detect(bytes);
  };
  const controller = new AbortController();
  const closed = new Promise(resolve => server.prependOnceListener("request", (_, res) => res.once("close", resolve)));
  const pending = post(origin, imageForm(blank), 200, undefined, { signal: controller.signal });
  try {
    await started.promise;
    controller.abort();
    await assert.rejects(pending, { name: "AbortError" });
    await closed;
  } finally { gate.resolve(); }
  await done.promise;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.writes.length, 0);
  assert.equal((await scan(second)).findings[0].type, "email");
});
