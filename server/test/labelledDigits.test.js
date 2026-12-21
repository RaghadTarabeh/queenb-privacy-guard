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

// Two narrow synthetic reference shapes for the five-pixel cells in the
// Linux layout. Keep the original atlas for the other fonts and tests.
function narrowGlyph(char) {
  return Buffer.from(Array.from({ length: 5 * 21 }, (_, i) =>
    i < 5 || i >= 100 || i % 5 === (char === "١" ? 2 : 0) ? 255 : 0));
}

test("labelled digit recovery requires independent script evidence and validates the complete value", async t => {
  let lines, workers = 0;
  // Mock only the atlas font rendering and the initial OCR transcripts.
  // The actual crop, segmentation, classification and validation run normally.
  t.mock.module("sharp", { exports: { default: (input, options) => {
    if (!input?.text?.text) return sharp(input, options);
    const { text, font } = input.text;
    const narrow = font === "Tahoma 40" && (text === "١" || text === "٠");
    const pixels = narrow ? narrowGlyph(text) : glyph(text);
    return {
      extractChannel() { return this; }, raw() { return this; },
      async toBuffer() { return { data: pixels, info: narrow ? { width: 5, height: 21 } : { width: 12, height: 16 } }; },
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
  async function check(label, printed, expected, address = false, gaps = null) {
    const raw = { width: 640, height: 200, channels: 1 };
    const data = Buffer.alloc(raw.width * raw.height, 255);
    let left = 40;
    for (const [index, char] of [...printed].entries()) {
      if (char === " ") { left += 18; continue; }
      const ink = glyph(char);
      for (let i = 0; i < ink.length; i++) {
        if (ink[i]) data[(110 + Math.floor(i / 12)) * raw.width + left + i % 12] = 0;
      }
      // Component coordinates are inclusive: gap = next left - current right.
      left += 11 + (gaps?.[index] ?? 5);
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
  await t.test("Linux place coordinates recover the RTL groups without reversing digits", async () => {
    const { readDigitGroups } = await import("../src/services/digitShapes.js");
    const cells = [[4,15],[18,29],[31,42],[46,60],[72,76],[80,91],[95,109],[120,124],[129,140],[145,156]];
    const size = { width: 162, height: 29 };
    const pixels = Buffer.alloc(size.width * size.height, 255);
    for (const [i, [left, right]] of cells.entries()) {
      const char = "٤○٦٧١٢٣٠○٢"[i];
      const width = right - left + 1;
      const ink = width === 5 ? narrowGlyph(char) : glyph(char);
      for (let y = 0; y < 21; y++) for (let x = 0; x < width; x++) {
        const pos = width === 5 ? y * 5 + x : Math.floor((y + .5) * 16 / 21) * 12 + Math.floor((x + .5) * 12 / width);
        if (ink[pos]) pixels[(y + 4) * size.width + left + x] = 0;
      }
    }
    const box = { x0: 4, x1: 157, y0: 4, y1: 25 };
    const hit = await readDigitGroups(null, size, box, { pixels, labelType: "phone" });
    assert.equal(hit?.digits, "0521234567");
    assert.deepEqual(hit.bbox, box);
    assert.equal(await readDigitGroups(null, size, box, { pixels }), null);
  });

  await t.test("only two distinct gaps in a labelled Arabic mobile authorize regrouping", async () => {
    const mobile = "٤○٦٧١٢٣٠○٢";
    const gaps = [3, 2, 4, 12, 4, 4, 11, 5, 5];
    await check(phone, mobile, ["phone"], true, gaps);
    await check(phone, mobile, ["phone"], true, [2,3,3,6,3,2,7,3,3]);
    await check(phone, mobile, ["phone"], true, [4,5,4,19,4,5,21,4,4]);
    for (const spacing of [
      Array(9).fill(4), [3,2,12,4,4,4,11,5,5], [3,2,4,12,4,4,5,5,5],
      [3,2,4,12,4,4,11,10,5], [3,2,4,8,4,4,8,7,5],
    ]) await check(phone, mobile, [], true, spacing);
    for (const label of ["", "Order", "رقم الطلب"]) await check(label, mobile, [], true, gaps);
    for (const value of ["٤○٦٧١٢٣٠٤٢", "4567123052", "4○٦٧١٢٣٠○٢", mobile.slice(1), mobile + "٢"]) {
      await check(phone, value, [], true, gaps);
    }
  });

  // With the expanded references the Linux five is read directly, so no glyph
  // is tied. The RTL 4-3-3 regrouping must not depend on a tie.
  await t.test("Linux place coordinates regroup a fully read Arabic mobile with no tied glyph", async () => {
    const { readDigitGroups } = await import("../src/services/digitShapes.js");
    const cells = [[4,15],[18,29],[31,42],[46,60],[72,76],[80,91],[95,109],[120,124],[129,140],[145,156]];
    const size = { width: 162, height: 29 };
    const box = { x0: 4, x1: 157, y0: 4, y1: 25 };
    async function read(chars, options) {
      const pixels = Buffer.alloc(size.width * size.height, 255);
      for (const [i, [left, right]] of cells.entries()) {
        const width = right - left + 1;
        const ink = width === 5 ? narrowGlyph(chars[i]) : glyph(chars[i]);
        for (let y = 0; y < 21; y++) for (let x = 0; x < width; x++) {
          const pos = width === 5 ? y * 5 + x : Math.floor((y + .5) * 16 / 21) * 12 + Math.floor((x + .5) * 12 / width);
          if (ink[pos]) pixels[(y + 4) * size.width + left + x] = 0;
        }
      }
      return readDigitGroups(null, size, box, { pixels, ...options });
    }
    const hit = await read("٤٥٦٧١٢٣٠٥٢", { labelType: "phone" });
    assert.equal(hit?.digits, "0521234567");
    assert.deepEqual(hit.bbox, box);
    // Without the phone label the digits stay one ungrouped token.
    assert.equal((await read("٤٥٦٧١٢٣٠٥٢", {}))?.digits, "4567123052");
    // An invalid prefix is grouped as one token and rejected by the caller.
    assert.notEqual((await read("٤٥٦٧١٢٣٠٤٢", { labelType: "phone" }))?.digits, "0421234567");
  });

  await t.test("a fully read Arabic mobile still needs the label, the 05 prefix and two clear gaps", async () => {
    const mobile = "٤٥٦٧١٢٣٠٥٢";
    const gaps = [3, 2, 4, 12, 4, 4, 11, 5, 5];
    await check(phone, mobile, ["phone"], true, gaps);
    await check(phone, mobile, ["phone"], true, [4,5,4,19,4,5,21,4,4]);
    for (const spacing of [
      Array(9).fill(4), [3,2,12,4,4,4,11,5,5], [3,2,4,12,4,4,5,5,5], [3,2,4,8,4,4,8,7,5],
    ]) await check(phone, mobile, [], true, spacing);
    for (const label of ["", "Order", "رقم الطلب"]) await check(label, mobile, [], true, gaps);
    for (const value of ["٤٥٦٧١٢٣٠٤٢", "٤٥٦٧١٢٣١٥٢", "4567123052", "4٥٦٧١٢٣٠٥٢", mobile.slice(1), mobile + "٢"]) {
      await check(phone, value, [], true, gaps);
    }
  });
  assert.equal(workers, 2);
});
