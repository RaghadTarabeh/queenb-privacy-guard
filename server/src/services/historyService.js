// Everything about the scan history: building safe search filters and the statistics.
// The controller only calls these functions and sends the answer.

import Scan from "../models/Scan.js";
import { historySummary } from "./scanStorage.js";

const RISK_LEVELS = ["safe", "low", "medium", "high"];
const FINDING_TYPE = /^[a-z_]{2,30}$/; // e.g. "phone", "license_plate"
const DAY = 24 * 60 * 60 * 1000;

// Turns the query string (?riskLevel=high,medium&type=phone&from=2026-12-01&to=2026-12-31)
// into a MongoDB filter. Only plain strings we expect are used, so nobody can sneak in
// MongoDB operators like {"$ne": ...} through the URL.
export function buildHistoryFilter(clientId, query) {
  const filter = { clientId };

  if (typeof query.riskLevel === "string") {
    const levels = query.riskLevel.split(",").filter((l) => RISK_LEVELS.includes(l));
    if (levels.length) filter.riskLevel = { $in: levels };
  }

  if (typeof query.type === "string" && FINDING_TYPE.test(query.type)) {
    filter.findingTypes = query.type;
  }

  const from = parseDate(query.from);
  const to = parseDate(query.to, true);
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }

  return filter;
}

// "2026-12-01" -> Date. With endOfDay, "to=2026-12-01" includes the whole day.
function parseDate(value, endOfDay = false) {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) date.setUTCHours(23, 59, 59, 999);
  return date;
}

export function readPaging(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  return { page, limit, skip: (page - 1) * limit };
}

// One page of history, newest first. We never send clientId back.
export async function findHistory(clientId, query) {
  const filter = buildHistoryFilter(clientId, query);
  const { page, limit, skip } = readPaging(query);

  const [scans, total] = await Promise.all([
    Scan.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select("riskLevel findingTypes createdAt")
      .lean(),
    Scan.countDocuments(filter),
  ]);

  return { scans: scans.map(historySummary).filter(Boolean), page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export function emptyStats() {
  return {
    total: 0,
    byRisk: { safe: 0, low: 0, medium: 0, high: 0 },
    byType: [],
    thisWeek: { total: 0, risky: 0 },
    lastWeek: { total: 0, risky: 0 },
    insight: null,
    insightKey: null,
  };
}

// Numbers for the top of the history page, all calculated by MongoDB (aggregation).
export async function buildStats(clientId, now = new Date()) {
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const twoWeeksAgo = new Date(now.getTime() - 14 * DAY);

  const [result] = await Scan.aggregate([
    { $match: { clientId } },
    {
      $facet: {
        // How many scans of each risk level
        byRisk: [{ $group: { _id: "$riskLevel", count: { $sum: 1 } } }],

        // Which kinds of personal info show up most (e.g. gps: 7, phone: 3)
        // $setUnion removes duplicates, so a photo with two phone numbers counts once
        byType: [
          { $project: { findingTypes: { $setUnion: ["$findingTypes", []] } } },
          { $unwind: "$findingTypes" },
          { $group: { _id: "$findingTypes", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],

        // This week vs. last week, to see if she is getting safer
        thisWeek: [{ $match: { createdAt: { $gte: weekAgo } } }, ...weekSummary()],
        lastWeek: [{ $match: { createdAt: { $gte: twoWeeksAgo, $lt: weekAgo } } }, ...weekSummary()],
      },
    },
  ]);

  const byRisk = { safe: 0, low: 0, medium: 0, high: 0 };
  for (const r of result.byRisk) byRisk[r._id] = r.count;
  const total = Object.values(byRisk).reduce((a, b) => a + b, 0);

  const stats = {
    total,
    byRisk,
    byType: result.byType.map((t) => ({ type: t._id, count: t.count })),
    thisWeek: result.thisWeek[0] || { total: 0, risky: 0 },
    lastWeek: result.lastWeek[0] || { total: 0, risky: 0 },
  };
  stats.insightKey = chooseInsight(stats);
  stats.insight = buildInsight(stats);
  return stats;
}

// "Risky" = medium or high.
function weekSummary() {
  return [
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        risky: { $sum: { $cond: [{ $in: ["$riskLevel", ["medium", "high"]] }, 1, 0] } },
      },
    },
    { $project: { _id: 0, total: 1, risky: 1 } },
  ];
}

const TYPE_TIPS = {
  gps: "Most of what we find is the hidden location in your photos. Tip: turn off location in your camera settings.",
  phone: "Phone numbers show up a lot in your photos. Check screenshots before you share them.",
  address: "Addresses and street signs show up a lot. Check the background before you post.",
  school: "Your school name or logo shows up a lot. Strangers can use it to find you.",
  id_number: "ID numbers showed up in your photos. Never post documents, even partly covered.",
  email: "Email addresses show up a lot in your screenshots. Crop them out before sharing.",
};

// Chooses the friendly sentence with simple rules. The app translates it by this key
// (see client/src/utils/historyTranslations.js): "fewer_risky", "tip_<type>" or "keep_going".
export function chooseInsight({ total, byType, thisWeek, lastWeek }) {
  if (total === 0) return null;

  // Only praise her if she actually scanned something this week
  if (thisWeek.total > 0 && lastWeek.risky > 0 && thisWeek.risky < lastWeek.risky) return "fewer_risky";

  const top = byType[0];
  return top && Object.hasOwn(TYPE_TIPS, top.type) ? `tip_${top.type}` : "keep_going";
}

// The same sentence in English, for anyone who uses the API without translations.
export function buildInsight(stats) {
  const { total, byType, thisWeek, lastWeek } = stats;
  const key = chooseInsight(stats);
  if (!key) return null;
  if (key === "fewer_risky") {
    return `This week you had fewer risky photos than last week (${thisWeek.risky} vs ${lastWeek.risky}). Great job! 💪`;
  }

  if (key.startsWith("tip_")) return TYPE_TIPS[byType[0].type];
  return `You checked ${total} photo${total === 1 ? "" : "s"} before posting. Keep it up! 👑`;
}
