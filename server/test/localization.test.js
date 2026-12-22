import { test } from "node:test";
import assert from "node:assert/strict";
import { locateLines } from "../src/services/ocrService.js";
import { maskText, findSensitiveText } from "../src/services/textRules.js";
import { buildReport } from "../src/services/riskService.js";

const size = { width: 500, height: 200 };
test("different numeric values keep separate categories in a mixed line", () => {
  const matches = findSensitiveText("ID: 123456782, هاتف ٠٥٤-١٢٣٤٥٦٧, רכב 12-345-67");
  assert.deepEqual(matches.map(m => m.type), ["id_number", "phone", "license_plate"]);
});
test("a checksum-valid ID with a landline prefix follows the ID context", () => {
  const value = Array.from({ length: 10 }, (_, n) => "02123456" + n)
    .find(s => findSensitiveText("ID: " + s)[0]?.type === "id_number");
  assert.ok(value);
  assert.deepEqual(findSensitiveText("Phone: " + value).map(f => f.type), ["phone"]);
  assert.deepEqual(findSensitiveText("ת.ז. " + value).map(f => f.type), ["id_number"]);
});
test("OCR separators and bidi marks inside tokens", () => {
  const [result] = locateLines([line([["05\u200f4", 40], ["-", 83], ["123", 130], ["45", 175], ["67", 220]])], size);
  assert.equal(result.type, "phone");
  assert.equal(result.box.x, 36 / 500);
  assert.equal(result.box.x + result.box.width, 264 / 500);
});
function line(tokens, y = 20, confidence = 85) {
  return { confidence, words: tokens.map(([text, x]) =>
    ({ text, bbox: { x0: x, x1: x + 40, y0: y, y1: y + 20 } })) };
}

test("RTL numbers map to their original tokens, excluding unrelated words", () => {
  const [result] = locateLines([line([["هاتف", 400], ["٠٥٤", 300], ["١٢٣", 250], ["٤٥٦٧", 200], ["آخر", 100]])], size);
  assert.equal(result.type, "phone");
  assert.equal(result.confidence, 0.85);
  assert.equal(result.box.x, 196 / 500);
  assert.equal(result.box.x + result.box.width, 344 / 500);
  assert.equal(result.box.y, 16 / 200);
});

for (const [language, first, second] of [
  ["English", [["15", 10], ["Example", 65]], [["Street", 10], ["extra", 110]]],
  ["Hebrew", [["רחוב", 400], ["דוגמה", 345]], [["15", 400], ["עוד", 300]]],
  ["Arabic", [["شارع", 400], ["المثال", 345]], [["١٥", 400], ["آخر", 300]]],
]) {
  test(language + " nearby address fragments", () => {
    const parts = locateLines([line(first), line(second, 46, 72)], size);
    assert.deepEqual(parts.map(f => f.type), ["address", "address"]);
    assert.equal(parts[1].box.width.toFixed(3), "0.088");
    assert.equal(parts[1].confidence, 0.72);
  });
  test(language + " distant rows and separate columns", () => {
    assert.deepEqual(locateLines([line(first), line(second, 140)], size), []);
    assert.deepEqual(locateLines([line(first), line([[second[0][0], 220]], 46)], size), []);
  });
}
for (const [type, tokens] of [
  ["street_sign", [["Nimbus", 70], ["Avenue", 120]]],
  ["address", [["רחוב", 170], ["העננים", 120], ["15", 70]]],
  ["school", [["مدرسة", 120], ["الورود", 70]]],
  ["house_number", [["Building", 70], ["Number", 120], ["48", 170]]],
  ["package_label", [["Shipping", 70], ["Label", 120]]],
]) {
  test(type + " covers every word with only a two-pixel margin", () => {
    const results = locateLines([line(tokens)], size);
    assert.deepEqual(results.map(f => f.type), [type]);
    const { x, y, width, height } = results[0].box;
    assert.deepEqual([x * size.width, y * size.height,
      (x + width) * size.width, (y + height) * size.height].map(Math.round),
    [68, 18, Math.max(...tokens.map(([, left]) => left)) + 42, 42]);
  });
}
test("clip edges, reject invalid geometry and missing confidence", () => {
  const item = line([["demo@example.org", 479]], 182);
  const [f] = locateLines([item], size);
  assert.equal(f.box.x + f.box.width, 1);
  assert.equal(f.box.y + f.box.height, 1);
  assert.ok(f.box.width > 0 && f.box.height > 0);
  assert.deepEqual(locateLines([{...item, confidence: NaN}], size), []);
  delete item.words[0].bbox;
  assert.deepEqual(locateLines([item], size), []);
});
test("same tokens at distinct positions stay distinct", () => {
  const results = locateLines([line([["@sample", 0], ["@sample", 220]])], size);
  assert.equal(results.length, 2);
  assert.equal(results[0].box.x, 0);
  assert.equal(results[1].box.x, 216 / 500);
});
for (const sample of ["123456782", "054-1234567", "demo@example.org", "Example High School",
  "شارع المثال ٤", "4111111111111111", "12-345-67", "@example"]) {
  const [match] = findSensitiveText(sample);
  test("masked report for " + match.type, () => {
    const aiFindings = locateLines([line([[sample, 20]])], size);
    const report = buildReport({ metadata: {}, aiFindings });
    assert.equal(report.findings.length, 1);
    assert.equal(report.findings[0].text, maskText(match.type, sample));
    assert.ok(!JSON.stringify(report).includes(sample));
    assert.equal(report.findings[0].source, "image");
  });
}
