import { test, after } from "node:test";
import assert from "node:assert/strict";
import { APIError } from "openai/error";
import { setup, blank, box } from "./fixtures/visionHarness.js";

// A failed Vision check keeps the local findings, the public coverage states
// and the stored summary free of the key and the provider's text.
const SECRET = "sk-sentinel-scan-5d20";
const { state, origin, close } = await setup();
after(close);

async function scan(t, consent = "true") {
  const logs = [];
  for (const level of ["log", "warn", "error"]) {
    t.mock.method(console, level, (...args) => logs.push(args.join(" ")));
  }
  const form = new FormData();
  form.append("allowExternalAI", consent);
  form.append("image", new Blob([blank], { type: "image/png" }), `${SECRET}.png`);
  const res = await fetch(origin + "/api/scans", { method: "POST", body: form });
  const body = await res.text();
  return { status: res.status, body, report: JSON.parse(body), logs };
}

test("a rejected key fails only the Vision part of the scan", async t => {
  process.env.OPENAI_API_KEY = SECRET;
  process.env.VISION_DIAGNOSTICS = "true";
  state.ocr = [{ type: "phone", text: "masked", box, confidence: .9 }];
  state.writes.length = 0;
  state.calls = 0;
  state.reply = async () => {
    throw APIError.generate(401, { error: { message: `Incorrect API key ${SECRET}`, code: "invalid_api_key" } },
      `401 Incorrect API key ${SECRET}`, new Headers());
  };
  const { status, body, report, logs } = await scan(t);
  assert.equal(status, 200);
  assert.deepEqual(report.findings.map(f => f.type), ["phone"]);
  assert.deepEqual(report.metadata.coverage, { vision: "failed" });
  assert.equal(state.calls, 1);
  assert.deepEqual(logs, ["Vision check failed: vision_auth"]);
  const everything = body + logs.join(" ") + JSON.stringify(state.writes);
  assert.doesNotMatch(everything, /sentinel|5d20|Incorrect API key|invalid_api_key/);
  assert.equal(state.writes.length, 1);
});

test("without consent nothing is sent and nothing is logged", async t => {
  state.calls = 0;
  const { report, logs } = await scan(t, "false");
  assert.equal(state.calls, 0);
  assert.equal(report.metadata.coverage, undefined);
  assert.deepEqual(report.findings.map(f => f.type), ["phone"]);
  assert.deepEqual(logs, []);
});
