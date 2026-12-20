// From server: node scripts/audit-edges.js. Synthetic local OCR only.
import sharp from "sharp";
import { render } from "./ocrFixtures.js";
import { canvasBox, match } from "./coverage.js";
import { ocrAnalyze } from "../src/services/ocrService.js";

const mobile = ["055-0000123", "phone"];
const mail = ["demo@example.org", "email"];
const scenes = [
  ["landline", [["(02) 000-0123", "phone"], ["+972 (55) 000 0123", "phone"]]],
  ["pair", [["055-0000123 052-0000123", "phone"]]],
  ["rtl", [["טלפון"], ["٠٥٥-٠٠٠٠١٢٣", "phone"], ["البريد"], mail]],
  ["dark", [mobile, mail], { dark: true, size: 19 }],
  ["faint", [mail], { light: true }],
  ["jpeg", [mobile], { format: "jpeg", quality: 32 }],
  ["skew", [mail], { angle: 5 }],
  ["orientation", [mobile, mail]],
  ["long", [mobile, ...Array.from({ length: 40 }, () => ["Update"]), mail],
    { height: 2450 }],
  ["edge", [mail], { edge: true }],
  ["identity", [["123456782", "id_number"], ["4111 1111 1111 1111", "credit_card"]]],
  ["street", [["83 Cloudleaf Road", "address"], ["12-345-67", "license_plate"]]],
  ["travel", [["Passport"], ["Boarding pass"], ["Gate B12"], ["Document"]]],
  ["numeric", [["10/12/2026"], ["$19.99"], ["12:35:00"], ["85%"], ["1920 x 1080"],
    ["Order 0550000123"], ["84712936471"]], { height: 550 }],
];

async function audit() {
  const failures = [];
  for (const [name, lines, options] of scenes) {
    const { image, truth, width, height } = await render({ name, lines, ...options });
    if (name === "pair") {
      // Equal-width digit runs, aligned to opposite edges of the full line.
      const single = await render({ lines: [mobile] });
      const box = single.truth[0].box;
      const right = truth[0].box.x + truth[0].box.width;
      truth[0].box = box;
      truth.push({ type: "phone", box: { ...box, x: right - box.width } });
    }
    // Store pixels counterclockwise. EXIF 6 restores the original upright truth.
    const input = name === "orientation"
      ? await sharp(image).rotate(270).withMetadata({ orientation: 6 }).jpeg().toBuffer()
      : image;
    const start = performance.now();
    const found = await ocrAnalyze(input);
    const ms = Math.round(performance.now() - start);
    const predictions = found.map(({ type, box }) => ({ type, box: canvasBox(box, width, height) }));
    if (predictions.some(p => !p.box)) throw Error("Invalid box in " + name);
    const { rows, extra } = match(truth, predictions);
    if (extra.length || rows.some(r => r.coverage < 0.999 || r.excess > 0.5)) failures.push(name);
    // Output per target: coverage / IoU / fraction of mask outside the target.
    console.log(name, ms, rows.map(r => r.type + "=" + (r.iou
      ? [r.coverage, r.iou, r.excess].map(v => v.toFixed(3)).join("/") : "miss")).join(" "),
      "extra", extra.map(p => p.type).join(","));
  }
  if (failures.length) throw Error("Review localization or detection: " + failures.join(", "));
}

// Terminate the persistent OCR worker after this standalone evaluation.
audit().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
