import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findSensitiveText } from "../src/services/textRules.js";
import sharp from "sharp";
import { readDigitGroups } from "../src/services/digitShapes.js";
import { normalizeText } from "../src/services/textRules.js";
import { development, independent } from "../scripts/contactFixtures.js";

test("Arabic phone recovery distinguishes a fading border from a lost glyph", async () => {
  // Use the local atlas font, but control the border pixels independently of
  // platform-specific JPEG rounding, hinting and bidi layout.
  const value = independent.find(f => f.id === "hold-4").values[0];
  const [prefix, subscriber] = value.split("-");
  const width = 220, height = 50;
  const pixels = Buffer.alloc(width * height, 255);
  for (const [i, text] of [...(subscriber + "-" + prefix)].entries()) {
    const { data, info } = await sharp({ text: { text, font: "Arial 28", rgba: true } })
      .extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
    const left = 36 + i * 14 - Math.floor(info.width / 2);
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[y * info.width + x] >= 128) pixels[(y + 10) * width + left + x] = 0;
      }
    }
  }
  function read(edge, loseDigit = false) {
    const frame = Buffer.from(pixels);
    for (let y = 0; y < height; y++) {
      frame.set(typeof edge === "function" ? edge(y) : edge, y * width + 1);
      if (loseDigit) frame.fill(255, y * width + 29, y * width + 43);
    }
    return readDigitGroups(null, { width, height }, { x0: 0, x1: width, y0: 0, y1: height },
      { arabicPhone: true, pixels: frame });
  }
  const clean = await read([]);
  assert.equal(clean?.digits, normalizeText(value).replace("-", ""));
  assert.deepEqual(await read([120]), clean);
  assert.deepEqual(await read([...Array(16).fill(0), 120]), clean);
  assert.equal(await read([120, 120]), null);
  assert.equal(await read([120], true), null);

  // The enclosing box of a thin curved outline is too wide for a straight
  // rule. Its tips approach the number only above and below the glyphs.
  const curve = thickness => y => [
    ...Array(Math.round(18 * ((y - 25) / 25) ** 2)).fill(255),
    ...Array(thickness).fill(0),
  ];
  assert.deepEqual(await read(curve(2)), clean);
  assert.equal(await read(curve(6)), null);
  assert.equal(await read(curve(2), true), null);
});

test("contact formats are recognized directly without widening phone validation", () => {
  for(const fixture of development){
    for(const value of fixture.values){
      assert.equal(findSensitiveText(value).some(hit=>hit.type==="phone"),!fixture.negative,fixture.id);
    }
  }
});

test("RTL street marker supports leading house number without accepting bare names", () => {
  for(const text of ["רחוב עננים 17","17 רחוב עננים","● רחוב עננים 17"]){
    assert.deepEqual(findSensitiveText(text).map(hit=>hit.type),["address"]);
  }
  assert.deepEqual(findSensitiveText("רחוב עננים").map(hit=>hit.type),["street_sign"]);
  for(const text of ["טל דוגמה","טל דוגמה 17","17 טל דוגמה","עיר הדוגמה","חיפה"]){
    assert.deepEqual(findSensitiveText(text),[]);
  }
});

test("local OCR locates small contact phones and masks independent repeated regions", () => {
  const child=spawnSync(process.execPath,[fileURLToPath(new URL("./fixtures/contactPhone.js",import.meta.url))],
    {encoding:"utf8",timeout:120000});
  assert.equal(child.status,0,child.stdout || child.error?.message);
});
