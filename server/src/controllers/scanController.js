import { readMetadata } from "../services/metadataService.js";
import { analyzeImage } from "../services/aiService.js";
import { buildReport } from "../services/riskService.js";
import { maskText } from "../services/textRules.js";
import Scan from "../models/Scan.js";
import { isDBConnected } from "../config/db.js";
import { historySummary, saveSummary } from "../services/scanStorage.js";
import { isObjectIdOrHexString } from "mongoose";
import sharp from "sharp";

// A tiny PNG can describe a huge canvas. 31 KB at 16000x16000 (256 MP) took
// 7.5 s and about 220 MiB more memory per scan, against 3.4 s for a 50 MP
// photo. Phone photos that fit in 10 MB stay below this limit.
export const MAX_PIXELS = 120_000_000;
// HEVC brands of HEIC/HEIF files. The bundled image library cannot decode them.
const HEVC_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs"]);

// Keep detector internals and EXIF values out of the response, including
// extra properties attached to a box. Labels and tips come from risk rules.
function publicFinding({ type, source, severity, label, tip, box, confidence, demo, suggested, text }) {
  const finding = { type, source, severity, label, tip };
  if (box) {
    const { x, y, width, height } = box;
    if ([x, y, width, height].every(Number.isFinite)) finding.box = { x, y, width, height };
  }
  if (Number.isFinite(confidence)) finding.confidence = confidence;
  if (demo === true) finding.demo = true;
  if (suggested === true) finding.suggested = true;
  if (typeof text === "string") finding.text = maskText(type);
  return finding;
}

export async function createScan(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image was sent. Use the field name 'image'." });
    }

    const buffer = req.file.buffer;
    // Read only the header. Damaged files continue to the decode check below.
    if (await pixelCount(buffer) > MAX_PIXELS) {
      return res.status(400).json({ error: "The image is too large to check." });
    }

    // 1. Hidden data inside the file (GPS, device, date)
    const file = await readMetadata(buffer);
    const metadata = { hasMetadata: file.hasMetadata === true || !!(file.gps || file.device || file.takenAt) };
    if (res.destroyed) return;

    // 2. Things that can be SEEN in the image (AI)
    // Multer returns strings for single fields and arrays for duplicates.
    const allowExternalAI = req.body?.allowExternalAI === "true";
    const coverage = {};
    const aiFindings = await analyzeImage(buffer, req.file.mimetype, allowExternalAI, coverage);
    // Finish in-flight detector cleanup, but don't start storage after disconnect.
    if (res.destroyed) return;
    const { face, person, vision } = coverage;
    if (face) metadata.peopleDetection = { face, person };
    if (allowExternalAI) {
      metadata.coverage = { vision: vision === "ok" || vision === "skipped" ? vision : "failed" };
    }

    // 3. Combine everything into one report with a risk level
    const result = buildReport({
      metadata: { ...metadata, gps: !!file.gps, device: !!file.device }, aiFindings,
    });
    const report = { riskLevel: result.riskLevel, findings: result.findings.map(publicFinding), metadata };
    // History has no coverage fields. Never save an incomplete empty check as safe.
    if (allowExternalAI && metadata.coverage.vision !== "ok" && !report.findings.length) {
      report.riskLevel = "low";
      report.findings.push({
        type: "other", source: "image", severity: "low", label: "Incomplete scan",
        tip: "Review the photo before sharing. The online check could not be completed.",
      });
    }

    // 4. Optional anonymous category summary. The only request data stored is her anonymous
    //    history ID, and only when she turned history on.
    const scanId = req.body?.saveHistory === "false"
      ? undefined
      : await saveSummary(report, Scan, isDBConnected, undefined, req.historyClientId);
    if (scanId) report.scanId = scanId;

    res.json(report);
  } catch (err) {
    const message = err?.message || "";
    if (/^Input buffer (?:contains unsupported image format|has corrupt header|is empty)/i.test(message) ||
        /^(?:vipspng: libpng read error|VipsJpeg: premature end of JPEG image|source: bad seek to \d+)/i.test(message) ||
        // libvips can describe the same damaged file with other messages, depending on
        // which detector reads it first. Keep busy and timeout statuses, and ask once
        // whether the upload itself decodes. A valid image keeps the server error.
        (!err?.status && req.file && await undecodable(req.file.buffer))) {
      if (res.destroyed) return;
      const error = isHevc(req.file.buffer) ? "HEIC photos are not supported." : "The image could not be decoded.";
      return res.status(400).json({ error });
    }
    next(err);
  }
}

// Decode every pixel in memory without keeping or sending the result.
async function undecodable(buffer) {
  try {
    await sharp(buffer).resize(1, 1).raw().toBuffer();
    return false;
  } catch {
    return true;
  }
}

export async function getScanHistory(req, res) {
  try {
    // No authentication middleware is installed yet. Never list anonymous scans
    // or accept an owner from query parameters, headers or the request body.
    const owner = req.user?._id;
    if (!isObjectIdOrHexString(owner) || !isDBConnected()) return res.json([]);
    const scans = await Scan.find({ user: owner })
      .select("_id riskLevel findingTypes createdAt").sort({ createdAt: -1 }).limit(20);
    res.json(scans.map(historySummary).filter(Boolean));
  } catch {
    res.json([]);
  }
}

async function pixelCount(buffer) {
  try {
    const { width, height } = await sharp(buffer, { limitInputPixels: false }).metadata();
    return width * height || 0;
  } catch {
    return 0;
  }
}

// ISO base media header: size, "ftyp", major brand, version, compatible brands.
function isHevc(buffer) {
  if (buffer.length < 16 || buffer.toString("latin1", 4, 8) !== "ftyp") return false;
  const end = Math.min(buffer.readUInt32BE(0), buffer.length);
  for (let i = 8; i + 4 <= end; i += i === 8 ? 8 : 4) {
    if (HEVC_BRANDS.has(buffer.toString("latin1", i, i + 4))) return true;
  }
  return false;
}
