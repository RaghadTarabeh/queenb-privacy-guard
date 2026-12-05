// Turns raw findings into a report a girl aged 10-18 can understand:
// what was found, how risky it is, and a short tip.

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
  address:       { severity: "high",   label: "Home address or street sign",       tip: "This can show where you live." },
  license_plate: { severity: "medium", label: "Car license plate",                 tip: "A plate can lead someone to your family or your home." },
  school:        { severity: "medium", label: "School name or uniform logo",       tip: "This tells strangers where to find you every day." },
  screen:        { severity: "medium", label: "Information on a screen",           tip: "Screens often show names, chats or accounts. Check before posting." },
  face:          { severity: "low",    label: "Face of another person",            tip: "Ask friends before posting photos of them." },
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

  for (const f of aiFindings) {
    const rule = RULES[f.type] || RULES.other;
    findings.push({ ...f, source: "image", ...rule });
  }

  const maxScore = Math.max(0, ...findings.map((f) => SCORE[f.severity]));
  const riskLevel = maxScore === 3 ? "high" : maxScore === 2 ? "medium" : maxScore === 1 ? "low" : "safe";

  return { riskLevel, findings, metadata };
}
