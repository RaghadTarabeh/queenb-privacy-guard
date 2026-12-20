import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { canvasBox, match } from "../scripts/coverage.js";
import { render } from "../scripts/ocrFixtures.js";

test("small Arabic captions across fonts with real OCR workers", () => {
  const script = fileURLToPath(new URL("./fixtures/arabicCaptions.js", import.meta.url));
  const child = spawnSync(process.execPath, [script], { encoding: "utf8", timeout: 120000 });
  assert.equal(child.status, 0, child.stderr || child.error?.message);
});

// Reproduce segmentation errors independently of the host's font fallback.
function line(text, confidence, x, y, width, height) {
  const tokens = text.split(" ");
  const step = width / tokens.length;
  return { text, confidence, words: tokens.map((text, i) => ({
    text, bbox: { x0: Math.round(x + i * step), x1: Math.round(x + (i + 1) * step), y0: y, y1: y + height },
  })) };
}

test("isolated and mixed RTL captions recover on reused workers without carrying over findings", async t => {
  let initial, retry, workers = 0, calls = 0;
  t.mock.module("tesseract.js", { exports: {
    OEM: { LSTM_ONLY: 1 },
    createWorker: async languages => {
      workers++;
      return { async recognize(input, options) {
        calls++;
        const lines = languages === "eng" ? [] : options.tessedit_pageseg_mode === "7"
          ? await retry(await sharp(input).metadata()) : initial;
        return { data: { text: lines.map(l => l.text).join("\n"), blocks: [{ paragraphs: [{ lines }] }] } };
      } };
    },
  } });
  const { ocrAnalyze } = await import("../src/services/ocrService.js");
  const caption = "مدرسة النجوم";
  const school = await sharp({ text: { text: caption, font: "Tahoma 18", rgba: true } })
    .flatten({ background: "white" }).extend({ top: 12, bottom: 12, left: 12, right: 12, background: "white" })
    .png().toBuffer();
  const street = "شارع الورود";
  const { image, width, height, truth } = await render({
    width: 720, height: 300, size: 32, plain: true, font: "Segoe UI",
    lines: [["בית ספר כוכבים", "school"], [street, "street_sign"], ["sample@example.org", "email"]],
  });
  const rows = truth.map(({ box }) => [box.x * width, box.y * height, box.width * width, box.height * height].map(Math.round));
  const [x, y, w, h] = rows[1];
  for (let round = 0; round < 2; round++) {
    calls = 0;
    initial = round ? [line("س", 70, 30, 24, 30, 25), line("رق", 70, 64, 30, 45, 22)]
      : [line("lo VI am", 23, 24, 24, 100, 30)];
    retry = ({ width, height }) => [line(caption, 85, 18, 18, width - 36, height - 36)];
    const result = await ocrAnalyze(school);
    assert.deepEqual(result.map(f => f.type), ["school"]);
    assert.ok(!JSON.stringify(result).includes(caption));
    assert.equal(calls, 3);

    calls = 0;
    initial = [line("בית ספר כוכבים", 90, ...rows[0]), line("6 الورود", 45, x, y, w - h, h),
      line("sample@example.org", 90, ...rows[2])];
    retry = crop => crop.width >= 2 * (12 + w) ? [line(street, 90, 24, 24, w * 2, h * 2)] : [];
    const hits = await ocrAnalyze(image);
    const { rows: scores, extra } = match(truth, hits.map(({ type, box }) => ({ type, box: canvasBox(box, width, height) })));
    assert.equal(extra.length, 0);
    assert.ok(scores.every(s => s.coverage >= .98));
    assert.doesNotMatch(JSON.stringify(hits), /@|الورود/);
    assert.equal(calls, 3);

    // Neither ordinary text nor a second low-confidence reading is evidence.
    retry = () => [round ? line(street, 20, 24, 24, w * 2, h * 2) : line("صباح الخير", 92, 24, 24, w * 2, h * 2)];
    assert.deepEqual((await ocrAnalyze(image)).map(f => f.type), ["school", "email"]);
  }
  assert.equal(workers, 2);
});
