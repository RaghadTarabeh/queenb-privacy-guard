import { after, test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { decode, decodeScreens } from "../src/services/peopleGeometry.js";
import { createPeopleDetector } from "../src/services/peopleService.js";
import { readScreens, textAngle } from "../src/services/screenService.js";
import { readNumbers } from "../src/services/ocrService.js";
import { suggestScreens } from "../src/services/aiService.js";
import { buildReport } from "../src/services/riskService.js";

globalThis.fetch = () => { throw Error("External access prohibited"); };
// The OCR worker stays warm for five minutes and would keep this process open.
after(() => readNumbers((worker) => worker.terminate()));

const size = { width: 640, height: 480 };
// One anchor of the stride 32 grid. classes: { cocoClass: score }
function output(...anchors) {
  const data = new Float32Array(8400 * 85);
  for (const { column, row, w = 200, h = 150, objectness = 1, classes } of anchors) {
    const at = (6400 + 1600 + row * 20 + column) * 85;
    data.set([0, 0, Math.log(w / 32), Math.log(h / 32), objectness], at);
    for (const [c, score] of Object.entries(classes)) data[at + 5 + Number(c)] = score;
  }
  return { output: { dims: [1, 8400, 85], data } };
}

test("laptops, monitors and phones become suggestions, other objects don't", () => {
  for (const type of [62, 63, 67]) {
    const [screen, ...rest] = decodeScreens(output({ column: 8, row: 6, classes: { [type]: 0.8 } }), size);
    assert.equal(rest.length, 0);
    assert.ok(Math.abs(screen.confidence - 0.8) < 1e-6);
    assert.ok(screen.box.x < 156 / 640 && screen.box.x + screen.box.width > 356 / 640);
  }
  // A person, a keyboard and a book.
  for (const type of [0, 66, 73]) {
    assert.deepEqual(decodeScreens(output({ column: 8, row: 6, classes: { [type]: 0.9 } }), size), []);
  }
  assert.deepEqual(decodeScreens(output({ column: 8, row: 6, classes: { 63: 0.5, 73: 0.6 } }), size), []);
  assert.deepEqual(decodeScreens(output({ column: 8, row: 6, classes: { 63: 0.39 } }), size), []);
});

test("one device gives one suggestion and two devices give two", () => {
  const same = [{ column: 8, row: 6, classes: { 63: 0.8 } }, { column: 9, row: 6, classes: { 62: 0.6 } }];
  assert.equal(decodeScreens(output(...same), size).length, 1);
  const two = [{ column: 4, row: 6, classes: { 63: 0.8 } }, { column: 15, row: 6, classes: { 67: 0.6 } }];
  assert.equal(decodeScreens(output(...two), size).length, 2);
});

test("screens don't change the people findings or their shape", async () => {
  const image = async () => ({ info: size, data: Buffer.alloc(0) });
  const faces = () => Object.fromEntries([8, 16, 32].flatMap((stride) => ["cls", "obj", "bbox"].map((key) => {
    const rows = (640 / stride) ** 2, cols = key === "bbox" ? 4 : 1;
    return [`${key}_${stride}`, { dims: [1, rows, cols], data: new Float32Array(rows * cols) }];
  })));
  const run = (anchors) => createPeopleDetector(
    async (type) => async () => (type === "face" ? faces() : output(...anchors)), image)(Buffer.alloc(0));
  assert.deepEqual(await run([]), { findings: [], coverage: { face: "ok", person: "ok" } });
  const found = await run([{ column: 8, row: 6, classes: { 63: 0.8 } }]);
  assert.deepEqual(found.findings, []);
  assert.equal(found.screens.length, 1);
  assert.deepEqual(decode("person", output({ column: 8, row: 6, classes: { 63: 0.8 } }), size), []);
});

test("a suggestion is low risk, says so, and gives way to a confirmed screen", () => {
  const box = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
  const [suggestion] = suggestScreens([{ box, confidence: 0.8 }]);
  const report = buildReport({ metadata: {}, aiFindings: [suggestion] });
  assert.equal(report.riskLevel, "low");
  assert.equal(report.findings[0].type, "screen");
  assert.equal(report.findings[0].label, "Possible screen");
  assert.equal(report.findings[0].suggested, true);
  const confirmed = { type: "screen", box, confidence: 0.9 };
  assert.deepEqual(suggestScreens([{ box, confidence: 0.8 }], [confirmed]), []);
  assert.equal(buildReport({ metadata: {}, aiFindings: [confirmed] }).findings[0].severity, "medium");
});

// ---------- Reading a tilted screen (real local OCR, drawn text) ----------
const W = 1500, H = 1500;
function screenPhoto(angle, value, dark = false) {
  const [back, ink] = dark ? ["#0b141a", "#e9edef"] : ["#ffffff", "#111111"];
  const row = (text, y, px = 26) => `<text x="90" y="${y}" font-family="Arial" font-size="${px}" fill="${ink}">${text}</text>`;
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="100%" height="100%" fill="#8a6242"/>
    <g transform="rotate(${angle} ${W / 2} ${H / 2}) translate(350 480)">
      <rect width="800" height="540" rx="16" fill="#17181b"/><rect x="20" y="20" width="760" height="500" fill="${back}"/>
      ${row("Study team", 90)}${row("Are you coming to practice today", 150)}${row("Yes see you there after school", 210)}
      ${row(value, 300, 30)}${row("Please bring the blue notebook", 390)}${row("Thanks and good night", 450)}
    </g></svg>`)).jpeg({ quality: 90 }).toBuffer();
}
const region = { box: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 } };
const CARD = "4242 4242 4242 4242"; // a published test number

test("the direction of text rows is measured, and a blank region has none", async () => {
  for (const angle of [-38, 0, 24, 50]) {
    const frame = await sharp(await screenPhoto(angle, CARD)).resize(700).grayscale().toColourspace("b-w")
      .raw().toBuffer({ resolveWithObject: true });
    assert.ok(Math.abs(textAngle(frame) - angle) <= 4, `${angle}`);
  }
  const blank = { data: Buffer.alloc(300 * 300, 200), info: { width: 300, height: 300 } };
  assert.equal(textAngle(blank), null);
});

test("private numbers are found on tilted, dark and upside down screens, in the right place", async () => {
  // The last value is the drawn length in pixels.
  for (const [angle, value, type, dark, length] of [
    [50, CARD, "credit_card", false, 292], [-38, "054-1234567", "phone", true, 177],
    [14, "test.user@example.com", "email", false, 315], [172, CARD, "credit_card", false, 292],
  ]) {
    const found = await readScreens(await screenPhoto(angle, value, dark), [region]);
    assert.deepEqual(found.map((f) => f.type), [type], `${type} at ${angle}`);
    // The first and last characters, turned the same way, both lie inside the region.
    const { box } = found[0];
    const turn = angle * Math.PI / 180;
    for (const along of [95, 90 + length - 5]) {
      const dx = 350 + along - W / 2, dy = 480 + 290 - H / 2;
      const x = (W / 2 + dx * Math.cos(turn) - dy * Math.sin(turn)) / W;
      const y = (H / 2 + dx * Math.sin(turn) + dy * Math.cos(turn)) / H;
      assert.ok(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height, `${type} place`);
    }
    assert.ok(box.width * box.height < 0.12, `${type} size`);
  }
});

test("other numbers on a screen are still rejected, and no screen means no reading", async () => {
  for (const value of ["4242 4242 4242 4243", "Order 054-1234567", "Room 1234 at 10:30"]) {
    assert.deepEqual(await readScreens(await screenPhoto(20, value), [region]), [], value);
  }
  assert.deepEqual(await readScreens(Buffer.alloc(0), []), []);
});
