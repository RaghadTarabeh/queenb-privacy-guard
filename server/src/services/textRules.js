// One input code unit per output code unit, so offsets still index OCR words.
export function normalizeText(text) {
  return text.replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) & 15))
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/[‐‑–−]/g, "-");
}

const idLabel = /(?:\bID(?:\s+Number)?|Identity Number|תעודת\s+זהות|ת\s*\.?\s*ז\.?|מספר\s+זהות|رقم\s+الهوية|بطاقة\s+الهوية)\s*[:#-]?\s*$/iu;
const unrelated = /(?:\b(?:order|product|item|sku|invoice|serial|price|tracking|receipt|reference|random|barcode|catalog)|הזמנה|מוצר|מק"ט|מחיר|الطلب|المنتج|السعر)(?:\s+(?:id|code|number|no\.?))?\s*[:#-]*\s*$|[$₪€]\s*$/iu;
export const unrelatedNumberPrefix = prefix => unrelated.test(prefix);
const currency = /^\s*(?:[$₪€]|(?:USD|ILS|EUR)\b|ש"ח|شيكل)/iu;

// Reject generic phrases only when they make up the entire candidate.
const schoolPhrase = /^(?:(?:go|going|back|welcome|return|walk|welcome back)\s+to|(?:i|we|they|you)\s+(?:enjoy|like|love|miss|start)|after|before|to)\s+(?:(?:high|middle|elementary)\s+)?school$|^(?:בית ספר (?:חדש|גדול|קטן)|(?:ال)?مدرسة (?:جديدة|كبيرة|صغيرة))$/iu;
const streetPhrase = /^(?:(?:wide|narrow|busy|quiet|empty|ordinary) (?:road|street|avenue)|רחוב (?:שקט|רחב|צר)|شارع (?:مزدحم|واسع|ضيق))$/iu;
const plateLabel = /(?:plate|רכב|لوحة)\s*[:#-]?\s*$/iu;
const id = s => !/^(\d)\1+$/.test(s) && isValidIsraeliId(s);

const RULES = [
  { type: "email", regex: /(?<![\w.+-])[\w%+-]+(?:[ \t]{0,2}\.[ \t]{0,2}[\w%+-]+)*[ \t]*@[ \t]*(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?[ \t]{0,2}\.[ \t]{0,2})+[a-z]{2,63}\b/gi },
  // Explicit international prefix and grouped subscriber number. Keep +972
  // on the stricter Israeli path. Avoid treating unformatted long IDs as phones.
  { type: "phone", regex: /(?<![\w+])\+(?:1[ -](?:\([2-9]\d{2}\)|[2-9]\d{2})[ -][2-9]\d{2}[ -]\d{4}|(?!972)[2-9]\d{1,2}[ -](?:\(\d{2,4}\)|\d{2,4})(?:[ -]\d{2,4}){2,3})(?!\w)/g,
    validate: (_, digits, prefix) => digits.length >= 10 && digits.length <= 15 && !idLabel.test(prefix) && !/^(\d)\1+$/.test(digits.slice(-7)) },
  { type: "credit_card", regex: /(?<![\w])\d(?:[ -]?\d){12,18}(?!\w)/g,
    validate: (_, digits) => !/^(\d)\1+$/.test(digits) && isValidLuhn(digits) },
  { type: "id_number", regex: /(?<!\w)\d(?:[ -]?\d){8}(?!\w)/g,
    validate: (s, digits, prefix) => (idLabel.test(prefix) || /^\d{9}$/.test(s) && !/^0[23489]/.test(s)) && id(digits) },
  { type: "phone", regex: /(?<![\w+])(?:\+972[ \t-]{0,3}(?:\(0\)[ \t-]{0,3})?(?:\((?:5\d|[23489])\)|5\d|[23489])|\(0(?:5\d|[23489])\)|0(?:5\d|[23489]))[ \t-]{0,3}\d{3}[ \t-]{0,3}\d{2}[ \t-]{0,3}\d{2}(?!\w)/g,
    validate: (_, digits, prefix) => !idLabel.test(prefix) && !/^(\d)\1+$/.test(digits.slice(-7)) },
  { type: "license_plate", regex: /(?<!\w)(?:\d{2}[ -]\d{3}[ -]\d{2}|\d{3}[ -]\d{2}[ -]\d{3}|\d{7,8})(?!\w)/g,
    validate: (s, _, prefix) => !idLabel.test(prefix) && (/[ -]/.test(s) || plateLabel.test(prefix)) },
  // Some RTL layouts put the house number first in OCR reading order.
  { type: "address", regex: /^\d{1,4}\s+(?:רחוב|רח['׳]|שדרות|שד['׳])(?:\s+[\p{Script=Hebrew}'׳-]{2,24}){1,3}$/gu },
  { type: "address", regex: /(?<!\p{L})(?:רחוב|רח['׳]|שדרות|שד['׳]|דרך|סמטת|شارع|طريق|جادة|الشارع)\s+(?:[\p{L}'׳-]{2,24}\s+){1,3}\d{1,4}(?!\d)/gu },
  { type: "address", regex: /\b\d{1,4}\s+(?:[a-z'-]+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave)\b|\b(?:[A-Z][a-z'-]*\s+){1,3}(?:Street|Road|Avenue)\s+\d{1,4}\b/gi },
  { type: "address", regex: /(?<!\p{L})(?:House\s+Number|Apartment|מספר\s+בית|דירה|رقم\s+(?:المنزل|البيت)|بناية|شقة)\s*[:#-]?\s*\d{1,4}(?!\d)/giu },
  { type: "address", regex: /(?<!\p{L})(?:(?:Address|כתובת|العنوان|عنوان)\s*:\s*|(?:حي|שכונת)\s+)[\p{L}]{2,24}(?:\s+[\p{L}]{2,24}){0,2}(?:\s+\d{1,4})?/giu },
  { type: "address", regex: /(?<!\d)\d{1,4}\s+(?:رقم\s+(?:المنزل|البيت)|بناية|شقة|מספר\s+בית|דירה)(?!\p{L})/gu },
  { type: "school", regex: /\b(?!(?:I|My|Our|The|A|High|Middle|Elementary|This|Like|Love)\b)(?:[A-Z][\w'-]+\s+){1,3}(?:(?:High|Middle|Elementary)\s+)?(?:School|University|College|Academy)\b/g },
  { type: "school", regex: /(?<!\p{L})(?:(?:مدرستي\s*[:：]\s+)?(?:ال)?مدرسة|בית\s*ספר|ביה["״]ס|תיכון|חטיבת\s*ביניים|אוניברסיטת|מכללת|(?:ال)?(?:ثانوية|كلية|جامعة|ابتدائية|إعدادية))\s+(?!(?:שלי|הוא|היום|هي|جميلة|ممتعة|رائعة|مفتوحة|مغلقة|اليوم|غدا|الابتدائية|الثانوية|الإعدادية)(?!\p{L}))[\p{L}'׳-]{2,24}(?:\s+[\p{L}'׳-]{2,24}){0,2}/gu },
  // Standalone sign captions only. A bare number or ordinary prose is not a sign.
  { type: "street_sign", regex: /^(?:(?:רחוב|רח['׳]|שדרות|שד['׳])(?:\s+[\p{Script=Hebrew}'׳-]{2,24}){1,3}|(?:شارع|طريق|جادة|الشارع)(?:\s+[\p{Script=Arabic}-]{2,24}){1,3}|(?!(?:The|A|My|This|Our|Mainly) )(?:(?:[A-Z][a-z'-]+|[A-Z]{2,}) ){1,3}(?:Street|Road|Avenue|STREET|ROAD|AVENUE))$/gu },
  { type: "house_number", regex: /^(?:Building\s+(?:No\.?|Number|#)|Unit\s*(?:No\.?|#)|בניין(?: מספר)?|מספר בניין|رقم المبنى|مبنى رقم)\s*[:#]?\s*\d{1,4}[a-z]?$/giu },
  { type: "package_label", regex: /^(?:shipping (?:label|address)|delivery address|ship to|כתובת למשלוח|תווית משלוח|عنوان الشحن|ملصق الشحن|عنوان التوصيل)(?=\s*[:：]|\s*$)/giu },
  { type: "social_handle", regex: /(?<![\w.+-])@(?![.\d]+(?:\s|$))(?![\w.]*\.\.)[\w.]{2,29}\w(?!\w)/g },
];

export function findSensitiveText(text) {
  // Drop Arabic vowel marks and elongation while retaining original UTF-16 offsets.
  const offsets = [];
  let normalized = normalizeText(text).replace(/[\s\S]/g, (c, i) => {
    if (/[\u0640\u064b-\u065f\u0670]/.test(c)) return "";
    offsets.push(i);
    return c;
  });
  offsets.push(text.length);
  // A space normally continues a numeric sequence. Split only a whole line
  // of two independently formatted local phones, keeping word offsets intact.
  const pair = /^(0(?:5\d|[23489])-\d{7}) (0(?:5\d|[23489])-\d{7})$/.exec(normalized);
  if (pair && !/-(\d)\1{6}/.test(normalized)) normalized = pair[1] + "," + pair[2];
  const results = [];
  for (const { type, regex, validate } of RULES) {
    for (const match of normalized.matchAll(regex)) {
      const start = match.index;
      const end = start + match[0].length;
      if (type === "school" && schoolPhrase.test(match[0])) continue;
      if (type === "school" && /\b(?:I|We|They|You)\s*$/i.test(normalized.slice(0,start)) &&
          /^(?:enjoy|like|love|miss|start)\s+school$/i.test(match[0])) continue;
      if (type === "street_sign" && streetPhrase.test(match[0])) continue;
      if (validate) {
        const prefix = normalized.slice(Math.max(0, start - 60), start);
        const suffix = normalized.slice(end);
        if (!idLabel.test(prefix) && (currency.test(suffix) ||
            /^[%\u066a]/.test(suffix) || /^\s*[x\u00d7]\s*\d{1,6}\s*px\b/i.test(suffix) ||
            (/^[.,]\d{2}/.test(suffix) && currency.test(suffix.slice(3))))) continue;
        if (unrelated.test(prefix)) continue;
        if (/\d[ -]$/.test(prefix) || /^[ -]\d/.test(suffix)) continue;
        if (!validate(match[0], match[0].replace(/\D/g, ""), prefix)) continue;
      }
      const index = offsets[start], limit = offsets[end];
      if (results.some(f => index < f.index + f.text.length && limit > f.index)) continue;
      results.push({ type, text: text.slice(index, limit), index });
    }
  }
  return results.sort((a, b) => a.index - b.index);
}

// Never include OCR values (including school names or email domains) in reports.
export function maskText(type) {
  return ({
    street_sign: "Street name", house_number: "Building number", package_label: "Shipping label",
    phone: "Phone number", email: "Email address", id_number: "ID number",
    credit_card: "Payment card", license_plate: "License plate",
    address: "Potential location", school: "School name", social_handle: "Username",
  })[type] ?? "Sensitive text";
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
