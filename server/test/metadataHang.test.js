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

// Extended size (size field 1): the 64-bit size follows the kind, so the
// header is 16 bytes and no extended box can be smaller than that.
const largeBox = (size, kind, length = 16) => {
  const out = Buffer.alloc(length);
  out.writeUInt32BE(1, 0);
  out.write(kind, 4, "latin1");
  out.writeBigUInt64BE(BigInt(size), 8);
  return out;
};

test("valid extended-size boxes are followed to meta", () => {
  for (const size of [16, 24, 40]) {
    assert.equal(readableIsoBoxes(heif(Buffer.concat([largeBox(size, "free", size), box(8, "meta")]))), true, `size ${size}`);
  }
  assert.equal(readableIsoBoxes(heif(largeBox(16, "meta"))), true);
});

test("extended-size boxes smaller than their 16-byte header are rejected", async () => {
  for (let size = 8; size <= 15; size++) {
    // A declared size of 12 would land inside this box's own 64-bit size field,
    // which reads as a 12-byte box. Put "meta" right after so the bad step
    // would otherwise be accepted.
    const bytes = heif(Buffer.concat([largeBox(size, "free"), Buffer.from("meta", "latin1"), Buffer.alloc(28)]));
    assert.equal(readableIsoBoxes(bytes), false, `extended size ${size}`);
    assert.deepEqual(await readInWorker(bytes), { hasMetadata: false, gps: null, device: null, takenAt: null });
  }
  for (const size of [0, 1, 7]) {
    assert.equal(readableIsoBoxes(heif(Buffer.concat([largeBox(size, "free"), box(8, "meta")]))), false, `extended size ${size}`);
  }
});

test("truncated and oversized extended headers are rejected", () => {
  assert.equal(readableIsoBoxes(heif(largeBox(16, "free").subarray(0, 15))), false);
  assert.equal(readableIsoBoxes(heif(largeBox(16, "meta").subarray(0, 15))), false);
  for (const size of [17n, 2n ** 32n, 2n ** 53n + 1n, 2n ** 64n - 1n]) {
    const head = largeBox(16, "free");
    head.writeBigUInt64BE(size, 8);
    assert.equal(readableIsoBoxes(heif(Buffer.concat([head, box(8, "meta")]))), false, `size ${size}`);
  }
});

test("random box chains always finish and only accept steps inside the file", () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const kinds = ["free", "meta", "mdat", "skip"];
  for (let i = 0; i < 3000; i++) {
    const parts = [];
    for (let n = 1 + Math.floor(random() * 4); n > 0; n--) {
      const kind = kinds[Math.floor(random() * kinds.length)];
      const pick = random();
      if (pick < 0.3) parts.push(largeBox(Math.floor(random() * 48), kind, 16 + Math.floor(random() * 16)));
      else if (pick < 0.4) parts.push(largeBox(16, kind).subarray(0, 8 + Math.floor(random() * 8)));
      else parts.push(box(Math.floor(random() * 48), kind, 8 + Math.floor(random() * 24)));
    }
    const bytes = heif(Buffer.concat(parts));
    const accepted = readableIsoBoxes(bytes);
    assert.equal(typeof accepted, "boolean");
    if (!accepted) continue;
    // Walk the same chain independently: every header must fit its box.
    let offset = 0;
    for (;;) {
      let size = bytes.readUInt32BE(offset), header = 8;
      if (size === 1) { size = Number(bytes.readBigUInt64BE(offset + 8)); header = 16; }
      assert.ok(size >= header && offset + size <= bytes.length, `case ${i}`);
      if (bytes.toString("latin1", offset + 4, offset + 8) === "meta") break;
      offset += size;
    }
  }
});
