import assert from "node:assert/strict";
import sharp from "sharp";
import { ocrAnalyze } from "../../src/services/ocrService.js";

// Keep the same pair of workers alive across changes in script and font.
for (const [font, text, expected] of [
  ["Tahoma 18", "مدرسة النجوم", ["school"]],
  ["Arial 20", "Good morning", []],
  ["Segoe UI 18", "مدرسة النجوم", ["school"]],
  ["Arial 20", "صباح الخير", []],
  ["Tahoma 18", "مدرسة النجوم", ["school"]],
]) {
  const image = await sharp({ text: { text, font, rgba: true } })
    .flatten({ background: "white" })
    .extend({ top: 28, bottom: 28, left: 30, right: 30, background: "white" })
    .png().toBuffer();
  const hits = await ocrAnalyze(image);
  assert.deepEqual(hits.map(f => f.type), expected, font);
  assert.ok(!JSON.stringify(hits).includes(text));
}
process.exit(0);
