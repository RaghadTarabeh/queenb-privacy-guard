import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { readMetadata } from "../src/services/metadataService.js";
import { buildReport } from "../src/services/riskService.js";
import { findSensitiveText } from "../src/services/textRules.js";
import { locateLines } from "../src/services/ocrService.js";

test("EXIF GPS on either axis still triggers a high-risk finding", async () => {
  for (const [lat, lon] of [[0, 1], [1, 0], [0, 0], [1, null]]) {
    const IFD3 = { GPSLatitudeRef: "N", GPSLatitude: lat + "/1 0/1 0/1" };
    if (lon !== null) Object.assign(IFD3, { GPSLongitudeRef: "E", GPSLongitude: lon + "/1 0/1 0/1" });
    const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: "white" } })
      .withExif({ IFD3 }).jpeg().toBuffer();
    const metadata = await readMetadata(image);
    assert.deepEqual(metadata.gps, lon === null ? null : { lat, lon });
    const { findings } = buildReport({ metadata, aiFindings: [] });
    assert.deepEqual(findings.filter(f => f.type === "gps").map(f => f.severity),
      lon === null ? [] : ["high"]);
  }
});

const line = (text, x0, confidence = 90) => ({
  confidence, words: [{ text, bbox: { x0, y0: 10, x1: x0 + 120, y1: 34 } }],
});
const size = { width: 500, height: 100 };

test("two formatted local numbers on one line retain separate regions", () => {
  const first = line("055-0000123", 10);
  const second = line("052-0000123", 140);
  const hits = locateLines([{ ...first, words: first.words.concat(second.words) }], size);
  assert.deepEqual(hits.map(h => h.type), ["phone", "phone"]);
  assert.ok(hits[0].box.x + hits[0].box.width < hits[1].box.x);
  // Together these landlines also happen to pass the card checksum.
  const pair = "02-0000123 03-0000127";
  assert.deepEqual(findSensitiveText(pair).map(h => [h.type, h.index]), [["phone", 0], ["phone", 11]]);
  for (const s of ["Order 055-0000123 052-0000123", "055-0000123 123", "055-OOO0123"]) {
    assert.deepEqual(findSensitiveText(s), []);
  }
});

test("only a physically preceding Order label excludes a reversed number", () => {
  const digits = line("0540000456", 150);
  for (const [x, count] of [[25, 0], [280, 1], [0, 1]]) {
    const label = line("\u200eOrder\u200f", x);
    const hits = locateLines([{ ...digits, words: digits.words.concat(label.words) }], size);
    assert.equal(hits.length, count);
  }
});

test("conflicting valid card readings in exactly the same pixels need one mask", () => {
  const card = "4111 1111 1111 1111";
  const hits = locateLines([line(card, 10), line("4012 8888 8888 1881", 10, 80),
    line(card, 180)], size);
  assert.deepEqual(hits.map(h => h.type), ["credit_card", "credit_card"]);
  assert.equal(hits[0].confidence, 0.9);
});

for (const s of ["12.0550000123%", "123456782%", "0550000123.50 USD", "0550000123 x 1200 px"]) {
  test("numeric context excludes " + s, () => assert.deepEqual(findSensitiveText(s), []));
}
