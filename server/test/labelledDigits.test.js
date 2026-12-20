import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { maskText, normalizeText } from "../src/services/textRules.js";

// Use the classifier's 12x16 grid to make the cross-script tie reproducible
// without depending on the OS font fallback. The observed ring differs from
// Western zero in 21 pixels and Arabic five in 24 (scores .109 and .125).
function glyph(char) {
  const mask = Buffer.alloc(12 * 16);
  const ring = ["0", "٥", "○"].includes(char);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) {
    const edge = x < 2 || x > 9 || y < 2 || y > 13;
    const i = y * 12 + x;
    // Distinct control shapes with the same outer bounds.
    const bit = (char.charCodeAt(0) >> (i % 12)) & 1;
    mask[i] = (ring ? edge : y === 0 || y === 15 || bit) ? 255 : 0;
  }
  if (char === "0" || char === "٥") {
    for (let i = 0; i < (char === "0" ? 21 : 24); i++) {
      const x = char === "0" ? 2 + i % 2 : 9 - i % 2;
      mask[(2 + Math.floor(i / 2)) * 12 + x] = 255;
    }
  }
  return mask;
}

function row(text, x, y, width) {
  return { text, confidence: 95, words: [{ text, bbox: { x0: x, x1: x + width, y0: y, y1: y + 16 } }] };
}

test("labelled digit recovery requires independent script evidence and validates the complete value", async t => {
  let lines, workers = 0;
  // Mock only the atlas font rendering and the initial OCR transcripts.
  // The actual crop, segmentation, classification and validation run normally.
  t.mock.module("sharp", { exports: { default: (input, options) => {
    if (!input?.text?.text) return sharp(input, options);
    const pixels = glyph(input.text.text);
    return {
      extractChannel() { return this; }, raw() { return this; },
      async toBuffer() { return { data: pixels, info: { width: 12, height: 16 } }; },
    };
  } } });
  t.mock.module("tesseract.js", { exports: {
    OEM: { LSTM_ONLY: 1 },
    createWorker: async languages => {
      workers++;
      return { async recognize() {
        const result = languages.includes("ara") ? lines : [];
        return { data: { text: result.map(l => l.text).join("\n"), blocks: [{ paragraphs: [{ lines: result }] }] } };
      } };
    },
  } });
  const { ocrAnalyze } = await import("../src/services/ocrService.js");
  async function check(label, printed, expected, address = false) {
    const raw = { width: 640, height: 200, channels: 1 };
    const data = Buffer.alloc(raw.width * raw.height, 255);
    let left = 40;
    for (const char of printed) {
      if (char === " ") { left += 18; continue; }
      const ink = glyph(char);
      for (let i = 0; i < ink.length; i++) {
        if (ink[i]) data[(110 + Math.floor(i / 12)) * raw.width + left + i % 12] = 0;
      }
      left += 16;
    }
    lines = [row("unreadable", 40, 110, left - 44)];
    if (label) lines.unshift(row(label, 40, 65, 140));
    if (address) lines.unshift(row("شارع الورود ١٢", 40, 15, 180));
    const image = await sharp(data, { raw }).png().toBuffer();
    const hits = await ocrAnalyze(image);
    assert.deepEqual(hits.map(f => f.type), [...(address ? ["address"] : []), ...expected]);
    for (const hit of hits) assert.equal(hit.text, maskText(hit.type));
    assert.doesNotMatch(JSON.stringify(hits), /الورود|123456782|0521234567/);
    assert.ok(!JSON.stringify(hits).includes(normalizeText(printed)));
    if (expected.length) {
      const b = hits.at(-1).box;
      assert.deepEqual([b.x * raw.width, b.y * raw.height, (b.x + b.width) * raw.width,
        (b.y + b.height) * raw.height].map(Math.round), [36, 106, left, 130]);
    }
  }

  const id = "رقم الهوية", phone = "رقم الهاتف", ambiguous = "١٢٣٤○٦٧٨٢";
  await t.test("one tied five among eight Arabic digits, including repeated scans", async () => {
    await check(id, ambiguous, ["id_number"]);
    await check(id, "123456782", ["id_number"]);
    await check("תעודת זהות", "123456782", ["id_number"]);
    await check(id, "۱۲۳۴۵۶۷۸۲", ["id_number"]);
    await check(id, "١٢٣٤٥٦٧٨٢", ["id_number"]);
    await check(id, ambiguous, ["id_number"]);
  });
  await t.test("invalid checksums, weak script evidence and unrelated labels", async () => {
    await check(id, "١٢٣٤○٦٧٨٣", []);
    await check(id, "123456783", []);
    await check(id, "1٢٣٤○٦٧٨٢", []);
    await check(id, "1234○6782", []);
    await check("", ambiguous, []);
    await check("Order", ambiguous, []);
    await check("رقم الطلب", ambiguous, []);
    await check("بطاقة", ambiguous, []);
  });
  await t.test("a labelled grouped mobile below an address needs its own prefix and layout", async () => {
    await check(phone, "٤○٦٧ ١٢٣ ٠○٢", ["phone"], true);
    await check(phone, "٤○٦٧ ١٢٣ ٠○٢", ["phone"], true);
    await check(phone, "٤○٦٧ ١٢٣ ٠٤٢", [], true);
    await check(phone, "٠○٢١٢٣٤○٦٧", [], true);
    await check("Order", "٤○٦٧ ١٢٣ ٠○٢", [], true);
  });
  assert.equal(workers, 2);
});
