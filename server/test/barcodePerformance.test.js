import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
import { barcodeAnalyze } from "../src/services/barcodeService.js";

const require = createRequire(import.meta.url);
prepareZXingModule({ overrides: {
  wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")),
}});

async function symbol(format, value, angle, scale) {
  const { image } = await writeBarcode(value, { format, scale });
  return sharp(Buffer.from(await image.arrayBuffer())).rotate(angle, { background: "white" })
    .png().toBuffer();
}

test("small rotated QR and linear code keep both locations across worker input formats", async () => {
  const scene = await sharp({ create: { width: 800, height: 420, channels: 3, background: "white" } })
    .composite([
      { input: await symbol("QRCode", "https://example.org", 15, 2), left: 25, top: 40 },
      { input: await symbol("Code128", "DEMO", -15, 3), left: 250, top: 130 },
    ]).png().toBuffer();
  const opaque = await sharp(scene).removeAlpha().png().toBuffer();
  const alpha = await sharp(scene).ensureAlpha().png().toBuffer();
  for (const image of [opaque, alpha]) {
    const results = await barcodeAnalyze(image);
    assert.equal(results.length, 2);
    for (const [type, x, y] of [["qr_code", 60, 75], ["barcode", 400, 240]]) {
      const { box } = results.find(f => f.type === type);
      assert.ok(box.x <= x/800 && box.x + box.width >= x/800);
      assert.ok(box.y <= y/420 && box.y + box.height >= y/420);
    }
  }
});
