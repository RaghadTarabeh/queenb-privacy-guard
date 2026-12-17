import test from "node:test";
import assert from "node:assert/strict";
import { findSensitiveText } from "../src/services/textRules.js";
import { locateLines } from "../src/services/ocrService.js";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("email separators preserve offsets and exclude surrounding RTL words", () => {
  const email = "first . last+demo @ school . example . org";
  for (const prefix of ["Contact", "דואר אלקטרוני", "البريد الإلكتروني"]) {
    const text = prefix+" "+email+" today";
    assert.deepEqual(findSensitiveText(text), [{type:"email",text:email,index:prefix.length+1}]);
  }
  const words = ["قبل", "mail", "@", "example", ".", "org", "بعد"].map((text,i) =>
    ({text,bbox:{x0:i*50,x1:i*50+45,y0:10,y1:40}}));
  const results = locateLines([{words,confidence:90}],{width:350,height:50});
  assert.equal(results.length,1);
  assert.equal(results[0].box.x,46/350);
  assert.equal(results[0].box.width,253/350);
  assert.equal(results[0].text,"Email address");
});

test("grouped international numbers need a prefix and plausible structure", () => {
  for (const phone of ["+1 (202) 555-0147","+44 20 7946 0182","+49 30 1234 5678"]) {
    assert.deepEqual(findSensitiveText(phone).map(f=>f.type),["phone"]);
  }
  for (const sample of ["+44 20 1111 1111","SKU +1 (202) 555-0147","12 + 45 = 57",
    "https://example.org","user_name","name at example . com","test@example org","123.45 USD",
    "ID 123456789","4111 1111 1111 1112","קוד אימות","رمز التحقق","school","street","phone"]) {
    assert.deepEqual(findSensitiveText(sample),[]);
  }
});

test("original email images and multilingual school survive worker reuse", {timeout:120000}, () => {
  const result=spawnSync(process.execPath,["test/fixtures/ocrAccuracy.js"],{
    cwd:fileURLToPath(new URL("../",import.meta.url)),timeout:110000,encoding:"utf8",
  });
  assert.equal(result.status,0,result.stderr);
});
