// Turns raw findings into a report a girl aged 10-18 can understand:
// what was found, how risky it is, and a short tip.

import { associations } from "./peopleGeometry.js";

const RULES = {
  gps:           { severity: "high",   label: "Location saved inside the photo",  tip: "Anyone who downloads the photo can see where it was taken. We remove it when you download the safe copy." },
  id_card:       { severity: "high",   label: "ID card or document",               tip: "Never post IDs or documents, even partly covered." },
  phone:         { severity: "high",   label: "Phone number",                      tip: "Strangers can use your number to contact you privately." },
  id_number:     { severity: "high",   label: "ID number",                         tip: "An ID number can be used to steal your identity." },
  credit_card:   { severity: "high",   label: "Credit card number",                tip: "Never post card numbers. Someone could use them to pay." },
  email:         { severity: "medium", label: "Email address",                     tip: "Strangers can send you messages or try to get into your accounts." },
  social_handle: { severity: "low",    label: "Username on social media",          tip: "Your username leads people straight to your profile." },
  boarding_pass: { severity: "high",   label: "Boarding pass barcode",             tip: "The barcode holds your name and booking code. Someone can scan it and change or cancel your flight." },
  qr_code:       { severity: "low",    label: "QR code with a link",               tip: "Check where the link leads. It may open your profile or a private page." },
  barcode:       { severity: "medium", label: "Barcode",                           tip: "Barcodes can hold personal details. Hide it if you are not sure what is inside." },
  passport:      { severity: "high",   label: "Passport",                          tip: "Even a closed passport shows your country, and an open one shows your name, photo and ID number." },
  document:      { severity: "medium", label: "Official paper or letter",          tip: "Letters and papers often show your name, address or other private details." },
  house_number:  { severity: "high",   label: "Building number",                      tip: "A visible building or apartment number may help reveal an address." },
  street_sign:   { severity: "medium", label: "Street sign",                       tip: "A visible street name may reveal your location." },
  package_label: { severity: "high",   label: "Package or envelope label",         tip: "A package label may contain personal information or an address." },
  landmark:      { severity: "low",    label: "Place that can be recognized",      tip: "A recognizable public landmark may reveal where this photo was taken." },
  address:       { severity: "high",   label: "Potential location information",    tip: "This text may reveal a location. Consider hiding it." },
  license_plate: { severity: "medium", label: "Car license plate",                 tip: "A visible plate may reveal identifying vehicle information." },
  school:        { severity: "medium", label: "School name or uniform logo",       tip: "A visible name or logo may identify a school. Consider hiding it." },
  screen:        { severity: "medium", label: "Information on a screen",           tip: "Screens often show names, chats or accounts. Check before posting." },
  face:          { severity: "medium", label: "Visible face", tip: "Consider whether the person is comfortable with this photo being shared." },
  person:        { severity: "low", label: "Visible person", tip: "Someone may be visible. Check whether they are comfortable being included." },
  device:        { severity: "low",    label: "Phone model saved in the photo",    tip: "Not dangerous alone, but it is removed in the safe copy." },
  other:         { severity: "low",    label: "Something that may be personal",    tip: "Take a second look at this area." },
};

const SCORE = { high: 3, medium: 2, low: 1 };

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
  let reminded = false;
  for (const f of aiFindings) {
    const rule = RULES[f.type] || RULES.other;
    const finding = { ...f, source: "image", ...rule };
    if (regions.includes(f)) {
      if (paired.has(f)) finding.tip = "You can also hide this larger area.";
      else if (reminded) finding.tip = "";
      else {
        if (regions.length - paired.size > 1)
          finding.tip = "People may be visible. Check permission before sharing or consider blurring faces.";
        reminded = true;
      }
    }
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
