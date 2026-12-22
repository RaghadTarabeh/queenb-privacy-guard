import { BLUR_LEVELS } from "./blur.js";
import { getSettings, putSettings } from "../api/scanApi.js";

export const DEFAULT_SETTINGS = {
  defaultLevel: BLUR_LEVELS.STRONG,
  skipTypes: [],
};

export const TYPE_GROUPS = [
  { id: "contact-details", label: "Contact details", types: ["phone", "email", "social_handle"] },
  { id: "location", label: "Location", types: ["address", "street_sign", "house_number", "package_label", "landmark"] },
  { id: "ids-documents", label: "IDs & documents", types: ["id_card", "id_number", "passport", "document", "credit_card", "boarding_pass"] },
  { id: "faces-people", label: "Faces & people", types: ["face", "person"] },
  { id: "codes", label: "Codes", types: ["barcode", "qr_code"] },
  { id: "school", label: "School", types: ["school"] },
  { id: "vehicle", label: "Vehicle", types: ["license_plate"] },
  { id: "screens", label: "Screens", types: ["screen"] },
];

const VALID_LEVELS = Object.values(BLUR_LEVELS);

export function normalizeSettings(settings) {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return { ...DEFAULT_SETTINGS };
  }

  if (!Array.isArray(settings.skipTypes) ||
      settings.skipTypes.some((type) => typeof type !== "string")) {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    defaultLevel: VALID_LEVELS.includes(settings.defaultLevel)
      ? settings.defaultLevel
      : DEFAULT_SETTINGS.defaultLevel,
    skipTypes: [...settings.skipTypes],
  };
}

export async function loadSettings() {
  try {
    return normalizeSettings(await getSettings());
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings) {
  const normalized = normalizeSettings(settings);
  if (!settings || !Array.isArray(settings.skipTypes) ||
      settings.skipTypes.some((type) => typeof type !== "string")) {
    throw new Error("Invalid settings");
  }
  return normalizeSettings(await putSettings(normalized));
}
