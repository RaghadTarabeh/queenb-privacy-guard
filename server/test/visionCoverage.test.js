import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { setup, blank, completed, passport, box, secret } from "./fixtures/visionHarness.js";

const { state, origin, close } = await setup();
after(close);
beforeEach(() => {
  state.calls = 0;
  state.writes.length = 0;
  state.reply = async () => completed([]);
  state.coverage = { face: "ok", person: "ok" };
  state.ocr = [];
  state.codes = [];
  state.people = [];
  state.metadata = {};
  process.env.VISION_ENABLED = "true";
  process.env.OPENAI_API_KEY = "mock-key-only";
});

async function scan(consent = ["true"], image = blank, { saveHistory = true } = {}) {
  const form = new FormData();
  for (const value of consent) form.append("allowExternalAI", value);
  if (saveHistory === false) form.append("saveHistory", "false");
  form.append("image", new Blob([image], { type: "image/png" }), "fixture.png");
  const res = await fetch(origin + "/api/scans", { method: "POST", body: form });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const body = await res.text();
  for (const value of [secret, "mock-key-only", "output_text", "data:image", "mock-model"]) {
    assert.ok(!body.includes(value));
  }
  const report = JSON.parse(body);
  assert.deepEqual(report.metadata.peopleDetection, state.coverage);
  return report;
}

test("an explicit save-history opt-out skips the mocked database write", async () => {
  await scan([]);
  assert.equal(state.writes.length, 1);
  state.writes.length = 0;
  await scan([], blank, { saveHistory: false });
  assert.deepEqual(state.writes, []);
});

test("valid empty Vision is successful and distinct from no request or unavailable", async () => {
  const empty = await scan();
  assert.deepEqual(empty.metadata.coverage, { vision: "ok" });
  assert.deepEqual(empty.findings, []);
  assert.equal(empty.riskLevel, "safe");
  for (const consent of [[], ["1"], ["true "], ["false"], ["true","true"], ["true","false"]]) {
    assert.ok(!("coverage" in (await scan(consent)).metadata));
  }
  process.env.VISION_ENABLED = "false";
  const skipped = await scan();
  assert.deepEqual(skipped.metadata.coverage, { vision: "skipped" });
  assert.equal(skipped.riskLevel, "low");
  assert.deepEqual(state.writes.at(-1), { riskLevel: "low", findingTypes: ["other"] });
  process.env.VISION_ENABLED = "true";
  process.env.OPENAI_API_KEY = "  ";
  assert.deepEqual((await scan()).metadata.coverage, { vision: "skipped" });
  assert.equal(state.calls, 1);
});

for (const [name, reply] of [
  ...["network", "timeout", "rate limit", "insufficient credits", "invalid model"].map(name =>
    [name, async () => { throw new Error(name + secret); }]),
  ["incomplete", async () => ({ ...completed([]), status: "incomplete" })],
  ["missing result", async () => null],
  ["unusable list", async () => completed({ detail: secret })],
  ["malformed object", async () => completed([{ ...passport, type: secret }])],
  ["provider error", async () => ({ ...completed([]), error: { message: secret } })],
]) {
  test("Vision failure without local findings: " + name, async t => {
    const logs = [];
    for (const method of ["warn","error","log","info","debug"]) t.mock.method(console, method, (...args) => logs.push(args));
    state.reply = reply;
    const report = await scan();
    assert.equal(state.calls, 1);
    assert.deepEqual(report.metadata.coverage, { vision: "failed" });
    assert.deepEqual(report.findings.map(f => [f.type, f.severity, f.label]),
      [["other", "low", "Incomplete scan"]]);
    assert.equal(report.riskLevel, "low");
    assert.deepEqual(state.writes, [{ riskLevel: "low", findingTypes: ["other"] }]);
    assert.deepEqual(logs, []);
  });
}

