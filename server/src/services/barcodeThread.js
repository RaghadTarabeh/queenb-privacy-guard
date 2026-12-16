import { parentPort } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";

const require = createRequire(import.meta.url);
prepareZXingModule({ overrides: {
  wasmBinary: readFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm")),
}});

parentPort.on("message", async ({ bytes, options }) => {
  try {
    const matches = await readBarcodes(bytes, options);
    parentPort.postMessage(matches.filter(r => r.isValid).map(({ text, format, position }) =>
      ({ text, format, position, isValid: true })));
  } catch {
    parentPort.postMessage(null);
  }
});
