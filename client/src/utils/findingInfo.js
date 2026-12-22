// Icons for each finding type and risk level, used in the history page.
// The names are in historyTranslations.js, in every app language.
// (The server sends only the type, like "phone", so the history never holds the real text.)

export const FINDING_ICONS = {
  gps: "📍",
  device: "📱",
  id_card: "🪪",
  id_number: "🔢",
  phone: "📞",
  email: "✉️",
  credit_card: "💳",
  social_handle: "@",
  boarding_pass: "✈️",
  qr_code: "🔳",
  barcode: "▥",
  address: "🏠",
  license_plate: "🚗",
  school: "🏫",
  passport: "🛂",
  document: "📄",
  house_number: "🏡",
  street_sign: "🪧",
  package_label: "📦",
  landmark: "🗼",
  person: "🧍",
  screen: "💻",
  face: "🙂",
  other: "❔",
};

export const RISK_ICONS = { high: "🔴", medium: "🟡", low: "🔵", safe: "🟢" };

export function findingIcon(type) {
  return Object.hasOwn(FINDING_ICONS, type) ? FINDING_ICONS[type] : FINDING_ICONS.other;
}
