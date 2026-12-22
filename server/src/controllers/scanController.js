import mongoose from "mongoose";
import { readMetadata } from "../services/metadataService.js";
import { analyzeImage } from "../services/aiService.js";
import { buildReport } from "../services/riskService.js";
import { findHistory, buildStats } from "../services/historyService.js";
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
    const aiFindings = await analyzeImage(buffer, req.file.mimetype);

    // 3. Combine everything into one report with a risk level
    const report = buildReport({ metadata, aiFindings });

    // 4. Save the results (NOT the image) only if:
    //    - a database is connected
    //    - the extension sent her anonymous ID (X-Client-Id)
    //    - she turned history ON (X-Save-History: true). History is OFF by default.
    const wantsHistory = req.get("X-Save-History") === "true";
    if (isDBConnected() && req.clientId && wantsHistory) {
      const saved = await Scan.create({
        clientId: req.clientId,
        riskLevel: report.riskLevel,
        findingTypes: report.findings.map((f) => f.type), // types only, never the text
      });
      report.scanId = saved._id;
    }

    res.json(report);
  } catch (err) {
    next(err);
  }
}

// GET /api/scans?riskLevel=high,medium&type=phone&from=2026-12-01&to=2026-12-31&page=1&limit=10
export async function getScanHistory(req, res, next) {
  try {
    if (!isDBConnected()) {
      return res.json({ scans: [], page: 1, limit: 10, total: 0, totalPages: 1, dbConnected: false });
    }
    res.json({ ...(await findHistory(req.clientId, req.query)), dbConnected: true });
  } catch (err) {
    next(err);
  }
}

// GET /api/scans/stats
export async function getScanStats(req, res, next) {
  try {
    if (!isDBConnected()) {
      return res.json({
        total: 0,
        byRisk: { safe: 0, low: 0, medium: 0, high: 0 },
        byType: [],
        thisWeek: { total: 0, risky: 0 },
        lastWeek: { total: 0, risky: 0 },
        insight: null,
        dbConnected: false,
      });
    }
    res.json({ ...(await buildStats(req.clientId)), dbConnected: true });
  } catch (err) {
    next(err);
  }
}

// GET /api/scans/:id  (only if it is HER scan)
export async function getScan(req, res, next) {
  try {
    const scan = await findOwnScan(req);
    if (!scan) return res.status(404).json({ error: "Scan not found" });
    res.json(scan);
  } catch (err) {
    next(err);
  }
}

// DELETE /api/scans/:id  (only if it is HER scan)
export async function deleteScan(req, res, next) {
  try {
    if (!isDBConnected() || !mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: "Scan not found" });
    }
    const { deletedCount } = await Scan.deleteOne({ _id: req.params.id, clientId: req.clientId });
    if (!deletedCount) return res.status(404).json({ error: "Scan not found" });
    res.json({ deleted: 1 });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/scans  -> deletes ALL of her history
export async function deleteAllScans(req, res, next) {
  try {
    if (!isDBConnected()) return res.json({ deleted: 0 });
    const { deletedCount } = await Scan.deleteMany({ clientId: req.clientId });
    res.json({ deleted: deletedCount });
  } catch (err) {
    next(err);
  }
}

async function findOwnScan(req) {
  if (!isDBConnected() || !mongoose.isValidObjectId(req.params.id)) return null;
  return Scan.findOne({ _id: req.params.id, clientId: req.clientId })
    .select("riskLevel findingTypes createdAt")
    .lean();
}
