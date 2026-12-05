// Each rule has a type (what we found) and a regex (what it looks like)
const RULES = [
  {
    type: "phone",
    regex: /05\d-?\d{7}/g,
  },
  // TODO 1: add a rule for "email"
  // TODO 2: add a rule for "license_plate"
];

export function findSensitiveText(text) {
  const results = [];
  for (const rule of RULES) {
    const matches = text.match(rule.regex) || [];
    for (const match of matches) {
      results.push({ type: rule.type, text: match });
    }
  }
  return results;
}