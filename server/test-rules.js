import { findSensitiveText } from "./src/services/textRules.js";

const samples = [
  "תתקשרי אליי 054-1234567",
  "my number is 0521234567",
  "write to me: noa@gmail.com",
  "רכב 12-345-67 חונה בחוץ",
  "סתם טקסט בלי שום דבר",
];

for (const text of samples) {
  console.log(text, "→", findSensitiveText(text));
}