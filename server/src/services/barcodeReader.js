import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { detectorWorker } from "./detectorWorker.js";

// ZXing's WASM search is synchronous CPU work even though its API is async.
// Serialize jobs on one worker so a reply belongs to exactly one scan.
const useReader = detectorWorker(async () => {
  const worker = new Worker(new URL("./barcodeThread.js", import.meta.url), { env: {} });
  // A failed thread can exit between jobs. The pending read also listens for errors.
  worker.on("error", () => {});
  return worker;
});

export function readBarcodes(bytes, options) {
  return useReader(async worker => {
    if (worker.threadId === -1) throw Error("Reader exited");
    const cancel = new AbortController();
    const { signal } = cancel;
    try {
      worker.ref();
      worker.postMessage({ bytes, options }, [(bytes.data ?? bytes).buffer]);
      const [result] = await Promise.race([
        once(worker, "message", { signal }),
        once(worker, "exit", { signal }).then(() => { throw Error("Reader exited"); }),
      ]);
      if (!Array.isArray(result)) throw Error("Barcode scan failed");
      return result;
    } finally {
      cancel.abort();
      // Only an in-flight read should keep a CLI or test process alive.
      worker.unref();
    }
  });
}
