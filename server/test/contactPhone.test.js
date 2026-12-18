import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findSensitiveText } from "../src/services/textRules.js";
import { development } from "../scripts/contactFixtures.js";

test("contact formats are recognized directly without widening phone validation", () => {
  for(const fixture of development){
    for(const value of fixture.values){
      assert.equal(findSensitiveText(value).some(hit=>hit.type==="phone"),!fixture.negative,fixture.id);
    }
  }
});

test("RTL street marker supports leading house number without accepting bare names", () => {
  for(const text of ["רחוב עננים 17","17 רחוב עננים","● רחוב עננים 17"]){
    assert.deepEqual(findSensitiveText(text).map(hit=>hit.type),["address"]);
  }
  assert.deepEqual(findSensitiveText("רחוב עננים").map(hit=>hit.type),["street_sign"]);
  for(const text of ["טל דוגמה","טל דוגמה 17","17 טל דוגמה","עיר הדוגמה","חיפה"]){
    assert.deepEqual(findSensitiveText(text),[]);
  }
});

test("local OCR locates small contact phones and masks independent repeated regions", () => {
  const child=spawnSync(process.execPath,[fileURLToPath(new URL("./fixtures/contactPhone.js",import.meta.url))],
    {encoding:"utf8",timeout:120000});
  assert.equal(child.status,0,child.stdout || child.error?.message);
});
