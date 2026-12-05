// Reads the text inside a photo (OCR) with Tesseract.js, then runs our text rules on it.
// Everything runs on OUR server: the photo is never sent to another company.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import sharp from "sharp";
import { createWorker, OEM } from "tesseract.js";
import { findSensitiveText, maskText } from "./textRules.js";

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
const workers = {};

function getWorker(pass) {
  if (!workers[pass]) {
    prepareLanguageFiles();
    console.log(`Starting OCR "${pass}" reader (first time takes a few seconds)...`);
    workers[pass] = createWorker(PASSES[pass], OEM.LSTM_ONLY, {
      langPath: LANG_DIR,
      cachePath: LANG_DIR,
      gzip: true,
    });
  }
  return workers[pass];
}

// ---------- 3. Read the photo ----------
export async function ocrAnalyze(buffer) {
  // Turn the photo the right way (phones save it sideways + a "rotate me" note),
  // shrink it if it is huge, and make it grayscale (easier to read).
  const { data: image, info } = await sharp(buffer)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .grayscale()
    .png()
    .toBuffer({ resolveWithObject: true });

  const findings = [];
  for (const pass of Object.keys(PASSES)) {
    const worker = await getWorker(pass);
    const { data } = await worker.recognize(image, {}, { blocks: true });

    for (const line of getLines(data)) {
      if (line.confidence < MIN_CONFIDENCE) continue;

      const text = cleanText(line.text);
      for (const match of findSensitiveText(text)) {
        findings.push({
          type: match.type,
          text: maskText(match.type, match.text), // never send the full number back
          box: boxForMatch(line, text, match, info),
          confidence: Math.round(line.confidence) / 100,
        });
      }
    }
  }
  return removeDuplicates(findings);
}

// ---------- helpers ----------

// Tesseract returns blocks → paragraphs → lines → words. We only need the lines.
function getLines(data) {
  const lines = [];
  for (const block of data.blocks || []) {
    for (const paragraph of block.paragraphs || []) {
      for (const line of paragraph.lines || []) lines.push(line);
    }
  }
  return lines;
}

// Makes OCR text easier for the rules. Every change keeps the text the SAME LENGTH,
// so the positions of words in the line stay correct.
//  - Arabic-Indic digits (٠١٢...) -> 0 1 2...
//  - invisible right-to-left / left-to-right marks (added around Hebrew/Arabic) -> space
function cleanText(text) {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ");
}

// Both passes often find the same thing. Keep one: same type + boxes overlap.
function removeDuplicates(findings) {
  const sorted = [...findings].sort((a, b) => b.confidence - a.confidence);
  const kept = [];
  for (const f of sorted) {
    const duplicate = kept.some((k) => k.type === f.type && overlap(k.box, f.box) > 0.3);
    if (!duplicate) kept.push(f);
  }
  return kept.sort((a, b) => a.box.y - b.box.y); // top of the photo first
}

// How much two boxes overlap: 0 = not at all, 1 = the same box
function overlap(a, b) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  const shared = w * h;
  return shared / Math.min(a.width * a.height, b.width * b.height);
}

// Finds the words that make up the match, and returns one box around them,
// relative to the photo size (0..1), as the frontend expects (see docs/API.md).
function boxForMatch(line, lineText, match, size) {
  const matchStart = match.index;
  const matchEnd = match.index + match.text.length;

  let cursor = 0;
  const hitWords = [];
  for (const word of line.words || []) {
    const start = lineText.indexOf(word.text, cursor);
    if (start === -1) continue;
    const end = start + word.text.length;
    cursor = end;
    if (start < matchEnd && end > matchStart) hitWords.push(word);
  }

  const boxes = (hitWords.length ? hitWords : [line]).map((w) => w.bbox);
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const y0 = Math.min(...boxes.map((b) => b.y0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const y1 = Math.max(...boxes.map((b) => b.y1));

  // a little padding so the blur fully covers the text
  const pad = 4;
  const round = (n) => Math.round(n * 1000) / 1000;
  return {
    x: round(Math.max(0, x0 - pad) / size.width),
    y: round(Math.max(0, y0 - pad) / size.height),
    width: round(Math.min(size.width, x1 + pad) / size.width - Math.max(0, x0 - pad) / size.width),
    height: round(Math.min(size.height, y1 + pad) / size.height - Math.max(0, y0 - pad) / size.height),
  };
}
