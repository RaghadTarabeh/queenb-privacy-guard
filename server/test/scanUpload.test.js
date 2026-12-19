import { after, mock, test } from "node:test";
import sharp from "sharp";
import { setup, blank } from "./fixtures/visionHarness.js";
import { post, imageForm } from "./fixtures/scanHttp.js";

// Keep real multipart handling, Sharp decoding and the detector preparation paths.
// Replace recognition only, so these tests need no models, network or child workers.
mock.module("tesseract.js", { exports: { OEM: {}, createWorker: async () => ({
  recognize: async () => ({ data: { text: "sample", blocks: [] } }),
}) } });
mock.module("../src/services/barcodeReader.js", { exports: { readBarcodes: async () => [] } });
const { origin, close } = await setup({ realLocal: true });
after(close);
const jpeg = await sharp(blank).jpeg().toBuffer();
const decode = "The image could not be decoded.";
const invalid = "Invalid request";

test("missing image", () => post(origin, new FormData(), 400, "No image was sent. Use the field name 'image'."));
test("wrong file field", () => post(origin, imageForm(blank, "image/png", "photo"), 400, invalid));
test("duplicate files", () => {
  const form = imageForm(blank);
  form.append("image", form.get("image"));
  return post(origin, form, 400, invalid);
});
test("non-image MIME", () => post(origin, imageForm(blank, "text/plain"), 400, "Only image files are allowed"));
for (const [type, status, message] of [
  ["multipart/form-data", 400, invalid],
  ["multipart/form-data; boundary=unfinished", 400, invalid],
  ["application/json", 400, invalid],
  ["application/json; charset=ascii", 415, "Something went wrong on the server"],
]) test("invalid body: " + type, () => post(origin, "{", status, message, { headers: { "Content-Type": type } }));

for (const [name, bytes] of [
  ["empty", Buffer.alloc(0)], ["invalid content", Buffer.from("not an image")],
  ["corrupt header", blank.subarray(0, 12)], ["truncated PNG", blank.subarray(0, blank.length / 2)],
  ["truncated JPEG", jpeg.subarray(0, jpeg.length * .8)],
]) test(name, () => post(origin, imageForm(bytes, name.includes("JPEG") ? "image/jpeg" : "image/png"), 400, decode));

test("10 MiB is inclusive and an oversized upload does not block retry", async () => {
  const padded = Buffer.alloc(10 * 1024 * 1024 + 1);
  blank.copy(padded);
  await post(origin, imageForm(padded.subarray(0, -1)));
  await post(origin, imageForm(padded), 413, "File too large");
  await post(origin, imageForm(blank));
});

for (const format of ["png", "jpeg", "webp", "gif", "tiff", "avif"]) {
  test("decodable " + format, async () => {
    const bytes = await sharp(blank).toFormat(format).toBuffer();
    await post(origin, imageForm(bytes, "image/" + format));
  });
}
test("transparent, narrow, rotated and EXIF-oriented images", async () => {
  await post(origin, imageForm(await sharp(blank).ensureAlpha(0).png().toBuffer()));
  await post(origin, imageForm(await sharp(blank).resize(12, 720, { fit: "fill" }).png().toBuffer()));
  await post(origin, imageForm(await sharp(blank).rotate(90).png().toBuffer()));
  await post(origin, imageForm(await sharp(blank).withMetadata({ orientation: 6 }).jpeg().toBuffer(), "image/jpeg"));
});

test("truncated TIFF with offsets past the buffer", async () => {
  const bytes = await sharp(blank).tiff().toBuffer();
  await post(origin, imageForm(bytes.subarray(0, bytes.length * .65), "image/tiff"), 400, decode);
});
