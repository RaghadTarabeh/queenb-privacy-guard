import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { iou } from "../src/services/geometry.js";
import { maskText } from "../src/services/textRules.js";

const width = 720, height = 190;
const word = (text, x0, x1, y0 = 40, y1 = 127) => ({ text, bbox: { x0, x1, y0, y1 } });
const line = (...words) => ({ words, text: words.map(w => w.text).join(" "), confidence: 92 });
const arabic = line(word("شارع", 175, 241), word("الغيوم", 71, 157));
const pixels = b => [b.x * width, b.y * height, b.width * width, b.height * height].map(Math.round);

// Fix ink extents independently of installed fonts. Detached marks at both
// extremes are deliberately much fainter than the main strokes.
function scene(background = 255, ink = 0) {
  const data = Buffer.alloc(width * height, background);
  function paint(x, y, w, h, value = ink) {
    for (let j = y; j < y + h; j++) data.fill(value, j * width + x, j * width + x + w);
  }
  for (const x of [70, 83, 101, 116, 143, 175, 188, 213, 237]) paint(x, 74, 4, 25);
  paint(70, 96, 87, 3);
  paint(175, 96, 66, 3);
  const faint = background === 0 ? 3 : background - 3;
  paint(194, 65, 1, 1, faint);
  paint(185, 68, 3, 2);
  paint(112, 104, 2, 2);
  paint(118, 107, 1, 1, faint);
  return { data, paint };
}

