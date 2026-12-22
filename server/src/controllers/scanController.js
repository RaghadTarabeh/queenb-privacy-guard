import { readMetadata } from "../services/metadataService.js";
import { analyzeImage } from "../services/aiService.js";
import { buildReport } from "../services/riskService.js";
import Scan from "../models/Scan.js";
import { isDBConnected } from "../config/db.js";
import { historySummary, saveSummary } from "../services/scanStorage.js";
import { isObjectIdOrHexString } from "mongoose";
import sharp from "sharp";

export async function createScan(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image was sent. Use the field name 'image'." });
    }

    const buffer = req.file.buffer;

    // 1. Hidden data inside the file (GPS, device, date)
    const metadata = await readMetadata(buffer);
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
    const report = buildReport({ metadata, aiFindings });

    // 4. Optional anonymous category summary. The only request data stored is her anonymous
    //    history ID, and only when she turned history on.
    const scanId = await saveSummary(report, Scan, isDBConnected, undefined, req.historyClientId);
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
      return res.status(400).json({ error: "The image could not be decoded." });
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
