import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { findSensitiveText, maskText } from "../src/services/textRules.js";
import { buildReport } from "../src/services/riskService.js";
import { iou } from "../src/services/geometry.js";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

process.env.OPENAI_API_KEY = "mock-only";
process.env.OPENAI_BASE_URL = "http://127.0.0.1:1/v1";
process.env.VISION_ENABLED = "true";
globalThis.fetch = () => { throw Error("network blocked"); };
let request, objects;
mock.module("openai", { exports: { default: class {
  responses = { async create(body) {
    request = body;
    return { status: "completed", output_text: JSON.stringify({ objects }) };
  } };
} } });
mock.module("sharp", { exports: { default: () => ({
  rotate() { return this; }, resize() { return this; }, jpeg() { return this; },
  async toBuffer() { return Buffer.from("mock"); },
}) } });
const { visionAnalyze } = await import("../src/services/visionService.js");
const { mergeFindings } = await import("../src/services/aiService.js");

for (const [type, inputs] of Object.entries({
  street_sign: ["רחוב הכוכבים", "شارع النُّجوم", "Starlight Road"],
  house_number: ["Building Number 5", "בניין 7", "رقم المبنى ١٢"],
  package_label: ["Ship to:", "כתובת למשלוח", "عنوان الشحن"],
  school: ["مَـدْرَسَة الورود"],
  none: ["48", "2026-11-24", "Price 12.50", "I like school", "A building", "A road", "School", "Trees and cars"],
})) {
  inputs.forEach((s,i) => test(type + " location " + i, () => {
    const results = findSensitiveText(s);
    assert.deepEqual(results.map(m => m.type), type === "none" ? [] : [type]);
    for (const m of results) {
      assert.ok(s.slice(m.index, m.index + m.text.length) === m.text);
      assert.ok(!maskText(type,m.text).includes(s));
    }
  }));
}
const box = { x: 0.2, y: 0.2, width: 0.3, height: 0.15 };
const item = { type: "street_sign", box, confidence: 0.813, description: "private placeholder" };
test("IoU respects semantic differences and partial containment", () => {
  const exact = { type: "street_sign", box, confidence: 0.87 };
  assert.ok(Math.abs(iou(box, box)-1) < 1e-9);
  assert.equal(iou(box, null), 0);
  assert.deepEqual(mergeFindings([exact], [item]), [exact]);
  assert.equal(mergeFindings([exact], [{ ...item, type: "school" }]).length, 2);
  assert.equal(mergeFindings([exact], [{ ...item, box: { ...box, x: 0.45 } }]).length, 2);
  assert.equal(mergeFindings([exact], [{ ...item, box: { ...box, height: 0.55 } }]).length, 2);
  assert.equal(mergeFindings([{...exact, type: "address"}], [item]).length, 1);
  const upgraded = mergeFindings([exact], [{ ...item, type: "address", box: { ...box, x: 0.21 } }]);
  assert.equal(upgraded.length, 1);
  assert.equal(upgraded[0].type, "address");
  assert.equal(upgraded[0].confidence, item.confidence);
  assert.deepEqual(upgraded[0].box, exact.box);
});
test("mock Vision structured schema, risk levels and masked report", async () => {
  const severity = { street_sign: "medium", address: "high", house_number: "high",
    package_label: "high", document: "medium", school: "medium", license_plate: "medium", landmark: "low" };
  objects = Object.keys(severity).map(type => ({ ...item, type }));
  const aiFindings = await visionAnalyze(Buffer.alloc(0), true);
  const schema = request.text.format.schema.properties.objects.items;
  assert.ok(request.text.format.strict);
  assert.deepEqual(schema.properties.box.type, ["object","null"]);
  const report = buildReport({ aiFindings, metadata: {} });
  assert.equal(report.findings.length, objects.length);
  for (const f of report.findings) {
    assert.ok(schema.properties.type.enum.includes(f.type));
    assert.equal(f.severity, severity[f.type]);
    assert.equal(f.source, "image");
    assert.equal(f.confidence, item.confidence);
    assert.notEqual(f.text, item.description);
    assert.deepEqual(Object.keys(f).sort(), ["box","confidence","label","severity","source","text","tip","type"]);
  }
});
test("general landmark does not produce a blur region; malformed objects discarded", async () => {
  objects = [{ ...item, type: "landmark", box: null }, { ...item, box: null },
    { ...item, type: "unknown" }, { ...item, extra: true }, { ...item, confidence: 2 },
    ...[{ width: 0 }, { x: -1 }, { height: 2 }, { x: 0, y: 0, width: 1, height: 1 }]
      .map(change => ({ ...item, box: { ...box, ...change } }))];
  const vision = await visionAnalyze(Buffer.alloc(0), true);
  const { findings } = buildReport({ metadata: {}, aiFindings: mergeFindings([item], vision) });
  assert.equal(findings.length, 2);
  assert.equal(findings.filter(f => f.box).length, 1);
  assert.equal(findings[1].type, "landmark");
  assert.equal(findings[1].severity, "low");
});
test("edge padding is normalized", async () => {
  objects = [{ ...item, box: { x: 0.96, y: 0.97, width: 0.04, height: 0.03 } }];
  const [f] = await visionAnalyze(Buffer.alloc(0), true);
  const b = f.box;
  assert.ok(b.width > 0 && b.height > 0 && b.x + b.width <= 1 && b.y + b.height <= 1);
});
test("independent synthetic location OCR and EXIF orientation", () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL("./fixtures/location-eval.js", import.meta.url))],
    { encoding: "utf8", timeout: 120000 });
  console.log(run.stdout);
  assert.equal(run.status, 0);
  // Read the JSON summary line instead of the formatted object, which carries
  // ANSI color codes when FORCE_COLOR is set by the terminal or CI.
  const line = run.stdout.split(/\r?\n/).findLast(l => l.startsWith("LOCATION_EVAL_RESULT "));
  assert.ok(line, "location eval printed no result line");
  const { tp, fp } = JSON.parse(line.slice("LOCATION_EVAL_RESULT ".length));
  assert.ok(tp === 12 || tp === 13, `tp: ${tp}`);
  assert.equal(fp, 0);
  // The original check, on the same output without color codes.
  assert.match(stripVTControlCharacters(run.stdout), /tp: 1[23], fp: 0/);
});

test("location eval summary is read the same with colors forced or disabled", () => {
  // Same parsing as above, on a colored and a plain copy of one summary.
  const summary = { tp: 13, fp: 0, fn: 0, meanIoU: 0.9 };
  for (const env of [{ FORCE_COLOR: "1" }, { FORCE_COLOR: "0" }, { NO_COLOR: "1" }]) {
    const run = spawnSync(process.execPath, ["-e",
      `console.log(${JSON.stringify(summary)}); console.log("LOCATION_EVAL_RESULT " + JSON.stringify(${JSON.stringify(summary)}))`],
      { encoding: "utf8", env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env } });
    const line = run.stdout.split(/\r?\n/).findLast(l => l.startsWith("LOCATION_EVAL_RESULT "));
    assert.deepEqual(JSON.parse(line.slice("LOCATION_EVAL_RESULT ".length)), summary, JSON.stringify(env));
    assert.match(stripVTControlCharacters(run.stdout), /tp: 1[23], fp: 0/, JSON.stringify(env));
    if (env.FORCE_COLOR === "1") assert.match(run.stdout, /\x1b\[/, "colors were not forced");
  }
});
