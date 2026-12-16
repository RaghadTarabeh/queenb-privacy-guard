import { test, after } from "node:test";
import assert from "node:assert/strict";
import { findSensitiveText } from "../src/services/textRules.js";

const samples = {
  phone: ["054-1234567", "02 1234567", "+972-54-1234567", "(054) 123 4567",
    "+972 (0) 4 123 4567", "هاتف ٠٥٤ ١٢٣ ٤٥٦٧", "טלפון +972 (54) 123-4567",
    "۰۵۴۱۲۳۴۵۶۷", "03-123-4567"],
  id_number: ["123456782", "תעודת זהות: 123 456 782", "ת.ז. 123456782",
    "מספר זהות 123-456-782", "رقم الهوية ١٢٣٤٥٦٧٨٢", "بطاقة الهوية 123 456 782",
    "ID Number: 123456782", "Identity Number 123 456 782"],
  address: ["רחוב הדוגמה 15", "רח׳ דוגמה 3", "شارع المثال ٤", "15 Example Street",
    "Example Road 32", "Address: Example Avenue", "House Number: 27", "Apartment 12",
    "رقم المنزل ١٢", "מספר בית 14", "حي المثال", "כתובת: דרך הדוגמה 7"],
  school: ["Example High School", "Example Middle School", "Example Elementary School",
    "בית ספר דוגמה", "ביה״ס דוגמה", "תיכון דוגמה", "مدرسة المثال", "المدرسة النموذجية",
    "مدرسة المثال الثانوية", "Example Academy"],
  email: ["user+demo@example.org", "דואל demo @ example.org", "بريد demo@example.org"],
  credit_card: ["4111 1111 1111 1111", "4111-1111-1111-1111"],
  license_plate: ["12-345-67", "123-45-678", "plate: 12345678"],
  social_handle: ["@example_01", "تابع @example.demo"],
  none: ["I like school", "High School", "My School", "אני אוהבת בית ספר", "أحب المدرسة",
    "2025-02-14", "12/12/2026", "₪ 125.00", "Order #0541234567", "SKU: 123-45-678",
    "Product code 123456782", "000000000", "0000000000000000", "ID 123456789",
    "4111 1111 1111 1112", "abc0541234567", "test@example.3", "bad..user@example.org",
    "מספר הזמנה 0541234567", "رقم الطلب 123456782", "054123456789", "random 7654321"],
};
let tp = 0, fp = 0, fn = 0;
for (const [type, inputs] of Object.entries(samples)) {
  inputs.forEach((input, i) => test(type + " fixture " + i, () => {
    const expected = type === "none" ? [] : [type];
    const results = findSensitiveText(input);
    const actual = results.map(f => f.type);
    const hit = Number(actual.includes(type));
    tp += hit;
    fp += actual.length - hit;
    fn += expected.length - hit;
    assert.deepEqual(actual, expected);
    for (const f of results) assert.equal(input.slice(f.index, f.index + f.text.length) === f.text, true);
  }));
}
after(() => console.log({ tp, fp, fn }));
