// Reads the text inside a photo (OCR) with Tesseract.js, then runs our text rules on it.
// Everything runs on OUR server: the photo is never sent to another company.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import sharp from "sharp";
import { iou } from "./geometry.js";
import { createWorker, OEM } from "tesseract.js";
import { detectorWorker } from "./detectorWorker.js";
import { findSensitiveText, maskText, normalizeText, unrelatedNumberPrefix } from "./textRules.js";

const require = createRequire(import.meta.url);
const LANGUAGES = ["eng", "heb", "ara"];
const MAX_SIDE = 2000;        // big photos are shrunk first: faster, and just as readable
const MIN_CONFIDENCE = 40;    // ignore lines Tesseract is very unsure about (0-100)

// ---------- 1. Language files ----------
// The language files come from npm (@tesseract.js-data/...), so nothing is downloaded at runtime.
// We copy them into one folder, because Tesseract wants all languages in the same place.
const LANG_DIR = path.resolve(".tesseract-data");

function prepareLanguageFiles() {
  fs.mkdirSync(LANG_DIR, { recursive: true });
  for (const lang of LANGUAGES) {
    const target = path.join(LANG_DIR, `${lang}.traineddata.gz`);
    if (fs.existsSync(target)) continue;
    const pkgDir = path.dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`));
    fs.copyFileSync(path.join(pkgDir, "4.0.0_best_int", `${lang}.traineddata.gz`), target);
  }
}

// ---------- 2. Two readers (workers) for the whole server ----------
// Why two? When Tesseract reads Hebrew + English together, it often ruins lines that are
// ONLY numbers (054-1234567 came out as "1 1"). English alone reads numbers perfectly.
// So we read every photo twice and combine the results:
//   "numbers" pass -> English only: phones, IDs, cards, plates, emails, English text
//   "signs" pass   -> Hebrew + Arabic + English: street signs, school names...
// Starting a worker is slow, so each one starts once and is reused for every photo.
const PASSES = {
  numbers: "eng",
  signs: LANGUAGES.join("+"),
};
const readers = Object.entries(PASSES).map(([pass, languages]) => ({
  pass,
  use: detectorWorker(async () => {
    prepareLanguageFiles();
    return createWorker(languages, OEM.LSTM_ONLY, {
      langPath: LANG_DIR, cachePath: LANG_DIR, gzip: true,
      // Job rejections are handled by detectorWorker. Avoid the default uncaught throw.
      errorHandler: () => {},
    });
  }),
}));

// ---------- 3. Read the photo ----------
export async function ocrAnalyze(buffer) {
  // Upscale only small crops. Use actual output dimensions after EXIF rotation.
  const input = sharp(buffer);
  const { width, height } = await input.metadata();
  const side = Math.max(width, height);
  const target = side <= 480 ? side * 2 : MAX_SIDE;
  const { data: image, info } = await input.rotate()
    .resize({ width: target, height: target, fit: "inside", withoutEnlargement: side > 480 })
    .grayscale().png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });

  const findings = [];
  // Scan-scoped evidence only. Never attach recognized strings to API objects.
  const evidence = new WeakMap();
  // Two fixed workers; preserve pass order for evidence, confidence and deduplication.
  const passes = await Promise.allSettled(readers.map(({ use }) =>
    use(worker => worker.recognize(image, {}, { blocks: true }))));
  for (const [i, result] of passes.entries()) {
    if (result.status === "rejected") throw result.reason;
    const { pass, use } = readers[i];
    const { data } = result.value;
    // Mixed-script segmentation can split one Arabic sign into separate rows.
    // Retry only small unmatched Arabic crops, on the same worker and full frame.
    const before = findings.length;
    for (const block of data.blocks || []) {
      for (const paragraph of block.paragraphs || []) {
        findings.push(...locateLines(paragraph.lines || [], info, evidence));
      }
    }
    if (pass === "signs" && side <= 480 && before === findings.length &&
        /\p{Script=Arabic}/u.test(data.text)) {
      const retry = await sharp(buffer).rotate()
        .resize({ width: Math.round(side * 1.5), height: Math.round(side * 1.5), fit: "inside" })
        .grayscale().threshold(225).png().toBuffer({ resolveWithObject: true });
      const second = await use(worker => worker.recognize(retry.data, {}, { blocks: true }));
      for (const block of second.data.blocks || []) {
        for (const paragraph of block.paragraphs || []) {
          findings.push(...locateLines(paragraph.lines || [], retry.info, evidence));
        }
      }
    }
  }
  // Only retry a blank reading on a small, low-contrast image. Skip solid
  // backgrounds and normal photographs with a wide grayscale range.
  if (side <= 1200 && passes.every(p => !p.value.data.text.trim())) {
    const { channels: [gray] } = await sharp(image).stats();
    if (gray.max - gray.min <= 160 && gray.stdev > 2) {
      const retry = await sharp(image).resize(Math.round(info.width * 1.5))
        .normalise().png().toBuffer({ resolveWithObject: true });
      const { data } = await readers[1].use(worker => worker.recognize(retry.data, {}, { blocks: true }));
      findings.push(...locateLines(linesOf(data), retry.info, evidence));
    }
  }
  await retryLines(passes, findings, image, info, evidence);
  const excluded = excludedNumbers(passes[1].value.data, info);
  const kept = findings.filter(f => !excluded.some(e => e.confidence > f.confidence &&
    e.digits === evidence.get(f) && iou(e.box, f.box) >= 0.8));
  return removeDuplicates(kept, evidence);
}

function linesOf(data) {
  return (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines));
}

// The English pass can see a valid number but misread its RTL order/product
// label. Require the same digits at the same location in a stronger reading.
function excludedNumbers(data, size) {
  const excluded = [];
  for (const raw of linesOf(data)) {
    const line = indexLine(raw);
    if (!line) continue;
    for (const word of line.words) {
      const digits = normalizeText(line.text.slice(word.start, word.end));
      if (!/^\d{9,10}$/.test(digits) || !unrelatedNumberPrefix(line.text.slice(0, word.start))) continue;
      const box = normalizedBox([word], size);
      if (box) excluded.push({ digits, box, confidence: line.confidence / 100 });
    }
  }
  return excluded;
}

// Never guess a missing character. Re-read a small region and require a
// complete match at the normal confidence on the second reading.
async function retryLines(passes, findings, image, size, evidence) {
  let budget = 3;
  for (const [i, { use, pass }] of readers.entries()) {
    for (const line of linesOf(passes[i].value.data)) {
      const type = pass === "numbers" && /[\w.+-]\s*@\s*[a-z0-9]/i.test(line.text) ? "email"
        : pass === "signs" && /\p{Script=Hebrew}+\s+\d+\s+\p{Script=Hebrew}+/u.test(line.text) ? "school"
        : null;
      if (!type) continue;
      const region = normalizedBox(line.words || [], size);
      if (!region || findings.some(f => f.type === type && iou(f.box, region) > 0.1)) continue;
      const { x0, y0, x1, y1 } = bounds(line.words);
      const left = Math.max(0, x0 - 12), top = Math.max(0, y0 - 12);
      const width = Math.min(size.width, x1 + 12) - left;
      const height = Math.min(size.height, y1 + 12) - top;
      if (width > 1200 || height > 180) continue;
      const crop = await sharp(image).extract({ left, top, width, height })
        .resize(width * 2).png().toBuffer();
      const { data } = await use(worker => worker.recognize(crop,
        { tessedit_pageseg_mode: "7" }, { blocks: true }));
      const matches = locateLines(linesOf(data), { width: width * 2, height: height * 2 }, evidence);
      for (const match of matches) {
        if (match.type !== type) continue;
        const b = match.box;
        // The doubled crop already includes two source pixels of padding.
        // Restore the normal four-pixel margin in full-frame coordinates.
        const x = Math.max(0, left + b.x * width - 2);
        const y = Math.max(0, top + b.y * height - 2);
        match.box = {
          x: x / size.width, y: y / size.height,
          width: (Math.min(size.width, left + (b.x + b.width) * width + 2) - x) / size.width,
          height: (Math.min(size.height, top + (b.y + b.height) * height + 2) - y) / size.height,
        };
        findings.push(match);
      }
      if (--budget === 0) return;
    }
  }
}

// Index the actual tokens in reading order. Coordinates can decrease in RTL.
function indexLine(line) {
  if (!Number.isFinite(line.confidence) || line.confidence < MIN_CONFIDENCE || line.confidence > 100) return null;
  let text = "";
  const words = [];
  for (const word of line.words || []) {
    const token = word.text?.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
    if (!token) continue;
    if (text) text += " ";
    const start = text.length;
    text += token;
    words.push({ start, end: text.length, bbox: word.bbox });
  }
  return words.length ? { text, words, confidence: line.confidence } : null;
}

function bounds(words) {
  if (!words.length || words.some(({ bbox: b }) => !b ||
    ![b.x0,b.x1,b.y0,b.y1].every(Number.isFinite) || b.x1 <= b.x0 || b.y1 <= b.y0)) return null;
  const boxes = words.map(w => w.bbox);
  return {
    x0: Math.min(...boxes.map(b => b.x0)), x1: Math.max(...boxes.map(b => b.x1)),
    y0: Math.min(...boxes.map(b => b.y0)), y1: Math.max(...boxes.map(b => b.y1)),
  };
}

function normalizedBox(words, { width, height }) {
  const b = bounds(words);
  if (!b || !(width > 0 && height > 0) || b.x1 <= 0 || b.y1 <= 0 || b.x0 >= width || b.y0 >= height) return null;
  const x = Math.max(0, b.x0 - 4) / width;
  const y = Math.max(0, b.y0 - 4) / height;
  return { x, y, width: Math.min(1, (b.x1 + 4) / width) - x,
    height: Math.min(1, (b.y1 + 4) / height) - y };
}

function adjacent(first, second) {
  const a = bounds(first.words), b = bounds(second.words);
  if (!a || !b) return false;
  const h = Math.min(a.y1 - a.y0, b.y1 - b.y0);
  const rtl = /[\u0590-\u06ff]/.test(first.text);
  const delta = rtl ? a.x1 - b.x1 : a.x0 - b.x0;
  return b.y0 >= a.y1 - h * 0.2 && b.y0 - a.y1 <= h && Math.abs(delta) <= h * 1.5;
}

export function locateLines(lines, size, evidence = new WeakMap()) {
  const indexed = lines.map(indexLine);
  const found = [];
  function add(line, type, start, end) {
    const words = line.words.filter(w => w.start < end && w.end > start);
    const box = normalizedBox(words, size);
    if (!box) return;
    const finding = { type, text: maskText(type), box, confidence: line.confidence / 100 };
    const value = normalizeText(line.text.slice(start,end)).toLowerCase();
    evidence.set(finding, NUMERIC_TYPES.has(type) ? value.replace(/\D/g,"") : value.replace(/\s+/g," "));
    found.push(finding);
  }
  indexed.forEach((line, i) => {
    if (!line) return;
    const next = indexed[i + 1];
    for (const m of findSensitiveText(line.text)) {
      // A following number may be part of an address. Require alignment below.
      if (m.type === "street_sign" && next && /^\p{Nd}/u.test(next.text)) continue;
      add(line, m.type, m.index, m.index + m.text.length);
    }
    if (!next || !adjacent(line, next) || !/(?:רחוב|רח['׳]|דרך|שדרות|شارع|طريق|جادة|\d{1,4}|[٠-٩۰-۹])/u.test(line.text)) return;
    // Require a street marker and a number across the break. Localize each
    // fragment separately to avoid covering the whitespace between lines.
    const split = line.text.length;
    const joined = line.text + " " + next.text;
    for (const m of findSensitiveText(joined)) {
      const end = m.index + m.text.length;
      if (m.type !== "address" || m.index >= split || end <= split + 1 ||
          !/\p{Nd}/u.test(m.text) || !/(?:רחוב|רח['׳]|דרך|שדרות|شارع|طريق|جادة|\b(?:Street|St|Road|Rd|Avenue|Ave)\b)/iu.test(m.text)) continue;
      add(line, "address", m.index, split);
      add(next, "address", 0, end - split - 1);
    }
  });
  return removeDuplicates(found, evidence);
}

// Mutual overlap avoids dropping a larger region containing a smaller match.
const NUMERIC_TYPES = new Set(["id_number", "license_plate", "phone", "credit_card"]);
function removeDuplicates(findings, evidence) {
  const sorted = [...findings].sort((a, b) => b.confidence - a.confidence);
  const kept = [];
  for (const f of sorted) {
    const duplicate = kept.some((k) => {
      if (evidence.get(k) !== evidence.get(f)) return false;
      if (k.type === f.type) return iou(k.box, f.box) >= 0.65;
      return NUMERIC_TYPES.has(k.type) && NUMERIC_TYPES.has(f.type) && iou(k.box, f.box) > 0.85;
    });
    if (!duplicate) kept.push(f);
  }
  return kept.sort((a, b) => a.box.y - b.box.y); // top of the photo first
}
