import sharp from "sharp";
import { ocrAnalyze } from "../../src/services/ocrService.js";

const samples = [
  ["email", "demo@example.org", 40],
  ["phone", "054-1234567", 36],
  ["small", "demo@example.org", 12],
  ["contrast", "054-1234567", 22, "#bdbdbd"],
  ["tilted", "demo@example.org", 32, "black", 3],
  ["control", "ORDER 2026", 32],
];
let tp = 0, fp = 0, fn = 0;
const start = performance.now();
for (const [name, text, size, color = "black", angle = 0] of samples) {
  const expected = text.includes("@") ? "email" : text.startsWith("0") ? "phone" : null;
  const image = await sharp(Buffer.from(`<svg width="600" height="120">
    <rect width="100%" height="100%" fill="white"/>
    <text x="25" y="70" transform="rotate(${angle} 25 70)" font-family="Arial" font-size="${size}" fill="${color}">${text}</text>
  </svg>`)).png().toBuffer();
  const results = await ocrAnalyze(image);
  const hit = Number(results.some(f => f.type === expected));
  tp += hit;
  fp += results.length - hit;
  fn += Number(Boolean(expected)) - hit;
  console.log(name, hit, results.length);
}
let failed = Boolean(fn || fp);
// Arial glyphs checked visually on Windows. Require both Arabic examples.
for (const [name, text, size, expected] of [
  ["tiny9", "demo@example.org", 9, "email"],
  ["tiny10", "demo@example.org", 10, "email"],
  ["tiny11", "demo@example.org", 11, "email"],
  ["Hebrew", "בית ספר דוגמה", 46, "school"],
  ["Arabic", "مدرسة المثال", 46, "school"],
  ["Arabic2", "مدرسة الأمل", 46, "school"],
]) {
  const image = await sharp({ text: { text, font: "Arial " + size, rgba: true } })
    .flatten({ background: "white" })
    .extend({ top: 28, bottom: 28, left: 30, right: 30, background: "white" })
    .png().toBuffer();
  const results = await ocrAnalyze(image);
  const hit = Number(results.some(f => f.type === expected));
  tp += hit;
  fp += results.length - hit;
  fn += 1 - hit;
  console.log(name, hit, results.length);
  if (!hit || results.length > hit) failed = true;
}
console.log({ tp, fp, fn, ms: Math.round(performance.now() - start) });
process.exit(failed ? 1 : 0);
