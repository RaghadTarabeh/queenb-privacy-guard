import assert from "node:assert/strict";
import { cases, safe, barcodeScene } from "./barcodeScene.js";
import { stages } from "./barcodePrivacyStatus.js";
import { mock } from "node:test";
import { once } from "node:events";
import express from "express";
import { barcodeAnalyze } from "../../src/services/barcodeService.js";
import { buildReport } from "../../src/services/riskService.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";

Object.assign(process.env, { AI_PROVIDER: "tesseract", VISION_ENABLED: "false", OPENAI_API_KEY: "", MONGO_URI: "" });
const writes = [], logs = [];
mock.module(new URL("../../src/config/db.js", import.meta.url), { exports: { isDBConnected: () => true } });
mock.module(new URL("../../src/models/Scan.js", import.meta.url), { exports: { default: {
  async create(summary) { writes.push(summary); return { _id: "mock-scan" }; },
} } });
for (const method of ["log", "info", "warn", "error", "debug"]) {
  mock.method(console, method, (...args) => logs.push(args));
}
// The people models are git-ignored, so a fresh checkout may not have them.
// Simulate that machine on request. The barcode privacy checks must still hold.
const withoutPeopleModels = process.argv.includes("--without-people-models");
if (withoutPeopleModels) {
  const modelFiles = new URL("../../src/services/modelFiles.js", import.meta.url);
  const { models, directory } = await import(modelFiles);
  mock.module(modelFiles, { exports: { models, directory,
    verifiedBytes: async () => { throw Object.assign(new Error("Model file absent"), { code: "ENOENT" }); },
  } });
}

let stage = stages.setup;
let server;
async function verify() {
  const app = express();
  app.use("/api/scans", (await import("../../src/routes/scanRoutes.js")).default);
  app.get("/test-error", () => { throw new Error(cases[0][1]); });
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const image = await barcodeScene();
  stage = stages.service;
  const hits = await barcodeAnalyze(image);
  safe(hits);
  stage = stages.count;
  assert.equal(hits.length, cases.length);
  const ordered = [];
  for (const [i, [type]] of cases.entries()) {
    stage = stages.serviceFinding;
    const hit = hits.find(h => h.type === type &&
      Math.floor((h.box.x+h.box.width/2)*2) === i%2 &&
      Math.floor((h.box.y+h.box.height/2)*4) === Math.floor(i/2));
    ordered.push(hit);
    const { x, y, width, height } = hit.box;
    assert.deepEqual(hit, { type, source: "barcode", confidence: 1, box: { x, y, width, height } });
    assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0 && x+width <= 1.001 && y+height <= 1.001);
    assert.equal(Math.floor((x+width/2)*2), i%2);
    assert.equal(Math.floor((y+height/2)*4), Math.floor(i/2));
  }
  stage = stages.merge;
  const { mergeFindings } = await import("../../src/services/aiService.js");
  const merged = mergeFindings(hits, []);
  safe(merged);
  assert.deepEqual(merged, hits);
  stage = stages.report;
  const risk = buildReport({ metadata: {}, aiFindings: merged });
  safe(risk);
  assert.equal(risk.findings.length, cases.length);
  stage = stages.http;
  const form = new FormData();
  form.append("image", new Blob([image], { type: "image/png" }), "synthetic.png");
  const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/scans", { method: "POST", body: form });
  const body = await res.text();
  safe(body);
  assert.equal(res.status, 200);
  const report = JSON.parse(body);
  safe(report);
  assert.equal(report.riskLevel, "high");
  assert.equal(report.scanId, "mock-scan");
  // An incomplete people check appends a notice to the first finding's tip.
  // The notice is report text, not code content: verify it, then compare the barcode fields.
  stage = stages.peopleCoverage;
  const people = report.metadata.peopleDetection;
  assert.ok(people);
  if (withoutPeopleModels) assert.deepEqual(people, { face: "missing", person: "missing" });
  if (people.face !== "ok" || people.person !== "ok") {
    const notice = " Some checks for faces or people were unavailable. Review the photo before sharing.";
    assert.ok(report.findings[0].tip.endsWith(notice));
    report.findings[0].tip = report.findings[0].tip.slice(0, -notice.length);
  }
  for (const [i, [type, , severity]] of cases.entries()) {
    stage = stages.httpFinding;
    const hit = ordered[i];
    const finding = report.findings.find(f => f.type === type && f.box?.x === hit.box.x && f.box?.y === hit.box.y);
    const expected = buildReport({ metadata: {}, aiFindings: [{ ...hit, source: "image" }] }).findings[0];
    const standalone = risk.findings.find(f => f.type === type && f.box.x === hit.box.x && f.box.y === hit.box.y);
    assert.deepEqual(finding, standalone);
    assert.deepEqual({ ...finding, tip: expected.tip }, expected);
    assert.ok(finding.tip === expected.tip || (finding.tip === "" && report.findings.some(f => f.tip === expected.tip)));
    assert.equal(finding.severity, severity);
    assert.ok(finding.label && expected.tip);
  }
  stage = stages.summary;
  assert.deepEqual(writes, [{ riskLevel: "high", findingTypes: [...new Set(report.findings.map(f => f.type))] }]);
  safe(writes);
  stage = stages.errorResponse;
  const failure = await fetch("http://127.0.0.1:" + server.address().port + "/test-error");
  assert.equal(failure.status, 500);
  safe(await failure.text());
  safe(logs);
}

let status = 0;
try {
  await verify();
} catch {
  status = stage;
} finally {
  if (server?.listening) {
    const error = await new Promise(resolve => server.close(resolve));
    if (error && !status) status = stages.cleanup;
  }
}
// OCR workers are intentionally long-lived. End this isolated process explicitly.
process.exit(status);
