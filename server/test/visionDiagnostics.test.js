// Real OpenAI SDK against a local fake endpoint. No external request, no real key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { execFile } from "node:child_process";
import sharp from "sharp";
import OpenAI from "openai";

const SECRET = "sk-sentinel-vision-7f3a91";
const LEAK = /sentinel|7f3a91|Incorrect API key|Bearer|base64|data:image/i;
let reply = () => [500, {}];
let requests = [];
const endpoint = createServer((req, res) => {
  let body = "";
  req.on("data", chunk => { body += chunk; });
  req.on("end", () => {
    requests.push({ auth: req.headers.authorization, body });
    const [status, payload] = reply();
    if (status === "hang") return;
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(payload));
  });
}).listen(0, "127.0.0.1");
await once(endpoint, "listening");
const base = `http://127.0.0.1:${endpoint.address().port}/v1`;

Object.assign(process.env, {
  AI_PROVIDER: "tesseract", VISION_ENABLED: "true", OPENAI_API_KEY: SECRET,
  OPENAI_MODEL: "", OPENAI_BASE_URL: base, VISION_DIAGNOSTICS: "true",
});
const { visionAnalyze, classifyVisionError, visionModel, VISION_DIAGNOSTICS } =
  await import("../src/services/visionService.js");
const image = await sharp({ create: { width: 64, height: 48, channels: 3, background: "white" } }).png().toBuffer();

const message = text => ({ id: "resp_1", object: "response", status: "completed",
  output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text, annotations: [] }] }] });
const failure = (status, code) => [status, { error: { message: `Incorrect API key ${SECRET}`, type: "x", code } }];

async function run(t, status) {
  const logs = [];
  for (const level of ["log", "warn", "error"]) {
    t.mock.method(console, level, (...args) => logs.push(args.join(" ")));
  }
  requests = [];
  const coverage = {};
  const findings = await visionAnalyze(status === "bad-image" ? Buffer.from("not an image " + SECRET) : image, true, coverage);
  return { findings, coverage, logs };
}

const cases = [
  ["401", () => failure(401, "invalid_api_key"), "vision_auth"],
  ["403", () => failure(403, "unsupported_country_region_territory"), "vision_permission"],
  ["404", () => failure(404, "model_not_found"), "vision_model_unavailable"],
  ["429 rate", () => failure(429, "rate_limit_exceeded"), "vision_rate_limited"],
  ["429 quota", () => failure(429, "insufficient_quota"), "vision_quota"],
  ["500", () => failure(500, null), "vision_unknown"],
  ["incomplete", () => [200, { ...message("{}"), status: "incomplete" }], "vision_incomplete_response"],
  ["no text", () => [200, { ...message(""), output: [] }], "vision_incomplete_response"],
  ["invalid JSON", () => [200, message("{not json " + SECRET)], "vision_invalid_json"],
  ["wrong shape", () => [200, message(JSON.stringify({ objects: [], note: SECRET }))], "vision_invalid_output"],
  ["bad item", () => [200, message(JSON.stringify({ objects: [{ type: "passport" }] }))], "vision_invalid_output"],
];

test("each provider failure logs one fixed code and never the key or provider text", async t => {
  for (const [name, respond, code] of cases) {
    await t.test(name, async t => {
      reply = respond;
      const { findings, coverage, logs } = await run(t);
      assert.deepEqual(findings, []);
      assert.equal(coverage.vision, "failed");
      assert.deepEqual(logs, [`Vision check failed: ${code}`]);
      assert.equal(requests.length, 1, "no automatic paid retry");
      assert.equal(requests[0].auth, `Bearer ${SECRET}`);
      assert.match(requests[0].body, /"model":"gpt-6-luna"/, "a blank model uses the default");
      assert.ok(VISION_DIAGNOSTICS.includes(code));
    });
  }
});

test("a complete answer stays ok and logs nothing", async t => {
  reply = () => [200, message(JSON.stringify({ objects: [] }))];
  const { coverage, logs } = await run(t);
  assert.equal(coverage.vision, "ok");
  assert.deepEqual(logs, []);
});

test("an image that cannot be prepared is never sent", async t => {
  const { coverage, logs } = await run(t, "bad-image");
  assert.equal(coverage.vision, "failed");
  assert.deepEqual(logs, ["Vision check failed: vision_preprocessing"]);
  assert.equal(requests.length, 0);
});

