// Finds barcodes and QR codes in a photo, and reads what is inside them.
// Why? A boarding pass barcode holds the passenger's name, booking code and flight.
// Anyone can scan it from a posted photo and use it to change or cancel the flight.
// Everything runs on OUR server: the photo is never sent to another company.

import sharp from "sharp";
import { readBarcodes } from "./barcodeReader.js";
import { findSensitiveText, maskText } from "./textRules.js";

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
  const results = [];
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
    for (const r of found) {
      if (!r.isValid || results.some((x) => x.text === r.text && x.format === r.format)) continue; // already found at another angle
      r.position = turnBack(r.position, angle, info);
      results.push(r);
    }
  }

  const findings = [];
  for (const result of results) {
    const box = boxFromPosition(result.position, info);
    findings.push(...describeBarcode(result, box));
  }
  return findings;
}

// Decides what the barcode is, from the text inside it
function describeBarcode(result, box) {
  const content = result.text || "";
  const base = { box, confidence: 1, source: "barcode" };

  // 1. Boarding pass (international standard "BCBP": starts with M1, M2...)
  const pass = parseBoardingPass(content);
  if (pass) {
    return [{
      ...base,
      type: "boarding_pass",
      text: `${maskName(pass.name)}, booking ${pass.booking.slice(0, 2)}****, flight ${pass.from} → ${pass.to}`,
    }];
  }

  // 2. A barcode with a phone, email, ID... inside it: reuse our text rules
  const inside = findSensitiveText(content);
  if (inside.length) {
    return inside.map((m) => ({ ...base, type: m.type, text: `inside a code: ${maskText(m.type, m.text)}` }));
  }

  // 3. QR code with a link (can lead to a profile, location, or private page)
  if (/^https?:\/\//i.test(content)) {
    return [{ ...base, type: "qr_code", text: shortLink(content) }];
  }

  // 4. Any other barcode
  return [{ ...base, type: "barcode", text: result.format }];
}

// Boarding pass format (BCBP): M1 + name + E + booking code + from + to + airline + flight
// Example: "M1COHEN/NOA           EABC123 TLVJFKLY 0001 ..."
// We are a bit flexible with spaces, because real passes are not always perfect.
function parseBoardingPass(text) {
  const m = text.match(/^M[1-4]([A-Z][A-Z\/ .'-]{1,19}?)\s*E?\s*([A-Z0-9]{5,7})\s+([A-Z]{3})([A-Z]{3})([A-Z0-9]{2,3})\s*0*(\d{1,4})/);
  if (!m) return null;
  return { name: m[1].trim(), booking: m[2], from: m[3], to: m[4], flight: m[5].trim() + m[6] };
}

// COHEN/NOA -> C****/N**
function maskName(name) {
  return name.replace(/[A-Z]+/gi, (part) => part[0] + "*".repeat(part.length - 1));
}

function shortLink(url) {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname.length > 1 ? "/…" : "");
  } catch {
    return "link";
  }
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
