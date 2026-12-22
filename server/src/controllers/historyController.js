import mongoose from "mongoose";
import Scan from "../models/Scan.js";
import { isDBConnected } from "../config/db.js";
import { findHistory, buildStats, emptyStats } from "../services/historyService.js";

// Database errors can contain private details, so the client only gets this message.
function unavailable(res) {
  return res.status(503).json({ error: "History is unavailable right now. Try again later." });
}

// GET /api/history?riskLevel=high,medium&type=phone&from=2026-12-01&to=2026-12-31&page=1&limit=10
export async function listHistory(req, res) {
  if (!isDBConnected()) {
    return res.json({ scans: [], page: 1, limit: 10, total: 0, totalPages: 1, dbConnected: false });
  }
  try {
    res.json({ ...(await findHistory(req.clientId, req.query)), dbConnected: true });
  } catch {
    unavailable(res);
  }
}

// GET /api/history/stats
export async function getStats(req, res) {
  if (!isDBConnected()) return res.json({ ...emptyStats(), dbConnected: false });
  try {
    res.json({ ...(await buildStats(req.clientId)), dbConnected: true });
  } catch {
    unavailable(res);
  }
}

// DELETE /api/history/:id  (only if it is HER scan)
export async function deleteOne(req, res) {
  if (!isDBConnected()) return unavailable(res);
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(404).json({ error: "Scan not found" });
  }
  try {
    const { deletedCount } = await Scan.deleteOne({ _id: req.params.id, clientId: req.clientId });
    if (!deletedCount) return res.status(404).json({ error: "Scan not found" });
    res.json({ deleted: 1 });
  } catch {
    unavailable(res);
  }
}

// DELETE /api/history  -> deletes ALL of her history
export async function deleteAll(req, res) {
  if (!isDBConnected()) return unavailable(res);
  try {
    const { deletedCount } = await Scan.deleteMany({ clientId: req.clientId });
    res.json({ deleted: deletedCount });
  } catch {
    unavailable(res);
  }
}
