import { test, after } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { setup, blank } from "./fixtures/visionHarness.js";
import { post, imageForm } from "./fixtures/scanHttp.js";

// libvips reports the same broken file with different messages, depending on
// which detector reaches the damaged bytes first. Simulate each message directly,
// so the result does not depend on timing.
let failure;
const { origin, state, close } = await setup({ detectors: {
  ocr: async () => { throw failure; },
} });
after(close);

const tiff = await sharp(blank).tiff().toBuffer();
const truncated = tiff.subarray(0, tiff.length * .65);
const decode = "The image could not be decoded.";
const server = "Something went wrong on the server";
const unrecognized = [
  "tiff2vips: read error",
  "Warning treated as error due to failOn setting",
  "tiff2vips: Quantization table 0x00 was not defined",
  "vips2png: unable to write to target target",
];

for (const message of unrecognized) {
  test(`undecodable upload returns 400 for "${message}"`, async () => {
    failure = new Error(message);
    await post(origin, imageForm(truncated, "image/tiff"), 400, decode);
  });
}

test("a valid image with a detector failure stays a server error", async () => {
  failure = new Error(unrecognized[0]);
  await post(origin, imageForm(blank), 500, server);
});

test("busy and timeout statuses are kept for undecodable uploads", async () => {
  failure = Object.assign(new Error("Scanner busy. Please retry."), { status: 503 });
  await post(origin, imageForm(truncated, "image/tiff"), 503, "Scanner busy. Please retry.");
  failure = Object.assign(new Error("Detector timed out"), { status: 504 });
  await post(origin, imageForm(truncated, "image/tiff"), 504, "Detector timed out");
});

test("a rejected upload is not saved", async () => {
  const writes = state.writes.length;
  failure = new Error(unrecognized[1]);
  await post(origin, imageForm(truncated, "image/tiff"), 400, decode);
  assert.equal(state.writes.length, writes);
});