test("network and timeout failures are told apart by the SDK error class", async () => {
  const closed = createServer().listen(0, "127.0.0.1");
  await once(closed, "listening");
  const port = closed.address().port;
  closed.close();
  await once(closed, "close");
  const errorOf = async client => client.responses.create({ model: "m", input: "x" }).then(() => null, e => e);
  const network = await errorOf(new OpenAI({ apiKey: SECRET, baseURL: `http://127.0.0.1:${port}/v1`, maxRetries: 0 }));
  assert.equal(classifyVisionError(network), "vision_network");
  reply = () => ["hang"];
  const timeout = await errorOf(new OpenAI({ apiKey: SECRET, baseURL: base, maxRetries: 0, timeout: 150 }));
  assert.equal(classifyVisionError(timeout), "vision_timeout");
  for (const odd of [undefined, null, "text", 42, { status: "401" }, new Error(SECRET)]) {
    assert.equal(classifyVisionError(odd), "vision_unknown");
  }
  assert.equal(classifyVisionError(new Proxy({}, { get() { throw Error(SECRET); } })), "vision_unknown");
});

test("health readiness follows provider, opt-in and key without any request", async () => {
  // The scan provider is fixed when the server starts, so each case is a fresh process.
  const script = `
    let requests = 0;
    globalThis.fetch = async () => { requests++; throw Error("blocked"); };
    for (const name of ["node:http", "node:https"]) {
      const http = (await import(name)).default;
      const request = http.request;
      http.request = (...args) => { requests++; return request(...args); };
    }
    const { visionReady } = await import(${JSON.stringify(new URL("../src/services/readiness.js", import.meta.url).href)});
    const { visionModel } = await import(${JSON.stringify(new URL("../src/services/visionService.js", import.meta.url).href)});
    console.log(JSON.stringify({ ready: visionReady(), model: visionModel(), requests }));`;
  const ready = env => new Promise((resolve, reject) => execFile(process.execPath,
    ["--input-type=module", "-e", script],
    { env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, OPENAI_BASE_URL: base, ...env } },
    (error, stdout) => error ? reject(error) : resolve(JSON.parse(stdout.trim().split("\n").at(-1)))));
  const on = { AI_PROVIDER: "tesseract", VISION_ENABLED: "true", OPENAI_API_KEY: SECRET };
  const cases = [
    [on, true], [{ ...on, OPENAI_MODEL: "   " }, true],
    [{ ...on, AI_PROVIDER: "mock" }, false], [{ VISION_ENABLED: "true", OPENAI_API_KEY: SECRET }, false],
    [{ ...on, AI_PROVIDER: "unknown" }, false], [{ ...on, VISION_ENABLED: "false" }, false],
    [{ ...on, VISION_ENABLED: "TRUE" }, false], [{ ...on, OPENAI_API_KEY: "  " }, false],
    [{ AI_PROVIDER: "tesseract", VISION_ENABLED: "true" }, false],
  ];
  requests = [];
  for (const [env, expected] of cases) {
    const result = await ready(env);
    assert.equal(result.ready, expected, JSON.stringify({ ...env, OPENAI_API_KEY: env.OPENAI_API_KEY && "set" }));
    assert.equal(result.requests, 0);
    if (env.OPENAI_MODEL !== undefined) assert.equal(result.model, "gpt-6-luna");
    assert.doesNotMatch(JSON.stringify(result), LEAK);
  }
  assert.equal(requests.length, 0);
});

test("without VISION_DIAGNOSTICS the failure stays silent", async t => {
  delete process.env.VISION_DIAGNOSTICS;
  try {
    reply = () => failure(401, "invalid_api_key");
    const { coverage, logs } = await run(t);
    assert.equal(coverage.vision, "failed");
    assert.deepEqual(logs, []);
  } finally {
    process.env.VISION_DIAGNOSTICS = "true";
  }
});

test("no diagnostic code can carry a secret", () => {
  for (const code of VISION_DIAGNOSTICS) assert.match(code, /^vision_[a-z_]+$/);
  assert.doesNotMatch(VISION_DIAGNOSTICS.join(" "), LEAK);
});

test.after(() => endpoint.close());
