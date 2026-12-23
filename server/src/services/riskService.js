// Turns raw findings into a report a girl aged 10-18 can understand:
// what was found, how risky it is, and a short tip.

import { associations } from "./peopleGeometry.js";

const RULES = {
  gps:           { severity: "high",   label: "Location saved inside the photo",  tip: "This file includes GPS coordinates. Remove location data before sharing." },
  id_card:       { severity: "high",   label: "ID card or document",               tip: "Never post IDs or documents, even partly covered." },
  phone:         { severity: "high",   label: "Phone number",                      tip: "A phone number may allow direct contact. Hide it if it should stay private." },
  id_number:     { severity: "high",   label: "ID number",                         tip: "An ID number is private. Cover the whole number before sharing." },
  credit_card:   { severity: "high",   label: "Credit card number",                tip: "Cover the entire payment card, including any numbers or codes." },
  email:         { severity: "medium", label: "Email address",                     tip: "An email address may allow direct contact. Consider hiding it." },
  social_handle: { severity: "low",    label: "Username on social media",          tip: "A username may link to a profile. Check whether you want to share it." },
  boarding_pass: { severity: "high",   label: "Boarding pass barcode",             tip: "Travel codes may reveal booking details. Cover the ticket and barcode." },
  qr_code:       { severity: "low",    label: "QR code with a link",               tip: "This QR code may contain a private link. Consider hiding it before sharing." },
  barcode:       { severity: "medium", label: "Barcode",                           tip: "Barcodes can hold personal details. Hide it if you are not sure what is inside." },
  passport:      { severity: "high",   label: "Passport",                          tip: "A passport may reveal identity details. Consider removing it from the photo." },
  document:      { severity: "medium", label: "Official paper or letter",          tip: "Letters and papers often show your name, address or other private details." },
  house_number:  { severity: "high",   label: "Building number",                      tip: "This number may identify a building. Consider hiding it alongside nearby location clues." },
  street_sign:   { severity: "medium", label: "Street sign",                       tip: "A visible street name may reveal your location." },
  package_label: { severity: "high",   label: "Package or envelope label",         tip: "A package label may contain personal information or an address." },
  landmark:      { severity: "low",    label: "Place that can be recognized",      tip: "A recognizable public landmark may reveal where this photo was taken." },
  address:       { severity: "high",   label: "Potential location information",    tip: "This text may reveal a location. Consider hiding it." },
  license_plate: { severity: "medium", label: "Car license plate",                 tip: "A plate may identify a vehicle. Consider covering the number." },
  school:        { severity: "medium", label: "School name or uniform logo",       tip: "A visible name or logo may identify a school. Consider hiding it." },
  screen:        { severity: "medium", label: "Information on a screen",           tip: "Screens often show names, chats or accounts. Check before posting." },
  face:          { severity: "medium", label: "Visible face", tip: "A face may be visible, including in artwork. If someone is pictured, check that they are comfortable sharing." },
  person:        { severity: "low", label: "Visible person", tip: "This area may show a person or a printed figure. Check before sharing." },
  device:        { severity: "low",    label: "Phone model saved in the photo",    tip: "Not dangerous alone, but it is removed in the safe copy." },
  other:         { severity: "low",    label: "Something that may be personal",    tip: "Take a second look at this area." },
};
export function getAllowedFindingTypes() {
  return Object.keys(RULES);
}
// Used for a screen that was recognized by its shape. Nothing private was confirmed on it.
const SUGGESTED_SCREEN = {
  severity: "low", label: "Possible screen",
  tip: "This area may contain conversations or personal details. Cover it if it should stay private.",
};
const SCORE = { high: 3, medium: 2, low: 1 };

function barcodeFinding(f) {
  const type = typeof f.type === "string" && Object.hasOwn(RULES, f.type) ? f.type : "barcode";
  const finding = { type, source: "image", ...RULES[type] };
  if (Number.isFinite(f.confidence) && f.confidence >= 0 && f.confidence <= 1) finding.confidence = f.confidence;
  if (f.box) {
    const { x, y, width, height } = f.box;
    if ([x, y, width, height].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
      finding.box = { x, y, width, height };
    }
  }
  return finding;
}

export function buildReport({ metadata, aiFindings }) {
  const findings = [];

  if (metadata.gps) {
    findings.push({ type: "gps", source: "metadata", value: metadata.gps, ...RULES.gps });
  }
  if (metadata.device) {
    findings.push({ type: "device", source: "metadata", value: metadata.device, ...RULES.device });
  }

  const paired = associations(aiFindings);
  const regions = aiFindings.filter(f => f.type === "face" || f.type === "person");
  const hasAddress = aiFindings.some(f => f.type === "address");
  const givenTips = new Set();
  let reminded = false;
  for (const f of aiFindings) {
    const rule = RULES[f.type] || RULES.other;
    const finding = f.source === "barcode" ? barcodeFinding(f) : { ...f, source: "image", ...rule, ...(f.suggested && SUGGESTED_SCREEN) };
    // A number on a sign alone is less specific than a written address.
    // Preserve high severity for an identified plaque or a full address.
    if (f.type === "house_number" && !hasAddress && !f.source) {
      finding.severity = "medium";
    }
    if (regions.includes(f)) {
      if (paired.has(f)) finding.tip = "You can also hide this larger area.";
      else if (reminded) finding.tip = "";
      else {
        if (regions.length - paired.size > 1)
          finding.tip = "People may be visible. Check permission before sharing or consider blurring faces.";
        reminded = true;
      }
    }
    if (givenTips.has(finding.tip)) finding.tip = "";
    if (finding.tip) givenTips.add(finding.tip);
    findings.push(finding);
  }

  const coverage = metadata.peopleDetection;
  if (coverage && (coverage.face !== "ok" || coverage.person !== "ok")) {
    const tip = "Some checks for faces or people were unavailable. Review the photo before sharing.";
    if (findings.length) findings[0].tip += " " + tip;
    else findings.push({ type: "other", source: "image", severity: "low", label: "Incomplete scan", tip });
  }

  const maxScore = Math.max(0, ...findings.map((f) => SCORE[f.severity]));
  const riskLevel = maxScore === 3 ? "high" : maxScore === 2 ? "medium" : maxScore === 1 ? "low" : "safe";

  return { riskLevel, findings, metadata };
}
