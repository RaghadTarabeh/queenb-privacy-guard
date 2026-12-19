import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { writeBarcode, prepareZXingModule } from "zxing-wasm/writer";

const require = createRequire(import.meta.url);
prepareZXingModule({ overrides: {
  wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")),
}});

const privateLink = "https://vault-zeta.invalid/private/QXPTOKEN?auth=OrchidVault";
export const cases = [
  ["qr_code", privateLink, "low"],
  ["boarding_pass", "M1ZEPHYR/VEDA         EQX7W92 ZRHOSLAB 0432", "high"],
  ["email", "violet-sentinel@example.invalid", "medium"],
  ["phone", "054-8765432", "high"],
  ["id_number", "123456782", "high"],
  ["barcode", "ZXVTOKEN", "medium", "Code128"],
  ["barcode", "Bearer XyVaultKiteQpZ", "medium"],
  ["qr_code", privateLink, "low"],
];
const fragments = ["vault-zeta", "/private/", "QXPTOKEN", "auth=", "OrchidVault", "XyVaultKiteQpZ",
  "ZEPHYR", "VEDA", "QX7W92", "QX****", "Z*****/V***",
  "ZRH", "OSL", "AB0432", "AB432", "violet-sentinel", "example.invalid", "8765432", "123456782", "ZXVTOKEN"];
export function safe(value) {
  const json = JSON.stringify(value);
  for (const [, payload] of cases) {
    assert.ok(!json.includes(payload) && !json.includes(Buffer.from(payload).toString("base64")));
  }
  for (const part of fragments) assert.ok(!json.toLowerCase().includes(part.toLowerCase()));
}

export async function barcodeScene() {
  const layers = [];
  for (const [i, [, payload, , format = "QRCode"]] of cases.entries()) {
    const { image } = await writeBarcode(payload, { format, scale: format === "Code128" ? 3 : 4 });
    layers.push({ input: Buffer.from(await image.arrayBuffer()), left: 20 + (i % 2)*480, top: 20 + Math.floor(i/2)*240 });
  }
  return sharp({ create: { width: 960, height: 960, channels: 3, background: "white" } })
    .composite(layers).png().toBuffer();
}
