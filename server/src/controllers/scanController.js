import { readMetadata } from "../services/metadataService.js";
import { analyzeImage } from "../services/aiService.js";
import { buildReport } from "../services/riskService.js";
import Scan from "../models/Scan.js";
import { isDBConnected } from "../config/db.js";

export async function createScan(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image was sent. Use the field name 'image'." });
    }

    const buffer = req.file.buffer;

    // 1. Hidden data inside the file (GPS, device, date)
    const metadata = await readMetadata(buffer);

    // 2. Things that can be SEEN in the image (AI)
    // Multer returns strings for single fields and arrays for duplicates.
    const allowExternalAI = req.body?.allowExternalAI === "true";
    const coverage = {};
    const aiFindings = await analyzeImage(buffer, req.file.mimetype, allowExternalAI, coverage);
    if (coverage.face) metadata.peopleDetection = coverage;

    // 3. Combine everything into one report with a risk level
    const report = buildReport({ metadata, aiFindings });

    // 4. Save the results (NOT the image) if a database is connected
    if (isDBConnected()) {
      const saved = await Scan.create({
        riskLevel: report.riskLevel,
        findingTypes: report.findings.map((f) => f.type),
      });
      report.scanId = saved._id;
    }

    res.json(report);
  } catch (err) {
    if (/^Input buffer (?:contains unsupported image format|has corrupt header|is empty)/i.test(err?.message || "")) {
      return res.status(400).json({ error: "The image could not be decoded." });
    }
    next(err);
  }
}

export async function getScanHistory(req, res, next) {
  try {
    if (!isDBConnected()) return res.json([]);
    const scans = await Scan.find().sort({ createdAt: -1 }).limit(20);
    res.json(scans);
  } catch (err) {
    next(err);
  }
}
