import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";

test("a slow first OCR crop preserves the second but never starts a third", async t => {
  let retries = 0;
  t.mock.module("tesseract.js", { exports: {
    OEM: { LSTM_ONLY: 1 },
    createWorker: async () => ({
      async recognize(_, options) {
        if (options.tessedit_pageseg_mode === "7" && ++retries === 1) await wait(700);
        return { data: { text: "", blocks: [] } };
      },
      terminate() {},
    }),
  } });
  const { ocrAnalyze } = await import("../src/services/ocrService.js");
  const raw = { width: 600, height: 200, channels: 1 };
  const pixels = Buffer.alloc(raw.width * raw.height, 255);
  for (const top of [20, 70, 120]) {
    for (let y = top; y < top + 12; y++) {
      for (let x = 20; x < 220; x += 4) pixels[y * raw.width + x] = 0;
    }
  }
  await ocrAnalyze(await sharp(pixels, { raw }).png().toBuffer());
  assert.equal(retries, 2);
});
