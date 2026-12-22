import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { buildReport } from "../src/services/riskService.js";

// Fixed, synthetic alpha masks make the threshold transition independent
// of font substitution. Only the atlas and the OCR proposals are simulated.
const masks = {
  "٠": ["11", "11"],
  "٤": ["00111","01100","11000","11000","01110","01110","11000","11000","01100","00111"],
  "٥": ["01110","11011","10001","10001","10001","11011","01110"],
  "٦": ["11111","11111","00011","00011","00011","00011","00011","00011","00011","00011"],
  "-": ["111"],
};
const width = 712, height = 184;
const band = { left: 32, top: 108, width: 64, height: 11 };
const box = { x0: 32, y0: 108, x1: 96, y1: 119 };
const blue = [23, 89, 185], red = [206, 41, 62];

async function contact({ color = blue, dark = false, bridge = true, prefix = "٠٥٥", noise } = {}) {
  const bg = dark ? 18 : 255;
  const rgb = Buffer.alloc(width * height * 3, bg);
  const [gray] = await sharp(Buffer.from(color), { raw: { width: 1, height: 1, channels: 3 } })
    .grayscale().raw().toBuffer();
  const fringe = Array(3).fill(Math.round(bg + .56 * (gray - bg)));
  const put = (x, y, value) => rgb.set(value, (y * width + x) * 3);
  const starts = [33, 38, 43, 48, 52, 58, 65, 72, 77, 80, 87];
  for (const [i, char] of [...("٠٠٠٠٤٥٦-" + prefix)].entries()) {
    const rows = masks[char];
    const top = 113 - Math.floor(rows.length / 2);
    rows.forEach((row, y) => [...row].forEach((bit, x) => {
      if (bit === "1") put(starts[i] + x, top + y, color);
    }));
  }
  // Two faint columns join ٥ and ٦. The dash and prefix have faint edges too.
  if (bridge) for (const x of [63, 64, 75, 85, 92]) put(x, 113, fringe);
  if (noise) noise(put, color, fringe, Array(3).fill(bg));
  const border = Buffer.from(`<svg width="153" height="28" xmlns="http://www.w3.org/2000/svg">
    <rect x="1" y="1" width="151" height="26" rx="13" stroke="rgb(${color.join(",")})" fill="none"/>
  </svg>`);
  return sharp(rgb, { raw: { width, height, channels: 3 } })
    .composite([{ input: border, left: 21, top: 99 }]).png().toBuffer();
}

test("Arabic contact recovery separates a faint bridge without inventing digits", async t => {
  t.mock.module("sharp", { exports: { default: (input, options) => {
    if (!input?.text?.text) return sharp(input, options);
    const rows = masks[input.text.text] ?? ["0"];
    return {
      extractChannel() { return this; }, raw() { return this; },
      async toBuffer() {
        return { data: Buffer.from([...rows.join("")].map(bit => Number(bit) * 255)),
          info: { width: rows[0].length, height: rows.length } };
      },
    };
  } } });
  let calls = 0;
  t.mock.module("tesseract.js", { exports: {
    OEM: { LSTM_ONLY: 1 },
    createWorker: async () => ({ async recognize() {
      calls++;
      return { data: { text: "contact", blocks: [] } };
    } }),
  } });
  t.mock.module("../src/services/phoneBands.js", { exports: {
    phoneBands: () => [band], trimPhonePadding() {},
  } });
  const { readDigitGroups } = await import("../src/services/digitShapes.js");
  const { ocrAnalyze } = await import("../src/services/ocrService.js");
  const read = (image, arabicPhone = true) => readDigitGroups(image, { width, height }, box, { arabicPhone });

  await t.test("reported Linux component widths and four consecutive zeros", async () => {
    const image = await contact();
    const pixels = await sharp(image).removeAlpha().grayscale().raw().toBuffer();
    const columns = Array.from({ length: band.width }, (_, x) => Math.min(...Array.from(
      { length: band.height }, (_, y) => pixels[(band.top + y) * width + band.left + x])));
    const low = Math.min(...columns);
    const widths = fraction => columns.map(v => v <= 255 - (255 - low) * fraction ? "1" : "0")
      .join("").match(/1+/g).map(s => s.length);
    assert.deepEqual(widths(.5), [2,2,2,2,5,12,4,2,6,6]);
    assert.deepEqual(widths(.625), [2,2,2,2,5,5,5,3,2,5,5]);
    assert.equal(await read(image, false), null);
    const result = await read(image);
    assert.equal(result?.digits, "0550000456");
    assert.deepEqual(result.bbox, { x0: 33, y0: 108, x1: 93, y1: 118 });
    const landline = await contact({ bridge: false, prefix: "٠٤" });
    assert.equal((await read(landline))?.digits, "040000456");
  });

  await t.test("rounded contacts keep the whole masked number without OCR retries", async () => {
    for (const options of [{}, { color: red }, { dark: true }, { dark: true, color: red }, { bridge: false }]) {
      calls = 0;
      const report = buildReport({ metadata: {}, aiFindings: await ocrAnalyze(await contact(options)) });
      assert.equal(calls, 2, JSON.stringify(options));
      assert.deepEqual(report.findings.map(f => f.type), ["phone"]);
      const [{ text, severity, box: b }] = report.findings;
      assert.equal(text, "Phone number");
      assert.equal(severity, "high");
      assert.doesNotMatch(JSON.stringify(report), /0550000456|٠٥٥|٠٠٠٠/);
      assert.deepEqual([b.x * width, b.y * height, (b.x + b.width) * width,
        (b.y + b.height) * height].map(Math.round), [29, 104, options.bridge === false ? 96 : 97, 122]);
    }
  });

  await t.test("invalid prefixes, unrelated digits and ambiguous segmentation stay rejected", async () => {
    for (const prefix of ["٠٤٥", "٦٥٥"]) {
      assert.deepEqual(await ocrAnalyze(await contact({ prefix })), []);
    }
    for (const noise of [
      (put, ink) => { for (const x of [63, 64]) put(x, 113, ink); }, // solid bridge
      (put, ink) => put(73, 112, ink), // too tall for a dash
      (put, ink) => put(96, 112, ink), // isolated speck
      (put, ink, faint) => {
        // Eleven spans, but a missing zero offsets a second split.
        for (let y = 112; y <= 113; y++) for (let x = 33; x <= 34; x++) put(x, y, faint);
        for (let y = 110; y <= 116; y++) put(82, y, faint);
      },
      (put, ink, faint) => { for (let y = 112; y <= 113; y++) for (let x = 33; x <= 34; x++) put(x, y, faint); },
      (put, ink, faint) => { for (let x = 58; x <= 62; x++) for (let y = 110; y <= 116; y++) put(x, y, faint); put(60, 112, ink); },
    ]) assert.equal(await read(await contact({ noise })), null);
  });
});
