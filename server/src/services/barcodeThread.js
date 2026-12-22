import { parentPort } from "node:worker_threads";
import { createHash } from "node:crypto";
import { findSensitiveText } from "./textRules.js";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";

const require = createRequire(import.meta.url);
prepareZXingModule({ overrides: {
  wasmBinary: readFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm")),
}});

// Test the BCBP structure without extracting passenger or itinerary fields.
const boardingPass = /^M[1-4][A-Z][A-Z\/ .'-]{1,19}?\s*E?\s*[A-Z0-9]{5,7}\s+[A-Z]{3}[A-Z]{3}[A-Z0-9]{2,3}\s*0*\d{1,4}/;

function classify(content) {
  if (boardingPass.test(content)) return ["boarding_pass"];
  const types = findSensitiveText(content).map(match => match.type);
  if (types.length) return types;
  return [/^https?:\/\//i.test(content) ? "qr_code" : "barcode"];
}

parentPort.on("message", async ({ bytes, options }) => {
  try {
    const matches = await readBarcodes(bytes, options);
    parentPort.postMessage(matches.filter(r => r.isValid).map(({ text = "", format, position }) => ({
      // Internal only. The scan drops this comparison key after deduplication.
      key: createHash("sha256").update(format).update("\0").update(text).digest("hex"),
      types: classify(text),
      position,
    })));
  } catch {
    parentPort.postMessage(null);
  }
});