test("refine oversized location boxes on oriented pixels without losing detached marks", async t => {
  let lines;
  t.mock.module("tesseract.js", { exports: {
    OEM: { LSTM_ONLY: 1 },
    createWorker: async languages => ({
      async recognize(_, options) {
        const rows = languages.includes("ara") && !options.tessedit_pageseg_mode ? lines : [];
        return { data: { text: rows.map(r => r.text).join("\n"), blocks: [{ paragraphs: [{ lines: rows }] }] } };
      },
    }),
  } });
  const { ocrAnalyze } = await import("../src/services/ocrService.js");
  async function scan(rows, { data } = scene(), rotate = false) {
    lines = rows;
    const source = sharp(data, { raw: { width, height, channels: data.length / (width * height) } });
    if (rotate) source.rotate(270).withMetadata({ orientation: 6 });
    const hits = await ocrAnalyze(await source.png().toBuffer());
    for (const hit of hits) {
      assert.equal(hit.text, maskText(hit.type));
      const b = hit.box;
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 1 && b.y + b.height <= 1);
    }
    return hits;
  }

  await t.test("Linux word coordinates retain all Arabic dots and diacritics on light and dark backgrounds", async () => {
    for (const image of [scene(), scene(0, 255)]) {
      const hits = await scan([arabic], image);
      assert.deepEqual(hits.map(f => f.type), ["street_sign"]);
      const b = hits[0].box;
      assert.deepEqual(pixels(b), [69, 63, 174, 47]);
      const truth = { x: 70 / width, y: 65 / height, width: 171 / width, height: 43 / height };
      assert.ok(iou(b, truth) >= .5);
      const margins = [(truth.x - b.x) * width, (truth.y - b.y) * height,
        (b.x + b.width - truth.x - truth.width) * width, (b.y + b.height - truth.y - truth.height) * height];
      assert.ok(margins.every(m => m >= 0 && m <= 3));
      assert.doesNotMatch(JSON.stringify(hits), /شارع|الغيوم/);
    }
  });

  await t.test("EXIF orientation is applied before inspecting the rows", async () => {
    const [hit] = await scan([arabic], scene(), true);
    assert.deepEqual(pixels(hit.box), [69, 63, 174, 47]);
  });

  // Derive the matching gray with the same converter as the scanner. This
  // isolates color loss even if libvips changes its luminance rounding.
  async function coloredScene(color, lowContrast = false) {
    const [gray] = await sharp(Buffer.from(color), { raw: { width: 1, height: 1, channels: 3 } })
      .grayscale().toColourspace("b-w").raw().toBuffer();
    const data = Buffer.alloc(width * height * 3, gray);
    const ink = lowContrast ? gray + 10 : 255;
    for (const x of [70, 83, 101, 116, 143, 175, 188, 213, 237]) {
      for (let y = 74; y < 99; y++) data.fill(ink, (y * width + x) * 3, (y * width + x + 4) * 3);
    }
    return { data };
  }

  for (const [name, color, y, rotate] of [
    ["red mark above gray text region", [255, 0, 0], 65, false],
    ["blue dot below text on dark gray", [0, 0, 160], 107, false],
    ["rotated colored diacritic", [255, 0, 0], 65, true],
  ]) {
    await t.test(name + " survives equal grayscale luminance", async () => {
      const image = await coloredScene(color);
      const [plain] = await scan([arabic], image, rotate);
      assert.deepEqual(pixels(plain.box), [69, 72, 174, 29]);
      image.data.set(color, (y * width + 190) * 3);
      const [marked] = await scan([arabic], image, rotate);
      assert.deepEqual(pixels(marked.box), [69, 38, 174, 91]);
    });
  }

  await t.test("weak strokes on dark gray cannot justify trimming even with a colored mark", async () => {
    const color = [0, 0, 160];
    const image = await coloredScene(color, true);
    image.data.set(color, (65 * width + 190) * 3);
    const [hit] = await scan([arabic], image);
    assert.deepEqual(pixels(hit.box), [69, 38, 174, 91]);
  });

  await t.test("normal Hebrew and English signs keep the original padding", async () => {
    for (const text of ["רחוב העננים", "Nimbus Avenue"]) {
      const [hit] = await scan([line(word(text, 71, 241, 65, 108))]);
      assert.equal(hit.type, "street_sign");
      assert.deepEqual(pixels(hit.box), [69, 63, 174, 47]);
      const [oversized] = await scan([line(word(text, 71, 241))]);
      assert.deepEqual(pixels(oversized.box), [69, 63, 174, 47]);
    }
  });

  await t.test("transparency can carry marks invisible in the grayscale plane", async () => {
    const { data } = scene();
    const rgba = Buffer.alloc(width * height * 4, 255);
    for (let i = 0; i < data.length; i++) rgba.fill(data[i], i * 4, i * 4 + 3);
    const [opaque] = await scan([arabic], { data: rgba });
    assert.deepEqual(pixels(opaque.box), [69, 63, 174, 47]);
    rgba[(50 * width + 190) * 4 + 3] = 80;
    const [transparent] = await scan([arabic], { data: rgba });
    assert.deepEqual(pixels(transparent.box), [69, 38, 174, 91]);
  });

  await t.test("unrelated OCR categories retain their original geometry", async () => {
    const [email] = await scan([line(word("sample@example.org", 71, 241))]);
    assert.equal(email.type, "email");
    assert.deepEqual(pixels(email.box), [67, 36, 178, 95]);
  });

  await t.test("blank, low contrast, inconsistent background and isolated noise leave the box intact", async () => {
    const blank = scene(), noise = scene(), uneven = scene();
    blank.data.fill(255);
    noise.data.fill(255);
    noise.paint(121, 78, 2, 2);
    uneven.paint(69, 38, 174, 12, 180);
    for (const image of [blank, scene(205, 186), uneven, noise]) {
      const [hit] = await scan([arabic], image);
      assert.deepEqual(pixels(hit.box), [69, 38, 174, 91]);
    }
  });

  await t.test("neighboring text outside the box is ignored and a nearby number remains covered", async () => {
    const image = scene();
    image.paint(250, 45, 25, 15);
    image.paint(78, 117, 7, 4);
    const [hit] = await scan([line(word("شارع الغيوم ١٢", 71, 241))], image);
    assert.equal(hit.type, "address");
    const [x, y, w, h] = pixels(hit.box);
    assert.deepEqual([x, y, x + w, y + h], [69, 63, 243, 123]);
  });

  await t.test("multiline addresses and clipped image edges retain both fragments", async () => {
    const image = scene();
    image.paint(0, 0, 70, 16);
    image.paint(0, 24, 18, 14);
    const hits = await scan([line(word("15 Example", 0, 70, 0, 16)),
      line(word("Street", 0, 40, 24, 38))], image);
    assert.deepEqual(hits.map(f => f.type), ["address", "address"]);
    assert.deepEqual(hits.map(f => pixels(f.box)), [[0, 0, 72, 18], [0, 22, 42, 18]]);
  });
});