test("only re-encoded pixels reach Vision, only categories reach storage", async () => {
  const image = await sharp(blank).withExif({ IFD0: { Model: secret } }).jpeg().toBuffer();
  assert.ok((await sharp(image).metadata()).exif);
  state.metadata = { gps: { lat: 0, lon: 0 }, device: secret, takenAt: secret };
  const types = ["phone", "email", "id_number", "credit_card", "address", "school"];
  state.ocr = types.map(type => ({ type, text: secret, raw: secret, box: { ...box, raw: secret } }));
  state.codes = [{ type: "qr_code", source: "barcode", payload: secret, box }];
  let request;
  state.reply = async input => { request = input; return completed([]); };
  const report = await scan(["true"], image);
  assert.equal(request.store, false);
  assert.ok(!JSON.stringify(request).includes(secret));
  const content = request.input[0].content;
  assert.deepEqual(content.map(c => c.type), ["input_text", "input_image"]);
  const jpeg = Buffer.from(content[1].image_url.split(",")[1], "base64");
  assert.equal((await sharp(jpeg).metadata()).exif, undefined);
  assert.equal(report.metadata.hasMetadata, true);
  assert.ok(!("gps" in report.metadata));
  assert.ok(report.findings.every(f => !("value" in f)));
  assert.deepEqual(report.findings.find(f => f.type === "phone").box, box);
  assert.deepEqual(state.writes, [{ riskLevel: "high", findingTypes: ["gps", "device", "qr_code", ...types] }]);
  const history = await fetch(origin + "/api/scans");
  assert.equal(history.headers.get("cache-control"), "no-store");
  assert.deepEqual(await history.json(), []);
});

test("Vision image preparation failed before an external call", async () => {
  const report = await scan(["true"], Buffer.from("synthetic-invalid"));
  assert.equal(state.calls, 0);
  assert.equal(report.metadata.coverage.vision, "failed");
});

test("partial invalid result keeps safe valid boxes and marks coverage failed", async () => {
  state.reply = async () => completed([passport, null]);
  const report = await scan();
  assert.equal(report.metadata.coverage.vision, "failed");
  assert.deepEqual(report.findings.map(f => f.type), ["passport"]);
  assert.ok(report.findings[0].box);
  assert.deepEqual(state.writes, [{ riskLevel: "high", findingTypes: ["passport"] }]);
});

test("provider failure preserves local findings, coordinates, risk and summary privacy", async () => {
  state.ocr = [{ type: "phone", text: "Phone number", box }];
  state.codes = [{ type: "barcode", source: "barcode", box, confidence: 1 }];
  state.people = [{ type: "face", box }];
  state.metadata = { gps: { latitude: 1, longitude: 2 } };
  state.reply = async () => { throw Error(secret); };
  const report = await scan();
  assert.equal(report.metadata.coverage.vision, "failed");
  assert.equal(report.riskLevel, "high");
  const types = ["gps", "barcode", "phone", "face"];
  assert.deepEqual(report.findings.map(f => f.type), types);
  for (const f of report.findings.slice(1)) assert.deepEqual(f.box, box);
  assert.deepEqual(state.writes, [{ riskLevel: "high", findingTypes: types }]);
});

test("people coverage stays separate across success, failure and disabled Vision", async () => {
  state.coverage.face = "failed";
  assert.equal((await scan()).metadata.coverage.vision, "ok");
  state.reply = async () => { throw Error(secret); };
  assert.equal((await scan()).metadata.coverage.vision, "failed");
  state.coverage = { face: "ok", person: "busy" };
  process.env.VISION_ENABLED = "false";
  assert.equal((await scan()).metadata.coverage.vision, "skipped");
  assert.ok(!("coverage" in (await scan([])).metadata));
});

test("overlapping scans cannot leak Vision coverage into the next scan", async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  state.reply = () => { started.resolve(); return finish.promise; };
  const slow = scan();
  await started.promise;
  try {
    assert.ok(!("coverage" in (await scan([])).metadata));
    state.reply = async () => completed([passport]);
    const fast = await scan();
    assert.equal(fast.metadata.coverage.vision, "ok");
    assert.equal(fast.findings[0].type, "passport");
  } finally {
    finish.reject(Error(secret));
  }
  assert.equal((await slow).metadata.coverage.vision, "failed");
  assert.equal(state.calls, 2);
});
