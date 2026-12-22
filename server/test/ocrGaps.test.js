import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findSensitiveText, normalizeText } from "../src/services/textRules.js";
import { locateLines } from "../src/services/ocrService.js";
import { buildReport } from "../src/services/riskService.js";

test("mixed digits preserve validation and offsets", () => {
  assert.equal(normalizeText("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹"),"01234567890123456789");
  for (const [text,type] of [
    ["رقم الهاتف ٠٥٤-١٢٣٤٥٦٧","phone"],["02 ۱۲۳۴۵۶۷","phone"],
    ["מספר פלאפון +972 (54) ١٢٣-۴۵۶۷","phone"],
    ["رقم الهوية ١٢٣٤٥٦٧٨٢","id_number"],["٤١١١ ١١١١ ١١١١ ١١١١","credit_card"],
    ["عنوان المنزل شارع السحاب ٤","address"],["رقم البيت ۱۲","address"],
    ["٢٣ بناية","address"],["١٢ رقم المنزل","address"],["المدرسة النموذجية","school"],
    ["כתובת מגורים רחוב הערפל 35","address"],["شارع עננים ٢٧","address"],
  ]) {
    const [hit]=findSensitiveText(text);
    assert.equal(hit?.type,type);
    assert.equal(text.slice(hit.index,hit.index+hit.text.length),hit.text);
  }
  for (const text of ["رقم الهوية ١٢٣٤٥٦٧٨٣","٤١١١ ١١١١ ١١١١ ١١١٢","المدرسة ممتعة",
    "مدرستي جميلة","اسم مدرستي","أنا أحب المدرسة","شارع واسع","בית ספר","رقم الهاتف","موقعي","عنوان المنزل"]) {
    assert.deepEqual(findSensitiveText(text),[]);
  }
});

const size={width:900,height:500};
function row(text,x,y,confidence=90) {
  return {confidence,words:[{text,bbox:{x0:x,y0:y,x1:x+180,y1:y+26}}]};
}
test("address order variants merge locally without merging GPS or distant regions",()=>{
  const results=locateLines([row("37 Fiction Road",20,10),row("Fiction Road 37",20,10,80),
    row("37 Fiction Road",20,110),row("49 Fiction Road",20,110),
    row("052-1234567",20,180),row("052-1234567",20,240)],size);
  assert.deepEqual(results.map(r=>r.type),["address","address","address","phone","phone"]);
  const report=buildReport({metadata:{gps:{latitude:0,longitude:0}},aiFindings:results});
  assert.equal(report.findings.filter(f=>f.type==="gps").length,1);
  assert.equal(report.findings.filter(f=>f.type==="address").length,3);
  assert.doesNotMatch(JSON.stringify(report),/Fiction|1234567/);
});

test("a distant numeric column cannot become part of a contact number",()=>{
  const hits=locateLines([{confidence:92,words:[...row("2",640,50).words,...row("054-1234567",10,50).words]}],size);
  assert.equal(hits.length,1);
  assert.equal(hits[0].type,"phone");
  assert.ok(hits[0].box.x+hits[0].box.width<.25);
});

test("synthetic OCR recovery stays localized and masked across reused workers",{timeout:120000},()=>{
  const child=spawnSync(process.execPath,["test/fixtures/gaps.js"],{
    cwd:fileURLToPath(new URL("../",import.meta.url)),encoding:"utf8",timeout:110000,
  });
  assert.equal(child.status,0,child.stderr);
});
