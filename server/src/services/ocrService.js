import { textBands } from "./textBands.js";
import { readDigitGroups } from "./digitShapes.js";
import { phoneBands, trimPhonePadding } from "./phoneBands.js";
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

// screenService.js reads small screen crops with the same English reader and the same queue.
export const readNumbers = readers[0].use;

// ---------- 3. Read the photo ----------
export async function ocrAnalyze(buffer) {
  // Upscale only small crops. Use actual output dimensions after EXIF rotation.
  const input = sharp(buffer);
  const { width, height, hasAlpha } = await input.metadata();
  const side = Math.max(width, height);
  const target = side <= 480 ? side * 2 : MAX_SIDE;
  const prepared = input.rotate()
    .resize({ width: target, height: target, fit: "inside", withoutEnlargement: side > 480 })
    .grayscale();
  if (!hasAlpha) prepared.toColourspace("b-w");
  const { data: image, info } = await prepared.png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });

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
    if (pass === "signs" && side <= 480 && before === findings.length) {
      const lines = linesOf(data);
      // A fallback font can make the entire Arabic caption read as short
      // Latin fragments. Only reconsider an isolated, rejected line.
      const fragmented = !findings.length && lines.length === 1 &&
        lines[0].confidence < MIN_CONFIDENCE && /^(?:\p{L}{1,3}\s+){1,5}\p{L}{1,3}$/u.test(data.text.trim());
      if (!fragmented && !/\p{Script=Arabic}/u.test(data.text)) continue;
      const retry = await sharp(buffer).rotate()
        .resize({ width: Math.round(side * 1.5), height: Math.round(side * 1.5), fit: "inside" })
        .grayscale().threshold(225).png().toBuffer({ resolveWithObject: true });
      // Segmentation may split one physical row into overlapping lines.
      const rows = lines.map(line => bounds(line.words || []));
      const singleRow = rows.length && rows.every(Boolean) &&
        Math.max(...rows.map(b => b.y0)) < Math.min(...rows.map(b => b.y1));
      // Raw-line mode avoids splitting connected RTL text a second time.
      const mode = lines.length > 1 ? "13" : "7";
      const options = singleRow ? { tessedit_pageseg_mode: mode } : {};
      const second = await use(worker => worker.recognize(retry.data, options, { blocks: true }));
      for (const block of second.data.blocks || []) {
        for (const paragraph of block.paragraphs || []) {
          findings.push(...locateLines(paragraph.lines || [], retry.info, evidence));
        }
      }
      // Some fonts lose the school marker in raw-line mode. Reuse the
      // prepared crop only when that mode found nothing on an Arabic row.
      if (options.tessedit_pageseg_mode === "13" && findings.length === before &&
          /\p{Script=Arabic}/u.test(data.text)) {
        const fallback = await use(worker => worker.recognize(retry.data,
          { tessedit_pageseg_mode: "7" }, { blocks: true }));
        const matches = locateLines(linesOf(fallback.data), retry.info, evidence);
        findings.push(...matches.filter(match => match.type === "school"));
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
  const empty = !findings.length && passes.every(p => /^(?:\d{1,2}:\d{2})?$/.test(p.value.data.text.trim()));
  if (empty) await retryBands(image, info, findings, evidence);
  await retryLines(passes, findings, image, info, evidence);
  // Both readers can omit a whole row between recognized RTL document lines.
  const signs = linesOf(passes[1].value.data);
  if (!empty && findings.length >= 2 && signs.length >= 2 &&
      /[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(passes[1].value.data.text)) {
    await retryBands(image, info, findings, evidence, signs);
  } else if (!empty && findings.length === 1 && findings[0].type === "address" &&
      /^حي\s/u.test(evidence.get(findings[0]) || "")) {
    // A short building line can disappear below a recognized district.
    await retryBands(image, info, findings, evidence, signs, findings[0].box);
  }
  await recoverDigits(passes[1].value.data, image, info, findings, evidence);
  // A blank frame already spent its two band retries above.
  const checkPhones = !empty && info.width * info.height <= 1500000;
  // Never verify a trim on downsampled color alone: a small mark can vanish.
  const checkLocations = width * height <= MAX_SIDE ** 2 && findings.some(isStreetLocation);
  const pixels = checkPhones || checkLocations
    ? await sharp(image).removeAlpha().grayscale().raw().toBuffer() : null;
  if (checkPhones) await retryPhones(image, info, findings, evidence, passes, pixels);
  const excluded = excludedNumbers(passes[1].value.data, info);
  const kept = findings.filter(f => !excluded.some(e => e.confidence > f.confidence &&
    e.digits === evidence.get(f) && iou(e.box, f.box) >= 0.8));
  const results = removeDuplicates(kept, evidence);
  if (!checkLocations) return results;
  // Decode the original, oriented colors at most once, only for a proposed
  // trim. Keep this scan-local buffer separate from the grayscale OCR input.
  let colors;
  for (const finding of results) {
    if (!isStreetLocation(finding)) continue;
    const pad = textPadding(finding.type);
    const ink = refineVerticalBounds(finding.box, pixels, info, pad);
    if (!ink) continue;
    colors ??= await originalColors(buffer);
    if (!colors) break;
    if (uniformColorMargins(finding.box, ink, colors, info.height)) {
      finding.box.y = (ink.first - pad) / info.height;
      finding.box.height = (ink.last - ink.first + 2 * pad) / info.height;
    }
  }
  return results;
}

function isStreetLocation({ type }) {
  return type === "street_sign" || type === "address" || type === "house_number";
}

async function originalColors(buffer) {
  try {
    const frame = await sharp(buffer).rotate().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
    const { data, info: { channels } } = frame;
    if (channels !== 3 && channels !== 4) return null;
    if (channels === 4) {
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return null;
    }
    return frame;
  } catch {
    // Optional validation must never remove an existing privacy finding.
    return null;
  }
}

function uniformColorMargins(box, ink, { data, info: { width, height, channels } }, preparedHeight) {
  // Round outwards on the original pixel grid, including the safety gutter.
  const left = Math.max(0, Math.floor(box.x * width));
  const right = Math.min(width, Math.ceil((box.x + box.width) * width));
  const top = Math.max(0, Math.floor(box.y * height));
  const bottom = Math.min(height, Math.ceil((box.y + box.height) * height));
  const first = Math.ceil(ink.first * height / preparedHeight);
  const last = Math.floor(ink.last * height / preparedHeight);
  const bg = (top * width + left) * channels;
  for (let y = top; y < bottom; y++) {
    if (y >= first && y < last) continue;
    for (let x = left, i = (y * width + left) * channels; x < right; x++, i += channels) {
      if (data[i] !== data[bg] || data[i + 1] !== data[bg + 1] || data[i + 2] !== data[bg + 2]) return false;
    }
  }
  return true;
}

function refineVerticalBounds(box, pixels, { width, height }, pad) {
  const left = Math.max(0, Math.round(box.x * width));
  const right = Math.min(width, Math.round((box.x + box.width) * width));
  const top = Math.max(0, Math.round(box.y * height));
  const bottom = Math.min(height, Math.round((box.y + box.height) * height));
  const background = pixels[top * width + left];
  let first = bottom, last = top, strokeRows = 0;
  for (let y = top; y < bottom; y++) {
    let runs = 0, inStroke = false;
    for (let x = left; x < right; x++) {
      const contrast = Math.abs(pixels[y * width + x] - background);
      if (contrast) {
        // Only discard perfectly flat rows. Even a faint detached dot counts.
        if (y < top + pad || y >= bottom - pad) return;
        first = Math.min(first, y);
        last = y + 1;
      }
      const strong = contrast >= 48;
      if (strong && !inStroke) runs++;
      inStroke = strong;
    }
    if (runs >= 3) strokeRows++;
  }
  // Require repeated strokes and substantial excess beyond the usual gutter.
  // Preserve the full vertical envelope, including gaps between lines.
  if (strokeRows < 3 || last - first + 2 * pad > .75 * (bottom - top)) return;
  return { first, last };
}

async function retryPhones(image, size, findings, evidence, passes, pixels) {
  const {width,height}=size;
  const lines = passes.flatMap(p=>linesOf(p.value.data));
  const prose=lines.filter(l=>l.confidence>=MIN_CONFIDENCE &&
    ((/\p{L}{3}/u.test(l.text)&&!/\p{Nd}/u.test(l.text)) ||
    /^\s*\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\s*$/.test(l.text))).map(l=>normalizedBox(l.words||[],size));
  // A tight crop must not remove an order/product label that disqualifies a number.
  const excluded = lines.filter(l=>unrelatedNumberPrefix(normalizeText(l.text).split(/\d/)[0]) ||
      reversedOrderNumber(l.words))
    .map(l=>normalizedBox(l.words||[],size));
  for(const f of findings)if(f.type==="phone")trimPhonePadding(f.box,pixels,size);
  let budget=2;
  for(const rect of phoneBands(pixels,width,height)){
    const {left,top,width:w,height:h}=rect;
    const box={x:left/width,y:top/height,width:w/width,height:h/height};
    if(findings.some(f=>iou(f.box,box)>.15)||excluded.some(b=>iou(b,box)>.1))continue;
    if(prose.some(b=>iou(b,box)>.2))continue;
    if(!budget--)break;
    const region = {x0:left,y0:top,x1:left+w,y1:top+h};
    let glyphs=await readDigitGroups(image,size,region,{arabicPhone:true,pixels});
    // An English reader can preserve the mobile format and Western digits
    // but mistake Arabic glyphs for letters or symbols. Require agreement
    // with every Western digit and a clear Arabic shape at each other slot.
    if (!glyphs) {
      for (const line of lines) {
        const token = line.text.trim();
        if (!(line.confidence >= MIN_CONFIDENCE) ||
            !/^05[\d\p{L}\p{Sc}]-[\d\p{L}\p{Sc}]{7}$/u.test(token) ||
            ![1,2].includes(token.replace(/[\d-]/g,"").length) ||
            iou(normalizedBox(line.words || [],size),box) <= .65) continue;
        glyphs = await readDigitGroups(image,size,region,{pixels,mixedToken:token.replace("-","")});
        break;
      }
    }
    if(glyphs && findSensitiveText(glyphs.digits).some(m=>m.type==="phone"&&m.text===glyphs.digits)){
      const phone={type:"phone",text:maskText("phone"),box:normalizedBox([{bbox:glyphs.bbox}],size),
        confidence:glyphs.similarity};
      evidence.set(phone,glyphs.digits);
      findings.push(phone);
      continue;
    }
    const scale=Math.min(4,Math.max(2,Math.round(52/h)));
    const crop=await sharp(pixels,{raw:{width,height,channels:1}}).extract(rect)
      .resize(w*scale).normalise().png({compressionLevel:1}).toBuffer();
    const {data}=await readers[0].use(worker=>worker.recognize(crop,
      {tessedit_pageseg_mode:"7"},{blocks:true}));
    for(const match of locateLines(linesOf(data),{width:w*scale,height:h*scale},evidence)){
      if(match.type==="phone"&&projectCrop(match,rect,size,scale))findings.push(match);
    }
  }
}

export function linesOf(data) {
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

// Return crop coordinates to the normalized, EXIF-oriented full frame.
export function projectCrop(match, rect, size, scale, angle = 0, output = rect) {
  const { width, height, left, top } = rect;
  const b = match.box;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const dx = (b.x - .5 + b.width/2) * output.width;
  const dy = (b.y - .5 + b.height/2) * output.height;
  const cx = left + width/2 + dx*cos - dy*sin;
  const cy = top + height/2 + dx*sin + dy*cos;
  // Restore only the padding lost when scaling the crop back down.
  const pad = textPadding(match.type);
  const margin = scale > 2 ? 1 : pad - pad/scale;
  const hw = (b.width*output.width*Math.abs(cos) + b.height*output.height*Math.abs(sin))/2 + margin;
  const hh = (b.height*output.height*Math.abs(cos) + b.width*output.width*Math.abs(sin))/2 + margin;
  const x = Math.max(0,cx-hw), y = Math.max(0,cy-hh);
  if (x >= size.width || y >= size.height || cx+hw <= 0 || cy+hh <= 0) return false;
  match.box = {
    x:x/size.width, y:y/size.height,
    width:(Math.min(size.width,cx+hw)-x)/size.width,
    height:(Math.min(size.height,cy+hh)-y)/size.height,
  };
  return true;
}

async function retryBands(image, size, findings, evidence, signs = null, district = null) {
  // textBands caps work at two crops of <=440k output pixels each. Queue
  // delay must not silently suppress the second band.
  const frame = await sharp(image).raw().toBuffer({ resolveWithObject: true });
  const rows = signs?.map(l => bounds(l.words || [])).filter(Boolean);
  const bands = [];
  for (const {scale,...rect} of textBands(frame)) {
    if (rows) {
      const bottom = rect.top + rect.height;
      if (rows.some(r => r.y1 > rect.top && r.y0 < bottom)) continue;
      if (district) {
        const gap = rect.top - (district.y + district.height) * size.height;
        if (gap < 0 || gap > district.height * size.height ||
            Math.abs(rect.left - district.x * size.width) > rect.height) continue;
      } else if (!rows.some(r => r.y1 <= rect.top) || !rows.some(r => r.y0 >= bottom)) continue;
    }
    // A short label opposite a lower chat bubble can disappear in single-line mode.
    // Keep the same two reads and project boxes using the actual resize factor.
    const lowerBand = bands[0]?.rect;
    const chatLabel = lowerBand && rect.top + rect.height <= lowerBand.top &&
      lowerBand.top - rect.top - rect.height <= 3 * lowerBand.height &&
      (rect.left + rect.width <= lowerBand.left || lowerBand.left + lowerBand.width <= rect.left);
    const factor = chatLabel ? 2 : scale;
    const crop = await sharp(frame.data, { raw: frame.info }).extract(rect)
      .resize(rect.width*factor).png({ compressionLevel: 1 }).toBuffer();
    const {data} = await readers[1].use(w => w.recognize(crop,
      {tessedit_pageseg_mode:chatLabel ? "13" : "7"}, {blocks:true}));
    const lines = linesOf(data);
    if (!signs) bands.push({ rect, lines });
    const matches = locateLines(lines, {width:rect.width*factor,height:rect.height*factor}, evidence);
    for (const match of matches) {
      if (district) {
        if (match.type !== "address" || !/^(?:بناية|شقة)\s+\d{1,4}$/u.test(evidence.get(match))) continue;
      } else if (signs && match.type !== "street_sign") continue;
      if (projectCrop(match,rect,size,factor)) findings.push(match);
    }
    if (district) break;
  }
  if (findings.length || bands.length !== 2) return;
  // Chat bubbles may be on opposite sides. Reuse the two existing
  // readings in physical order and require an unambiguous Arabic run.
  const [upper, lower] = bands.sort((a,b) => a.rect.top - b.rect.top);
  const label = upper.lines.length === 1 && indexLine(upper.lines[0]);
  const { left, top, width, height } = lower.rect;
  const gap = top - upper.rect.top - upper.rect.height;
  if (!label || !/^(?:\p{Script=Arabic}+\s+)?(?:رقمي|هاتفي|رقم الهاتف)[:：]?$/u.test(label.text) ||
      unrelatedNumberPrefix(label.text.split(/\s/)[0]) || gap < 0 || gap > 3 * height) return;
  const result = await readDigitGroups(image, size,
    { x0:left, y0:top, x1:left+width, y1:top+height }, { labelType:"phone", arabicLine:true });
  if (!result || !findSensitiveText(result.digits).some(m => m.type === "phone" && m.text === result.digits)) return;
  const finding = { type:"phone", text:maskText("phone"), box:normalizedBox([result],size),
    confidence:Math.min(label.confidence/100, result.similarity) };
  evidence.set(finding,result.digits);
  findings.push(finding);
}

// Never guess a missing character. Re-read a small region and require a
// complete match at the normal confidence on the second reading.
async function retryLines(passes, findings, image, size, evidence) {
  let budget = 3;
  const attempted = new Set();
  const start = performance.now();
  for (const [i, { use, pass }] of readers.entries()) {
    for (const line of linesOf(passes[i].value.data)) {
      // In a mixed document the reader can substitute another script for
      // the RTL street marker. Require a complete sign on the second read.
      const weakCaption = pass === "signs" && findings.length > 0 &&
        line.confidence < 60 && /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line.text) &&
        line.words?.length >= 2 && line.words.length <= 4;
      const type = pass === "numbers" && /[\w.+-]\s*@\s*[a-z0-9]/i.test(line.text) ? "email"
        : pass === "signs" && /\p{Script=Hebrew}+\s+\d+\s+\p{Script=Hebrew}+/u.test(line.text) ? "school"
        : weakCaption ? "street_sign"
        : null;
      if (!type) continue;
      const region = normalizedBox(line.words || [], size);
      if (!region || findings.some(f => (type === "street_sign" || f.type === type) && iou(f.box, region) > 0.1)) continue;
      const { x0, y0, x1, y1 } = bounds(line.words);
      const left = Math.max(0, x0 - 12), top = Math.max(0, y0 - 12);
      // A truncated leading RTL word can extend past the reported right edge.
      const rightPad = type === "street_sign" ? Math.max(12, 3 * (y1 - y0)) : 12;
      const width = Math.min(size.width, x1 + rightPad) - left;
      const height = Math.min(size.height, y1 + 12) - top;
      if (width > 1200 || height > 180) continue;
      const key = JSON.stringify([pass,left,top,width,height,line.baseline]);
      if (attempted.has(key)) continue;
      attempted.add(key);
      const crop = await sharp(image).extract({ left, top, width, height })
        .resize(width * 2).png({ compressionLevel: 1 }).toBuffer();
      const { data } = await use(worker => worker.recognize(crop,
        { tessedit_pageseg_mode: "7" }, { blocks: true }));
      const matches = locateLines(linesOf(data), { width: width * 2, height: height * 2 }, evidence);
      for (const match of matches) {
        if (match.type !== type) continue;
        if (projectCrop(match, {left,top,width,height}, size, 2)) findings.push(match);
      }
      if (--budget === 0) return;
      // Deskew only after the ordinary email retry failed and the measured
      // baseline indicates a moderate tilt. Never loop over candidate angles.
      if (performance.now()-start > 800 || type !== "email" || matches.some(m => m.type === type) || !line.baseline) continue;
      const base = line.baseline;
      const angle = Math.atan2(base.y1-base.y0,base.x1-base.x0);
      if (!(Math.abs(angle) >= .045 && Math.abs(angle) <= .21)) continue;
      const rotated = await sharp(crop).rotate(-angle*180/Math.PI,{background:"white"})
        .png().toBuffer({resolveWithObject:true});
      const retry = await use(w => w.recognize(rotated.data, {tessedit_pageseg_mode:"7"}, {blocks:true}));
      for (const match of locateLines(linesOf(retry.data), rotated.info, evidence)) {
        if (match.type !== type) continue;
        if (projectCrop(match, {left,top,width,height}, size, 2, angle,
          {width:rotated.info.width/2,height:rotated.info.height/2})) findings.push(match);
      }
      if (--budget === 0) return;
    }
  }
}

// A validated label and an adjacent short line are required before looking at
// individual glyphs. Do not replace arbitrary OCR letters with similar digits.
async function recoverDigits(data, image, size, findings, evidence) {
  const lines = linesOf(data);
  let budget = 3;
  for (const [i, source] of lines.entries()) {
    let raw = source;
    // Mixed-direction OCR can put the leftmost house number before the Arabic street.
    // Only reorder a compact token beside a labelled street, then verify its pixels.
    const first = source.words?.[0];
    if (i && /^[a-z]{1,4}$/i.test(first?.text) &&
        /^عنوان (?:المنزل|البيت)$/.test(indexLine(lines[i-1])?.text ?? "")) {
      const rest = source.words.slice(1);
      const streetBox = bounds(rest);
      const header = bounds(lines[i-1].words);
      const b = bounds([first]);
      if (header && b && streetBox && b.y0 >= header.y1 &&
          b.y0 - header.y1 <= 2 * (header.y1 - header.y0) &&
          header.x0 < streetBox.x1 && header.x1 > b.x0 && b.x1 <= streetBox.x0 && streetBox.x0 - b.x1 <= b.y1 - b.y0 &&
          b.y0 < streetBox.y1 && b.y1 > streetBox.y0 &&
          /^(?:شارع|طريق)\s/.test(indexLine({ ...source, words:rest })?.text ?? "")) {
        raw = { ...source, words:[...rest, first] };
      }
    }
    const line = indexLine(raw);
    if (!line) continue;
    const label = line.text.trim();
    const type = /^(?:رقم\s+)?(?:الهاتف|هاتف|تلفوني|טלפון|מספר טלפון|מספר פלאפון)[:：]?$/.test(label) ? "phone"
      : /^(?:رقم الهوية|תעודת זהות)[:：]?$/.test(label) ? "id_number"
      : /^(?:بطاقة|بطاقة ائتمان)[:：]?$/.test(label) ? "credit_card"
      : /^(?:شارع|طريق|شقة|بناية|رقم البيت|رقم المنزل)\s/.test(label) ? "address" : null;
    if (!type) continue;
    const street = type === "address";
    const words = street ? raw.words : lines[i+1]?.words;
    if (!words?.length) continue;
    const box = normalizedBox(words, size, type);
    if (!box || findings.some(f => iou(f.box, box) > .4)) continue;
    const anchor = bounds(raw.words);
    const b = bounds(street ? [words.at(-1)] : words);
    if (!anchor || !b) continue;
    if (street) {
      if (b.x1 - b.x0 > 3 * (b.y1 - b.y0) || /\p{Nd}/u.test(words.at(-1).text)) continue;
    } else if (b.y0 < anchor.y1 - 4 || b.y0 - anchor.y1 > 80 ||
        b.x0 > anchor.x1 || b.x1 < anchor.x0) continue;
    if (budget-- === 0) break;
    const result = await readDigitGroups(image, size, b, { labelType: type });
    if (!result) continue;
    const { digits, bbox } = result;
    const value = street ? label.slice(0,line.words.at(-1).start) + digits : digits;
    const candidate = street ? value : label + " " + value;
    const match = findSensitiveText(candidate).find(m => m.type === type &&
      m.index + m.text.length === candidate.length && (street || m.text === digits));
    if (!match) continue;
    const finding = {
      type, box: street ? box : normalizedBox([{bbox}],size), text:maskText(type),
      confidence: Math.min(line.confidence / 100, result.similarity),
    };
    evidence.set(finding, normalizeText(match.text).toLowerCase());
    findings.push(finding);
  }
}

// Separate distant columns before classifying tokens. Keep the original
// reading order inside each column, including RTL lines.
function columns(line) {
  const words = line.words || [];
  if (words.length < 2 || !bounds(words)) return [line];
  const sorted = [...words].sort((a,b) => a.bbox.x0 - b.bbox.x0);
  const groups = [];
  let right = -Infinity;
  for (const word of sorted) {
    const b = word.bbox;
    if (b.x0 - right > Math.max(80, 4 * (b.y1 - b.y0))) groups.push(new Set());
    groups.at(-1).add(word);
    right = Math.max(right,b.x1);
  }
  if (groups.length === 1) return [line];
  return groups.map(group => ({...line,words:words.filter(w=>group.has(w))}));
}

// A mixed-script pass may emit the digits before the English label.
// Require the label to sit immediately to their physical left on the same row.
function reversedOrderNumber(words = []) {
  for (let i = 1; i < words.length; i++) {
    if (!/order/i.test(words[i].text) || !/^order$/i.test(normalizeText(words[i].text).trim()) ||
        !/^\d{9,10}$/.test(normalizeText(words[i-1].text || "").trim())) continue;
    const label = words[i].bbox, number = words[i-1].bbox;
    if (label && number && label.x1 <= number.x0 && number.x0 - label.x1 <= number.y1 - number.y0 &&
        label.y0 < number.y1 && label.y1 > number.y0) return words[i-1];
  }
}

// Index the actual tokens in reading order. Coordinates can decrease in RTL.
function indexLine(line) {
  if (!Number.isFinite(line.confidence) || line.confidence < MIN_CONFIDENCE || line.confidence > 100) return null;
  let text = "";
  const words = [];
  const orderNumber = reversedOrderNumber(line.words);
  for (const word of line.words || []) {
    const token = word.text?.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
    if (!token) continue;
    if (text) text += " ";
    const start = text.length;
    text += token;
    words.push({ start, end: text.length, bbox: word.bbox, orderNumber: word === orderNumber });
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

const LOCATION_TYPES = new Set(["address", "street_sign", "house_number", "school", "package_label"]);

function textPadding(type) {
  return LOCATION_TYPES.has(type) ? 2 : 4;
}

function normalizedBox(words, { width, height }, type) {
  const b = bounds(words);
  if (!b || !(width > 0 && height > 0) || b.x1 <= 0 || b.y1 <= 0 || b.x0 >= width || b.y0 >= height) return null;
  // Keep every matched word intact, with a gutter for antialiased edges.
  // Allow for sloped address baselines near the ends of a rotated line.
  const start = words[0]?.bbox, end = words.at(-1)?.bbox;
  const tilted = type === "address" && words.length >= 3 && start && end &&
    Math.abs(start.y0 - end.y0) >= 5 && Math.abs(start.y1 - end.y1) >= 5 &&
    (start.y0 - end.y0) * (start.y1 - end.y1) > 0;
  const pad = textPadding(type) + (tilted ? 2 : 0);
  const x = Math.max(0, b.x0 - pad) / width;
  const y = Math.max(0, b.y0 - pad) / height;
  return { x, y, width: Math.min(1, (b.x1 + pad) / width) - x,
    height: Math.min(1, (b.y1 + pad) / height) - y };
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
  const indexed = lines.flatMap(columns).map(indexLine);
  const found = [];
  function add(line, type, start, end) {
    const words = line.words.filter(w => w.start < end && w.end > start);
    if (words.length === 1 && words[0].orderNumber && NUMERIC_TYPES.has(type)) return;
    const box = normalizedBox(words, size, type);
    if (!box) return;
    const finding = { type, text: maskText(type), box, confidence: line.confidence / 100 };
    const value = normalizeText(line.text.slice(start,end)).toLowerCase();
    // RTL segmentation sometimes moves a leading house number to the end.
    // Canonicalize only a single edge number. The overlap test still applies.
    const key = type === "address" && /^\d{1,4}\s+\D+$/.test(value)
      ? value.replace(/^(\d+)\s+(.+)$/, "$2 $1") : value;
    evidence.set(finding, NUMERIC_TYPES.has(type) ? key.replace(/\D/g,"") : key.replace(/\s+/g," "));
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
      // Two passes may disagree on digits but request the identical card mask.
      if (k.type === "credit_card" && f.type === k.type &&
          k.box.x === f.box.x && k.box.y === f.box.y &&
          k.box.width === f.box.width && k.box.height === f.box.height) return true;
      if (evidence.get(k) !== evidence.get(f)) return false;
      if (k.type === f.type) return iou(k.box, f.box) >= 0.65;
      return NUMERIC_TYPES.has(k.type) && NUMERIC_TYPES.has(f.type) && iou(k.box, f.box) > 0.85;
    });
    if (!duplicate) kept.push(f);
  }
  return kept.sort((a, b) => a.box.y - b.box.y); // top of the photo first
}
