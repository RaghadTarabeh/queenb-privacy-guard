// Short labels and icons for each finding type, used in the history page.
// (The server sends only the type, like "phone", so the history never holds the real text.)

export const FINDING_INFO = {
  gps:           { icon: "📍", label: "Location" },
  device:        { icon: "📱", label: "Phone model" },
  id_card:       { icon: "🪪", label: "ID card" },
  id_number:     { icon: "🔢", label: "ID number" },
  phone:         { icon: "📞", label: "Phone number" },
  email:         { icon: "✉️", label: "Email" },
  credit_card:   { icon: "💳", label: "Credit card" },
  social_handle: { icon: "@",  label: "Username" },
  boarding_pass: { icon: "✈️", label: "Boarding pass" },
  qr_code:       { icon: "🔳", label: "QR code" },
  barcode:       { icon: "▥",  label: "Barcode" },
  address:       { icon: "🏠", label: "Address" },
  license_plate: { icon: "🚗", label: "License plate" },
  school:        { icon: "🏫", label: "School" },
  screen:        { icon: "💻", label: "Screen" },
  face:          { icon: "🙂", label: "Face" },
  other:         { icon: "❔", label: "Other" },
};

export function findingInfo(type) {
  return FINDING_INFO[type] || FINDING_INFO.other;
}

export const RISK_INFO = {
  high:   { icon: "🔴", label: "High risk" },
  medium: { icon: "🟡", label: "Medium risk" },
  low:    { icon: "🔵", label: "Low risk" },
  safe:   { icon: "🟢", label: "Safe" },
};
