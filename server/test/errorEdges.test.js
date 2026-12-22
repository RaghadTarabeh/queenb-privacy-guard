import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import { crc32, deflateSync } from "node:zlib";
import sharp from "sharp";
import { setup, blank } from "./fixtures/visionHarness.js";
import { post, imageForm } from "./fixtures/scanHttp.js";

// Real multipart handling and Sharp decoding. Recognition is replaced, so these
// tests need no models, network or child workers.
let recognized = 0;
mock.module("tesseract.js", { exports: { OEM: {}, createWorker: async () => ({
  recognize: async () => { recognized++; return { data: { text: "sample", blocks: [] } }; },
}) } });
mock.module("../src/services/barcodeReader.js", { exports: { readBarcodes: async () => [] } });
const { origin, close } = await setup({ realLocal: true });
after(close);
// Load after the mocks: a static import would load the real detectors first.
const { MAX_PIXELS } = await import("../src/controllers/scanController.js");

const decode = "The image could not be decoded.";
const tooLarge = "The image is too large to check.";
const heic = "HEIC photos are not supported.";

// A PNG that claims a size but holds only a few bytes of pixel data.
function pngHeader(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 0, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.alloc(16))), chunk("IEND", Buffer.alloc(0))]);
}

// ISO base media "ftyp" box, as at the start of HEIC and AVIF files.
function ftyp(major, ...compatible) {
  const brands = [major, "\0\0\0\0", ...compatible].join("");
  const box = Buffer.alloc(8 + brands.length + 64);
  box.writeUInt32BE(8 + brands.length, 0);
  box.write("ftyp" + brands, 4, "latin1");
  return box;
}

test("unknown API paths answer with JSON, not an HTML page", async () => {
  for (const [method, path] of [["GET", "/api/nope"], ["GET", "/api/scans/123"], ["DELETE", "/api/scans"]]) {
    const response = await fetch(origin + path, { method });
    assert.equal(response.status, 404);
    assert.match(response.headers.get("content-type"), /^application\/json/);
    assert.deepEqual(await response.json(), { error: "Not found" });
  }
});

test("a tiny PNG with a huge canvas is refused before any detector runs", async () => {
  const bomb = await sharp({ create: { width: 16000, height: 16000, channels: 3, background: "black" },
    limitInputPixels: false }).toColourspace("b-w").png({ compressionLevel: 9 }).toBuffer();
  assert.ok(bomb.length < 1_000_000);
  const before = recognized, started = Date.now();
  await post(origin, imageForm(bomb), 400, tooLarge);
  assert.equal(recognized, before);
  assert.ok(Date.now() - started < 2000);
});

test("the pixel limit is inclusive and checks the header only", async () => {
  // One pixel past the limit is refused as too large, without decoding.
  await post(origin, imageForm(pngHeader(12_000, 10_001)), 400, tooLarge);
  assert.equal(12_000 * 10_000, MAX_PIXELS);
  // At the limit the same empty file reaches the decode check instead.
  await post(origin, imageForm(pngHeader(12_000, 10_000)), 400, decode);
  // Ordinary photos still pass.
  await post(origin, imageForm(await sharp(blank).resize(4000, 3000).png().toBuffer()));
});

test("HEIC files get their own message; other damaged files keep the generic one", async () => {
  await post(origin, imageForm(ftyp("heic", "mif1", "heic"), "image/heic"), 400, heic);
  await post(origin, imageForm(ftyp("mif1", "heix"), "image/heif"), 400, heic);
  await post(origin, imageForm(ftyp("avif", "mif1"), "image/avif"), 400, decode);
  await post(origin, imageForm(Buffer.from("not a picture")), 400, decode);
  // The brand list ends at the box size: a brand after the box is ignored.
  const outside = Buffer.concat([ftyp("mif1"), Buffer.from("heic", "latin1")]);
  await post(origin, imageForm(outside, "image/heif"), 400, decode);
});

test("error bodies hold only the public message", async () => {
  for (const [form, error] of [[imageForm(pngHeader(20_000, 20_000)), tooLarge],
    [imageForm(ftyp("heic"), "image/heic"), heic]]) {
    const response = await fetch(origin + "/api/scans", { method: "POST", body: form });
    const text = await response.text();
    assert.deepEqual(JSON.parse(text), { error });
    assert.doesNotMatch(text, /stack|node_modules|[A-Z]:\\|\/src\/|vips|sharp/i);
  }
});
