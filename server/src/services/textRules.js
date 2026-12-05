// Finds sensitive information inside text (the text comes from OCR).
// Each rule has:
//   type      -> what we found (must match a type in riskService.js)
//   regex     -> what it looks like
//   validate  -> (optional) extra check, to avoid false alarms

const RULES = [
  // Israeli mobile: 054-1234567 / 0541234567 / 054 123 4567 / +972-54-1234567
  {
    type: "phone",
    regex: /(?:\+972[-\s]?|\b0)5\d[-\s]?\d{3}[-\s]?\d{4}\b/g,
  },
  // Israeli landline: 02-1234567 / 04-1234567 / 08-1234567 ...
  {
    type: "phone",
    regex: /\b0[2-489][-\s]?\d{7}\b/g,
  },
  // Email: noa@gmail.com
  {
    type: "email",
    regex: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g,
  },
  // Israeli ID number: 9 digits, and the last digit must be correct (check digit)
  {
    type: "id_number",
    regex: /\b\d{9}\b/g,
    validate: isValidIsraeliId,
  },
  // Credit card: 13-19 digits, may have spaces or dashes, must pass the Luhn check
  {
    type: "credit_card",
    regex: /\b(?:\d[-\s]?){12,18}\d\b/g,
    validate: (text) => isValidLuhn(text.replace(/\D/g, "")),
  },
  // License plate: 12-345-67 (old, 7 digits) or 123-45-678 (new, 8 digits)
  {
    type: "license_plate",
    regex: /\b(?:\d{2}[-\s]\d{3}[-\s]\d{2}|\d{3}[-\s]\d{2}[-\s]\d{3})\b/g,
  },
  // Street address in Hebrew / Arabic / English + a house number
  //   רחוב הרצל 15 / רח' הרצל 15 / شارع الجليل 4 / 15 Herzl Street
  {
    type: "address",
    regex: /(?:רחוב|רח['׳]|שדרות|שד['׳]|شارع|حي)\s+[^\d\n,]{2,25}?\s*\d{1,4}|\b\d{1,4}\s+[A-Za-z]+(?:\s[A-Za-z]+)?\s+(?:Street|St\.?|Road|Rd\.?|Avenue|Ave\.?)\b/gi,
  },
  // School name in English: the name comes BEFORE the word ("Ort High School")
  {
    type: "school",
    regex: /\b(?:[A-Z][\w'-]*\s+){1,3}(?:High\s+School|School|University|College|Academy)\b/g,
  },
  // School / workplace name (Hebrew / Arabic: the name comes AFTER the word)
  {
    type: "school",
    regex: /(?:בית\s?ספר|ביה["״]ס|תיכון|חטיבת\s?ביניים|אוניברסיטת|مدرسة|ثانوية|كلية|جامعة|\b(?:high\s)?school\b|\buniversity\b|\bcollege\b)(?:\s+[^\s\d,.!?]{2,20}){0,3}/gi,
  },
  // Social media username: @noa_123
  {
    type: "social_handle",
    regex: /(?<![\w.])@[A-Za-z0-9_.]{3,30}\b/g,
  },
];

// Returns a list like: [{ type: "phone", text: "054-1234567", index: 12 }]
export function findSensitiveText(text) {
  const results = [];
  const usedRanges = []; // so one piece of text is reported only once

  for (const rule of RULES) {
    for (const match of text.matchAll(rule.regex)) {
      const found = match[0].trim();
      const start = match.index;
      const end = start + match[0].length;

      if (rule.validate && !rule.validate(found)) continue;
      if (usedRanges.some(([s, e]) => start < e && end > s)) continue;

      usedRanges.push([start, end]);
      results.push({ type: rule.type, text: found, index: start });
    }
  }
  return results.sort((a, b) => a.index - b.index);
}

// Hides most of the text, so the app never shows the full private info.
//   054-1234567 -> 054-***4567    noa@gmail.com -> n**@gmail.com
export function maskText(type, text) {
  if (type === "email") {
    const [name, domain] = text.split("@");
    return name[0] + "*".repeat(Math.max(2, name.length - 1)) + "@" + domain;
  }
  if (["phone", "id_number", "credit_card", "license_plate"].includes(type)) {
    let digitsSeen = 0;
    const totalDigits = text.replace(/\D/g, "").length;
    return text.replace(/\d/g, (d) => {
      digitsSeen++;
      // short numbers (plates) keep 2 digits at each end, long ones keep 3 + 4
      const [head, tail] = totalDigits <= 8 ? [2, 2] : [3, 4];
      const keep = digitsSeen <= head || digitsSeen > totalDigits - tail;
      return keep ? d : "*";
    });
  }
  return text; // addresses, schools, usernames are shown as-is
}

// ----- helpers -----

// Israeli ID check digit
function isValidIsraeliId(id) {
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let n = Number(id[i]) * ((i % 2) + 1);
    if (n > 9) n -= 9;
    sum += n;
  }
  return sum % 10 === 0;
}

// Luhn check (used by credit cards)
function isValidLuhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}
