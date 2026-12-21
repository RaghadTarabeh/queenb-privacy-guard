import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { constants } from "node:os";
import { fileURLToPath } from "node:url";
import { stages } from "./fixtures/barcodePrivacyStatus.js";
import { buildReport } from "../src/services/riskService.js";

const timeout = 120000;

function checkChild({ status, signal, error }, withoutModels) {
  if (status === 0 && signal == null && !error) return;
  const scenario = withoutModels ? "missing-people-models" : "standard";
  const stage = Object.keys(stages).find(key => stages[key] === status) ?? "unknown";
  const known = (value, names) => typeof value === "string" && Object.hasOwn(names, value)
    ? value : "unknown";
  const code = error ? known(error.code, constants.errno) : "none";
  const termination = signal == null ? "none" : known(signal, constants.signals);
  // Never attach the child result, its Error, or any captured text to an assertion.
  assert.fail(`Barcode privacy scenario=${scenario} stage=${stage} exit=${Number.isInteger(status) ? status : "none"}` +
    ` signal=${termination} spawnCode=${code} timedOut=${code === "ETIMEDOUT"} timeoutMs=${timeout}`);
}

function runFixture(withoutModels) {
  // Isolate the long-lived OCR workers. Discard both streams at the source.
  const args = ["--experimental-test-module-mocks",
    fileURLToPath(new URL("./fixtures/barcodePrivacy.js", import.meta.url))];
  if (withoutModels) args.push("--without-people-models");
  let child;
  try {
    child = spawnSync(process.execPath, args, { stdio: "ignore", timeout });
  } catch (error) {
    child = { error };
  }
  checkChild(child, withoutModels);
}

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
  runFixture(false);
});

test("barcode privacy holds when the local people models are missing", () => {
  // Regression: a checkout without the git-ignored models failed at "HTTP qr_code",
  // because the incomplete people notice is appended to the first finding's tip.
  runFixture(true);
});

test("child diagnostics expose only scenario, stage and process status", () => {
  const sentinel = "private-synthetic.invalid";
  const failure = code => Object.assign(new Error(sentinel), { code, path: sentinel });
  checkChild({ status: 0, signal: null }, false);
  for (const [result, missing, expected] of [
    [{ status: stages.peopleCoverage }, true, "missing-people-models stage=peopleCoverage exit=47 signal=none spawnCode=none timedOut=false"],
    [{ status: 1 }, false, "standard stage=unknown exit=1 signal=none spawnCode=none timedOut=false"],
    [{ status: null, signal: "SIGTERM" }, false, "standard stage=unknown exit=none signal=SIGTERM spawnCode=none timedOut=false"],
    [{ error: failure("ENOENT") }, false, "standard stage=unknown exit=none signal=none spawnCode=ENOENT timedOut=false"],
    [{ status: 0, error: failure("ETIMEDOUT") }, true, "missing-people-models stage=unknown exit=0 signal=none spawnCode=ETIMEDOUT timedOut=true"],
    [{ status: sentinel, signal: sentinel, error: failure(sentinel) }, false, "standard stage=unknown exit=none signal=unknown spawnCode=unknown timedOut=false"],
  ]) {
    const child = { ...result, stdout: sentinel, stderr: sentinel, output: [Buffer.from(sentinel)] };
    assert.throws(() => checkChild(child, missing), err => {
      assert.ok(![err.stack, JSON.stringify(err)].join("").includes(sentinel));
      assert.equal(err.message, `Barcode privacy scenario=${expected} timeoutMs=120000`);
      return true;
    });
  }
});
