import { findSensitiveText, maskText } from "./src/services/textRules.js";

// Each test: [what we are testing, sample text that could appear in a photo]
const samples = [
  ["Mobile phone",              "call me 054-1234567"],
  ["Mobile, no dash",           "my number is 0521234567"],
  ["Phone with +972",           "+972-54-123-4567"],
  ["Landline",                  "home: 04-6543210"],
  ["Email",                     "write to me: noa@gmail.com"],
  ["Old license plate",         "car 12-345-67 parked outside"],
  ["New license plate",         "new car 123-45-678"],
  ["Valid ID number",           "ID 123456782"],
  ["Invalid ID (should skip)",  "ID 123456789"],
  ["Fake card (should skip)",   "card 4580 1234 5678 9010"],
  ["Valid credit card",         "card 4111 1111 1111 1111"],
  ["Address (English)",         "I live at 15 Herzl Street"],
  ["Address (Hebrew sign)",     "רחוב הרצל 15"],
  ["Address (Arabic sign)",     "شارع الجليل 4"],
  ["School (English)",          "student at Ort High School"],
  ["School (Hebrew sign)",      "תיכון אורט כרמיאל"],
  ["School (Arabic sign)",      "مدرسة الأمل"],
  ["Social username",           "follow me @noa_123"],
  ["Normal text (should skip)", "just a normal sentence"],
  ["Grades (should skip)",      "got 95 on the test, 100 points"],
];

for (const [name, text] of samples) {
  const found = findSensitiveText(text);
  const result = found.length
    ? found.map((f) => `${f.type}: ${maskText(f.type, f.text)}`).join(" | ")
    : "nothing";
  console.log(name.padEnd(27), "→", result);
}
