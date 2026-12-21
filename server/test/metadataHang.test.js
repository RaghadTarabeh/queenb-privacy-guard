import { test } from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import sharp from "sharp";
import { readableIsoBoxes } from "../src/services/metadataService.js";

// exifr 7.1.3 loops forever on some broken HEIC/AVIF box chains. A loop in the
// main thread would also freeze this test, so read each file in a worker that
// can be stopped. A regression then fails instead of hanging the whole suite.
const service = new URL("../src/services/metadataService.js", import.meta.url).href;
function readInWorker(bytes, ms = 3000) {
  const worker = new Worker(`
    import { parentPort, workerData } from "node:worker_threads";
    const { readMetadata } = await import(workerData.service);
    parentPort.postMessage(await readMetadata(Buffer.from(workerData.bytes)));
  `, { eval: true, workerData: { service, bytes } });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { worker.terminate(); reject(Error("metadata read did not finish")); }, ms);
    worker.once("message", result => { clearTimeout(timer); worker.terminate(); resolve(result); });
    worker.once("error", error => { clearTimeout(timer); reject(error); });
  });
}

// "ftyp" box followed by bytes that the box chain points into.
function heif(tail) {
  const ftyp = Buffer.alloc(24);
  ftyp.writeUInt32BE(24, 0);
  ftyp.write("ftypheic\0\0\0\0mif1heic", 4, "latin1");
  return Buffer.concat([ftyp, tail]);
}
const box = (size, kind, length = Math.max(size, 8)) => {
  const out = Buffer.alloc(length);
  out.writeUInt32BE(size, 0);
  out.write(kind, 4, "latin1");
  return out;
};

test("broken HEIC box chains finish quickly with no metadata", async () => {
  for (const bytes of [
    heif(Buffer.alloc(64)),                       // zero-size box after ftyp (88 bytes in all)
    heif(Buffer.concat([box(16, "free"), box(0, "free", 32)])),
    heif(box(4, "free", 32)),                     // size smaller than its own header
    heif(box(4096, "mdat", 32)),                  // box runs past the end of the file
    heif(Buffer.concat([box(1, "free", 12), Buffer.alloc(4)])), // cut 64-bit size
  ]) {
    assert.equal(readableIsoBoxes(bytes), false);
    assert.deepEqual(await readInWorker(bytes), { hasMetadata: false, gps: null, device: null, takenAt: null });
  }
});

test("well-formed box chains and other formats still reach exifr", async () => {
  assert.equal(readableIsoBoxes(heif(Buffer.concat([box(16, "free"), box(8, "meta")]))), true);
  const base = sharp({ create: { width: 64, height: 48, channels: 3, background: "gray" } })
    .withExif({ IFD0: { Make: "SyntheticCam", Model: "Test" } });
  const avif = await base.clone().avif().toBuffer();
  assert.equal(readableIsoBoxes(avif), true);
  for (const bytes of [avif, await base.clone().jpeg().toBuffer(), await base.clone().png().toBuffer()]) {
    assert.equal((await readInWorker(bytes)).hasMetadata, true);
  }
  assert.equal((await readInWorker(await base.clone().jpeg().toBuffer())).device, "SyntheticCam Test");
});
