// Finds barcodes and QR codes in a photo, and reads what is inside them.
// Why? A boarding pass barcode holds the passenger's name, booking code and flight.
// Anyone can scan it from a posted photo and use it to change or cancel the flight.
// The local decoder returns categories and positions, never decoded text.

import sharp from "sharp";
import { readBarcodes } from "./barcodeReader.js";
import { iou } from "./geometry.js";

const MAX_SIDE = 2400;
const ANGLES = [0, 15, -15, 30, -30];
const READER_OPTIONS = {
  tryHarder: true,      // look more carefully (slower, finds more)
  tryRotate: true,      // barcodes turned 90°
  tryInvert: true,      // white barcode on dark background
  tryDownscale: true,
  maxNumberOfSymbols: 20,
};

export async function barcodeAnalyze(buffer) {
  // Same preparation as OCR: turn the photo the right way, shrink if huge
  const input = sharp(buffer);
  const { hasAlpha } = await input.metadata();
  const prepared = input
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true });
  // Keep PNG decoding semantics for alpha. Reuse opaque RGB pixels for all angles.
  const { data: image, info } = await (hasAlpha ? prepared.png({ compressionLevel: 1 }) : prepared.raw())
    .toBuffer({ resolveWithObject: true });

  // Barcodes in real photos are often tilted, and the reader only handles straight ones
  // (or turned exactly 90°). So we also try the photo turned a little each way.
  const seen = [];
  const findings = [];
  for (const angle of ANGLES) {
    let found;
    if (hasAlpha) {
      const turned = angle === 0 ? image : await sharp(image).rotate(angle, { background: "#fff" })
        .png({ compressionLevel: 1 }).toBuffer();
      found = await readBarcodes(new Uint8Array(turned), READER_OPTIONS);
    } else {
      const frame = sharp(image, { raw: info });
      if (angle) frame.rotate(angle, { background: "#fff" });
      const { data, info: { width, height } } = await frame.ensureAlpha().raw()
        .toBuffer({ resolveWithObject: true });
      // Transfer only the disposable rotation, never the shared RGB source.
      // Sharp owns a non-transferable native buffer on Windows.
      const pixels = new Uint8ClampedArray(data);
      found = await readBarcodes({ data: pixels, width, height }, READER_OPTIONS);
    }
    for (const { key, types, position } of found) {
      const box = boxFromPosition(turnBack(position, angle, info), info);
      // Collapse repeated reads across angles, not separate copies of a code.
      if (seen.some(r => r.key === key && iou(r.box, box) > 0.2)) continue;
      seen.push({ key, box });
      for (const type of types) findings.push({ type, box, confidence: 1, source: "barcode" });
    }
  }
  return findings;
}

// A barcode found in the turned photo: move its corners back to the original photo.
// sharp turns the photo around its center and makes the canvas bigger to fit it.
function turnBack(position, angle, size) {
  if (angle === 0) return position;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const turnedW = Math.abs(size.width * cos) + Math.abs(size.height * sin);
  const turnedH = Math.abs(size.width * sin) + Math.abs(size.height * cos);
  const back = ({ x, y }) => {
    const dx = x - turnedW / 2;
    const dy = y - turnedH / 2;
    return { x: dx * cos + dy * sin + size.width / 2, y: -dx * sin + dy * cos + size.height / 2 };
  };
  return {
    topLeft: back(position.topLeft),
    topRight: back(position.topRight),
    bottomLeft: back(position.bottomLeft),
    bottomRight: back(position.bottomRight),
  };
}

// The reader gives 4 corners; we turn them into one straight box, relative (0..1)
function boxFromPosition(position, size) {
  const points = [position.topLeft, position.topRight, position.bottomLeft, position.bottomRight];
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = 8;
  const x0 = Math.max(0, Math.min(...xs) - pad);
  const y0 = Math.max(0, Math.min(...ys) - pad);
  const x1 = Math.min(size.width, Math.max(...xs) + pad);
  const y1 = Math.min(size.height, Math.max(...ys) + pad);
  const round = (n) => Math.round(n * 1000) / 1000;
  return {
    x: round(x0 / size.width),
    y: round(y0 / size.height),
    width: round((x1 - x0) / size.width),
    height: round((y1 - y0) / size.height),
  };
}
