// This is a separate persistence policy. New detectors are not automatically
// eligible for storage. Never spread a report or a finding into a database write.
const categories = new Set([
  "gps", "device", "id_card", "phone", "id_number", "credit_card", "email",
  "social_handle", "boarding_pass", "qr_code", "barcode", "passport", "document",
  "house_number", "street_sign", "package_label", "landmark", "address",
  "license_plate", "school", "screen", "face", "person", "other",
]);
const levels = new Set(["safe", "low", "medium", "high"]);

export function scanSummary(report) {
  if (!report || typeof report !== "object") return null;
  const riskLevel = Object.getOwnPropertyDescriptor(report, "riskLevel")?.value;
  const findings = Object.getOwnPropertyDescriptor(report, "findings")?.value;
  if (!levels.has(riskLevel) || !Array.isArray(findings)) return null;
  const types = new Set();
  for (const finding of findings) {
    if (!finding || typeof finding !== "object" || Array.isArray(finding)) continue;
    // Ignore inherited fields, accessor properties, objects and coercible values.
    const type = Object.getOwnPropertyDescriptor(finding, "type")?.value;
    if (categories.has(type)) types.add(type);
  }
  return { riskLevel, findingTypes: [...types] };
}

// Older records may contain arbitrary strings even with a field projection.
export function historySummary({ _id, riskLevel, findingTypes, createdAt }) {
  if (!levels.has(riskLevel) || !Array.isArray(findingTypes)) return null;
  return {
    _id, riskLevel, createdAt,
    findingTypes: [...new Set(findingTypes.filter(type => categories.has(type)))],
  };
}

export async function saveSummary(report, Scan, isConnected, timeoutMs = 2500, clientId) {
  let timer;
  try {
    if (!isConnected()) return;
    const summary = scanSummary(report);
    if (!summary) return;
    // Only set when she turned history on for this scan (see middleware/clientId.js).
    if (clientId) summary.clientId = clientId;
    // Bound the response wait. A late database acknowledgement never mutates
    // the live report, and we don't retry a write of uncertain status.
    const deadline = new Promise(resolve => { timer = setTimeout(resolve, timeoutMs); });
    const saved = await Promise.race([Scan.create(summary), deadline]);
    return saved?._id ?? undefined;
  } catch {
    // Validation and driver errors can contain sensitive values.
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
