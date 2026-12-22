// From server/ on Node 26: node --experimental-test-module-mocks --test test/vision-privacy.test.js
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";

// Isolated test process. Never import index.js, dotenv, the real SDK or database.
delete process.env.OPENAI_API_KEY;
delete process.env.VISION_ENABLED;
process.env.AI_PROVIDER = "tesseract";
process.env.OPENAI_MODEL = "mock-model";
process.env.OPENAI_BASE_URL = "http://127.0.0.1:1/v1";
globalThis.fetch = () => { throw Error("Network blocked"); };

const box = { x: 0.1, y: 0.1, width: 0.2, height: 0.1 };
const local = { type: "email", text: "masked", box, confidence: 0.9 };
const object = { type: "passport", description: "closed passport", confidence: 0.93, box };
let clients = 0;
const create = mock.fn(async () => ({
  status: "completed", output_text: JSON.stringify({ objects: [object] }),
}));
class MockOpenAI {
  constructor() {
    clients++;
    this.responses = { create };
  }
}
mock.module("openai", { exports: { default: MockOpenAI } });
mock.module("sharp", { exports: { default: () => ({
  rotate() { return this; }, resize() { return this; }, jpeg() { return this; },
  async toBuffer() { return Buffer.from("mock"); },
}) } });
function stub(path, exports) {
  mock.module(new URL("../src/" + path + ".js", import.meta.url), { exports });
}
stub("config/db", { isDBConnected: () => false });
stub("models/Scan", { default: {} });
stub("services/ocrService", { ocrAnalyze: async () => [local] });
stub("services/barcodeService", { barcodeAnalyze: async () => [{ ...local, type: "barcode" }] });
stub("services/metadataService", { readMetadata: async () => ({
  hasMetadata: true, gps: null, device: "synthetic", takenAt: null,
}) });
const { upload } = await import("../src/middleware/upload.js");
const { createScan } = await import("../src/controllers/scanController.js");

// Exercise real multipart parsing and JSON serialization without listening on a port.
async function scan(...values) {
  const parts = values.map(value =>
    '--abc\r\nContent-Disposition: form-data; name="allowExternalAI"\r\n\r\n' + value + '\r\n');
  const body = Buffer.from(parts.join("") +
    '--abc\r\nContent-Disposition: form-data; name="image"; filename="mock.png"\r\n' +
    'Content-Type: image/png\r\n\r\nmock\r\n--abc--\r\n');
  const req = Readable.from([body]);
  req.headers = { "content-type": "multipart/form-data; boundary=abc", "content-length": String(body.length) };
  await new Promise((resolve, reject) => upload.single("image")(req, {}, err => err ? reject(err) : resolve()));
  return new Promise((resolve, reject) =>
    createScan(req, { json: report => resolve(JSON.parse(JSON.stringify(report))) }, reject));
}

function configure(flag, key) {
  delete process.env.VISION_ENABLED;
  delete process.env.OPENAI_API_KEY;
  if (flag !== undefined) process.env.VISION_ENABLED = flag;
  if (key) process.env.OPENAI_API_KEY = "mock-only";
  create.mock.resetCalls();
}
function checkLocal(report) {
  assert.deepEqual(report.findings.map(f => f.type), ["device", "barcode", "email"]);
  assert.equal(report.riskLevel, "medium");
  assert.deepEqual(report.findings[2].box, box);
}
for (const [name, flag, key, ...consent] of [
  ["default off", undefined, false, "true"],
  ["key alone", undefined, true, "true"],
  ["disabled with key", "false", true, "true"],
  ["empty flag", "", true, "true"],
  ["invalid flag", "1", true, "true"],
  ["wrong case", "TRUE", true, "true"],
  ["missing key", "true", false, "true"],
  ["missing consent", "true", true],
  ["false consent", "true", true, "false"],
  ["invalid consent", "true", true, "TRUE"],
  ["duplicate true", "true", true, "true", "true"],
  ["duplicate consent", "true", true, "true", "false"],
]) {
  test(name, async () => {
    configure(flag, key);
    const report = await scan(...consent);
    checkLocal(report);
    assert.deepEqual(report.metadata.coverage,
      consent.length === 1 && consent[0] === "true" ? { vision: "skipped" } : undefined);
    assert.equal(clients, 0);
    assert.equal(create.mock.callCount(), 0);
  });
}

test("opt-in, normalized boxes, report contract and no consent reuse", async () => {
  configure("true", true);
  const report = await scan("true");
  assert.deepEqual(report.metadata.coverage, { vision: "ok" });
  assert.equal(create.mock.callCount(), 1);
  assert.deepEqual(Object.keys(report).sort(), ["findings", "metadata", "riskLevel"]);
  assert.equal(report.riskLevel, "high");
  const finding = report.findings.at(-1);
  assert.deepEqual(Object.keys(finding).sort(),
    ["box", "confidence", "label", "severity", "source", "text", "tip", "type"]);
  assert.equal(finding.source, "image");
  assert.deepEqual(finding.box, { x: 0.08, y: 0.08, width: 0.24, height: 0.14 });
  const localOnly = await scan();
  checkLocal(localOnly);
  assert.ok(!("coverage" in localOnly.metadata));
  configure("false", true);
  checkLocal(await scan("true"));
  assert.equal(create.mock.callCount(), 0);
});

for (const [name, reply] of [
  ["timeout", async () => { throw new DOMException("timeout", "AbortError"); }],
  ["invalid JSON", async () => ({ status: "completed", output_text: "{" })],
  ["invalid box", async () => ({ status: "completed", output_text: JSON.stringify({
    objects: [{ ...object, box: { ...box, width: 2 } }],
  }) })],
]) {
  test("local analysis survives " + name, async () => {
    configure("true", true);
    create.mock.mockImplementationOnce(reply);
    const report = await scan("true");
    checkLocal(report);
    assert.deepEqual(report.metadata.coverage, { vision: "failed" });
    assert.equal(create.mock.callCount(), 1);
  });
}
