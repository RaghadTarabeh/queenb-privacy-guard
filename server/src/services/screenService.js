import sharp from "sharp";
import { iou } from "./geometry.js";
import { linesOf, locateLines, projectCrop, readNumbers } from "./ocrService.js";

// A photo of a laptop or phone has small, tilted text that the full-photo OCR pass misses.
// This reads the likely screens again: cropped from the original photo, turned upright and
// enlarged. It runs only when a screen was detected, and never invents a finding: the same
// rules (Luhn, ID checksum, phone format) and the same confidence limit decide.

const MAX_SCREENS = 2;       // the largest ones; the others still get a suggestion
const MAX_READS = 3;         // for the whole photo
const MAX_SIDE = 2000;       // the same limit as the full-photo pass
const MAX_ENLARGE = 3;
const ANGLE_SIDE = 700;
const MIN_STROKES = 400;     // fewer fine edges than this is a blank region
const READABLE_WORDS = 8;    // the wrong way up still gives a few lucky words, upright text gives many
const TYPES = new Set(["credit_card", "phone", "email", "id_number"]);

// How much a row profile alternates. Text rows alternate many times.
function alternation(rows, cap = Infinity) {
  let sum = 0;
  for (let i = 3; i < rows.length; i++) {
    sum += Math.abs(Math.min(rows[i], cap) + 2 * Math.min(rows[i - 1], cap) -
      2 * Math.min(rows[i - 2], cap) - Math.min(rows[i - 3], cap));
  }
  return sum;
}

// Text rows make a sharp profile when they are summed along their own direction. Returns the
// direction in degrees (-90 to 88), or null when the region has no fine detail.
export function textAngle({ data, info: { width, height } }) {
  const points = [];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const i = y * width + x;
      const detail = Math.abs(4 * data[i] - data[i - 2] - data[i + 2] - data[i - 2 * width] - data[i + 2 * width]);
      if (detail > 50) points.push(x - width / 2, y - height / 2, Math.min(detail, 160));
    }
  }
  if (points.length / 3 < MIN_STROKES) return null;
  const middle = Math.ceil(Math.hypot(width, height) / 2) + 2;
  const profile = (angle) => {
    const sin = Math.sin(angle * Math.PI / 180), cos = Math.cos(angle * Math.PI / 180);
    const rows = new Float64Array(2 * middle + 2);
    for (let i = 0; i < points.length; i += 3) {
      // Share each point between two rows. Rounding favours 45 degrees.
      const row = points[i + 1] * cos - points[i] * sin + middle, first = Math.floor(row);
      rows[first] += points[i + 2] * (1 - row + first);
      rows[first + 1] += points[i + 2] * (row - first);
    }
    return rows;
  };
  const strongest = (angles, score) => {
    let best = null, highest = -1;
    for (const angle of angles) {
      const value = score(profile(angle));
      if (value > highest) [best, highest] = [angle, value];
    }
    return best;
  };
  const every = Array.from({ length: 90 }, (_, i) => 2 * i - 90);
  // The long edge of a device gives one huge row. A cap keeps it from beating many text rows.
  const rough = strongest(every, (rows) => {
    const used = rows.filter((value) => value > 0).sort();
    const cap = 2 * used[used.length >> 1];
    return alternation(rows, cap) / cap;
  });
  return strongest(every.filter((angle) => Math.abs(angle - rough) <= 6), (rows) => alternation(rows));
}

function cropOf(box, { width, height }) {
  const left = Math.floor(box.x * width), top = Math.floor(box.y * height);
  return {
    left, top,
    width: Math.min(width, Math.ceil((box.x + box.width) * width)) - left,
    height: Math.min(height, Math.ceil((box.y + box.height) * height)) - top,
  };
}

// Reads one upright version. Boxes come back in full-photo coordinates.
async function read(crop, rect, size, degrees) {
  const { data: image, info } = await sharp(crop.data, { raw: crop.info })
    .rotate(-degrees, { background: "#808080" }).png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
  // Sparse text: a screen has columns, bubbles and pictures, not one page of lines.
  const { data } = await readNumbers((worker) =>
    worker.recognize(image, { tessedit_pageseg_mode: "11" }, { blocks: true }));
  const scale = crop.info.width / rect.width;
  const lines = linesOf(data);
  const findings = locateLines(lines, info).filter((finding) => TYPES.has(finding.type) &&
    projectCrop(finding, rect, size, scale, degrees * Math.PI / 180,
      { width: info.width / scale, height: info.height / scale }));
  const readable = lines.flatMap((line) => line.words)
    .filter((word) => word.confidence >= 70 && /[\p{L}\p{N}]{3}/u.test(word.text)).length;
  return { findings, readable };
}

export async function readScreens(buffer, screens) {
  const found = [];
  if (!screens.length) return found;
  const { width, height, orientation } = await sharp(buffer).metadata();
  const size = orientation >= 5 ? { width: height, height: width } : { width, height };
  const area = ({ box }) => box.width * box.height;
  let reads = MAX_READS;
  for (const { box } of [...screens].sort((a, b) => area(b) - area(a)).slice(0, MAX_SCREENS)) {
    const rect = cropOf(box, size);
    const side = Math.max(rect.width, rect.height);
    if (Math.min(rect.width, rect.height) < 40) continue;
    const scale = Math.min(MAX_ENLARGE, MAX_SIDE / side);
    const crop = await sharp(buffer).rotate().extract(rect).flatten({ background: "white" })
      .grayscale().toColourspace("b-w").resize(Math.round(rect.width * scale))
      .raw().toBuffer({ resolveWithObject: true });
    const angle = textAngle(await sharp(crop.data, { raw: crop.info })
      .resize(ANGLE_SIDE, ANGLE_SIDE, { fit: "inside", withoutEnlargement: true })
      .toColourspace("b-w").raw().toBuffer({ resolveWithObject: true }));
    if (angle === null) continue;
    // A device's edges can point across the text, and rows look the same upside down.
    // Turn again only while almost nothing was readable.
    const across = angle > 0 ? angle - 90 : angle + 90;
    let result = { findings: [], readable: 0 };
    for (const degrees of [angle, across, angle + 180]) {
      if (reads-- <= 0) break;
      result = await read(crop, rect, size, degrees);
      if (result.findings.length || result.readable >= READABLE_WORDS) break;
    }
    for (const finding of result.findings) {
      if (!found.some((f) => f.type === finding.type && iou(f.box, finding.box) > 0.4)) found.push(finding);
    }
  }
  return found;
}
