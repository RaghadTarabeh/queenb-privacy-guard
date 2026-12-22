// Run from server. Fixed holdout; measure misses separately from overlap.
import sharp from "sharp";
import { ocrAnalyze } from "../../src/services/ocrService.js";
import { iou } from "../../src/services/geometry.js";
import assert from "node:assert/strict";
const cases = [
  ["he", ["street_sign", "רחוב העננים"]],
  ["ar", ["street_sign", "شارع الغيوم"]],
  ["en", ["street_sign", "Nimbus Avenue"]],
  ["building", ["house_number", "Building No. 48"]],
  ["school", ["school", "Moonleaf School"]],
  ["package", ["package_label", "Shipping Label"]],
  ["address", ["address", "83 Cloudleaf Road"]],
  ["mixed", ["school", "בית ספר עננים"], ["street_sign", "Skyfern Street"]],
  ["small", ["street_sign", "Lilacmist Road"]],
  ["regions", ["street_sign", "Fogbell Road"], ["street_sign", "Rainbell Street"]],
  ["orientation", ["address", "61 Bluefern Road"]],
  ["negative", [null, "I enjoy school"], [null, "Price 19.99"], [null, "2026-07-18"]],
  ["neutral", [null, "7641"], [null, "A tall building"], [null, "Cloudy today"]],
];
let tp = 0, fp = 0, fn = 0, sum = 0;
for (const [name, ...rows] of cases) {
  const small = name === "small";
  const width = small ? 230 : rows.length > 1 ? 1200 : 720;
  const height = small ? 80 : rows.length > 1 ? 620 : 190;
  const layers = [], truth = [];
  for (const [i, [type, text]] of rows.entries()) {
    const { data: input, info } = await sharp({ text: { text, font: small ? "Arial 13" : "Arial 38", rgba: true } })
      .png().toBuffer({ resolveWithObject: true });
    const left = small ? 20 : 70 + 210 * i, top = small ? 30 : 65 + 170 * i;
    layers.push({ input, top, left });
    if (type) truth.push({ type, box: { x: left / width, y: top / height, width: info.width / width, height: info.height / height } });
  }
  let image = await sharp({ create: { width, height, channels: 3, background: "white" } })
    .composite(layers).png().toBuffer();
  if (process.argv.includes("--preview") && ["he","ar","mixed"].includes(name)) console.log(image.toString("base64"));
  if (name === "orientation") image = await sharp(image).rotate(270).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const start = performance.now();
  const results = await ocrAnalyze(image);
  const scores = [];
  for (const target of truth) {
    const ranked = results.filter(r => r.type === target.type && r.box)
      .map(r => ({ r, score: iou(r.box, target.box) })).sort((a,b) => b.score - a.score);
    const best = ranked[0];
    if (!best || best.score < 0.5) { fn++; continue; }
    // IoU alone can hide a clipped house number or a missing row of dots.
    const b = best.r.box, t = target.box;
    const margins = [(t.x - b.x) * width, (t.y - b.y) * height,
      (b.x + b.width - t.x - t.width) * width,
      (b.y + b.height - t.y - t.height) * height];
    assert.ok(margins.every(px => px >= -1e-6 && px <= 3 + 1e-6),
      `${name} margins in pixels: ${margins}`);
    tp++; sum += best.score;
    scores.push(best.score.toFixed(3));
    results.splice(results.indexOf(best.r), 1);
  }
  fp += results.length;
  console.log(name, width, height, Math.round(performance.now() - start), scores.join(","), "extra", results.length);
  if (name === "orientation") assert.equal(scores.length, 1);
  if (name !== "mixed") assert.equal(scores.length, truth.length);
  assert.equal(results.length, 0);
}
console.log({ tp, fp, fn, meanIoU: sum / tp });
// Machine-readable summary for tests. JSON is never colorized, unlike the
// object above, which gets ANSI codes when FORCE_COLOR is set.
console.log("LOCATION_EVAL_RESULT " + JSON.stringify({ tp, fp, fn, meanIoU: sum / tp }));
process.exit(0);
