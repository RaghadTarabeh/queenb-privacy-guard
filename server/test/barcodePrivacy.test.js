import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildReport } from "../src/services/riskService.js";

test("barcode report fields are allowlisted even for personal categories, independently of OCR", () => {
  const box = { x: .1, y: .2, width: .3, height: .4 };
  const secret = "sentinel-private.invalid";
  const visible = { type: "email", source: "ocr", text: "Email address", box };
  const unsafe = { type: "email", source: "barcode", confidence: 1, text: secret,
    box: { ...box, preview: secret }, nested: { secret }, label: secret, tip: secret, description: secret };
  const report = buildReport({ metadata: {}, aiFindings: [unsafe, visible] });
  assert.ok(!JSON.stringify(report).includes(secret));
  assert.deepEqual(report.findings[0].box, box);
  assert.equal(report.findings[1].text, visible.text);
  const invalid = buildReport({ metadata: {}, aiFindings: [
    { ...unsafe, type: secret, confidence: secret, box: { ...box, x: secret } },
  ] });
  assert.ok(!JSON.stringify(invalid).includes(secret));
});

test("real barcode service and multipart scan never expose decoded contents", () => {
  // Isolate the long-lived local OCR workers. Only the database is mocked.
  const child = spawnSync(process.execPath, ["--experimental-test-module-mocks",
    fileURLToPath(new URL("./fixtures/barcodePrivacy.js", import.meta.url))],
    { encoding: "utf8", timeout: 120000 });
  assert.equal(child.status, 0, child.stdout || child.error?.message);
});

test("barcode privacy holds when the local people models are missing", () => {
  // Regression: a checkout without the git-ignored models failed at "HTTP qr_code",
  // because the incomplete people notice is appended to the first finding's tip.
  const child = spawnSync(process.execPath, ["--experimental-test-module-mocks",
    fileURLToPath(new URL("./fixtures/barcodePrivacy.js", import.meta.url)), "--without-people-models"],
    { encoding: "utf8", timeout: 120000 });
  assert.equal(child.status, 0, child.stdout || child.error?.message);
});
