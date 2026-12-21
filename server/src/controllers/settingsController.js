import Settings from "../models/Settings.js";
import { isDBConnected } from "../config/db.js";

export const DEFAULT_SETTINGS = {
  defaultLevel: "solid",
  skipTypes: [],
};

const findingTypes = new Set([
  "gps", "device", "id_card", "phone", "id_number", "credit_card",
  "email", "social_handle", "boarding_pass", "qr_code", "barcode",
  "passport", "document", "house_number", "street_sign", "package_label",
  "landmark", "address", "license_plate", "school", "screen", "face",
  "person", "other",
]);

function getClientId(req) {
  const value = req.get("X-Anonymous-Client-ID");
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > 128 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    return null;
  }
  return value;
}

function invalidSettings(body) {
  return (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !["light", "strong", "solid"].includes(body.defaultLevel) ||
    !Array.isArray(body.skipTypes) ||
    body.skipTypes.some(
      (type) => typeof type !== "string" || !findingTypes.has(type)
    )
  );
}

export async function getSettings(req, res) {
  const clientId = getClientId(req);
  if (!clientId) {
    return res.status(400).json({
      error: "Missing or malformed X-Anonymous-Client-ID",
    });
  }
  if (!isDBConnected()) {
    return res.status(503).json({
      error: "Settings storage unavailable",
    });
  }

  try {
    const saved = await Settings.findOne({ clientId }).lean();
    if (!saved) return res.json({ ...DEFAULT_SETTINGS });
    return res.json({
      defaultLevel: saved.defaultLevel,
      skipTypes: saved.skipTypes,
    });
  } catch {
    return res.status(503).json({
      error: "Settings storage unavailable",
    });
  }
}

export async function putSettings(req, res) {
  const clientId = getClientId(req);
  if (!clientId) {
    return res.status(400).json({
      error: "Missing or malformed X-Anonymous-Client-ID",
    });
  }
  if (!isDBConnected()) {
    return res.status(503).json({
      error: "Settings storage unavailable",
    });
  }
  if (invalidSettings(req.body)) {
    return res.status(400).json({
      error: "Invalid settings",
    });
  }

  try {
    const settings = await Settings.findOneAndUpdate(
      { clientId },
      {
        $set: {
          clientId,
          defaultLevel: req.body.defaultLevel,
          skipTypes: [...new Set(req.body.skipTypes)],
        },
      },
      { upsert: true, new: true, runValidators: true }
    ).lean();
    if (!settings) {
      return res.status(503).json({
        error: "Settings storage unavailable",
      });
    }

    return res.json({
      defaultLevel: settings.defaultLevel,
      skipTypes: settings.skipTypes,
    });
  } catch {
    return res.status(503).json({
      error: "Settings storage unavailable",
    });
  }
}
