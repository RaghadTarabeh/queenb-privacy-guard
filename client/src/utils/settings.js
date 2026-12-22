import { BLUR_LEVELS } from "./blur.js";

export const DEFAULT_SETTINGS = {
  defaultLevel: BLUR_LEVELS.SOLID,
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

const STORAGE_KEY = "settings";
const VALID_LEVELS = Object.values(BLUR_LEVELS);

function getStorage() {
  if (typeof chrome !== "undefined" && chrome?.storage?.local) {
    return { type: "chrome", storage: chrome.storage.local };
  }
  return { type: "local", storage: localStorage };
}

export function normalizeSettings(settings) {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new Error("Invalid settings");
    return { ...DEFAULT_SETTINGS };
  }

  if (!Array.isArray(settings.skipTypes) ||
      settings.skipTypes.some((type) => typeof type !== "string")) {
    throw new Error("Invalid settings");
  }

  if (settings.defaultLevel !== undefined && !VALID_LEVELS.includes(settings.defaultLevel)) {
    throw new Error("Invalid settings");
  }

  return {
    defaultLevel: settings.defaultLevel ?? DEFAULT_SETTINGS.defaultLevel,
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
  const { type, storage } = getStorage();
  const stored = type === "chrome"
    ? (await storage.get(STORAGE_KEY))[STORAGE_KEY]
    : JSON.parse(storage.getItem(STORAGE_KEY) || "null");
  if (stored === null || stored === undefined) return { ...DEFAULT_SETTINGS };
  return normalizeSettings(stored);
  try {
    const { type, storage } = getStorage();
    const stored = type === "chrome"
      ? (await storage.get(STORAGE_KEY))[STORAGE_KEY]
      : JSON.parse(storage.getItem(STORAGE_KEY) || "null");
    if (stored === null) return { ...DEFAULT_SETTINGS };
    return normalizeSettings(stored);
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

  const { type, storage } = getStorage();
  if (type === "chrome") {
    await storage.set({ [STORAGE_KEY]: normalized });
  } else {
    storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}
