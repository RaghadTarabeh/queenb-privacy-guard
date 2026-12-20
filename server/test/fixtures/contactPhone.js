import assert from "node:assert/strict";
import { development, independent, renderContact } from "../../scripts/contactFixtures.js";
import { ocrAnalyze } from "../../src/services/ocrService.js";
import { buildReport } from "../../src/services/riskService.js";

let stage="init";
async function check(f){
  stage=f.id;
  const {image,truth,icons}=await renderContact(f);
  const report=buildReport({metadata:{},aiFindings:await ocrAnalyze(image)});
  const phones=report.findings.filter(hit=>hit.type==="phone");
  assert.equal(phones.length,truth.length);
  for(const b of truth){
    const hit=phones.find(({box})=>box.x<=b.x+.001 && box.y<=b.y+.001 &&
      box.x+box.width>=b.x+b.width-.001 && box.y+box.height>=b.y+b.height-.001);
    assert.ok(hit);
    assert.equal(hit.severity,"high");
    assert.equal(hit.text,"Phone number");
    assert.ok(hit.confidence>=.4);
    assert.ok(hit.box.width<1.5*b.width);
    assert.ok(hit.box.height<3*b.height);
    for(const icon of icons)assert.ok(hit.box.x+hit.box.width<=icon.x);
    for(const value of f.values)assert.ok(!JSON.stringify(report).includes(value));
  }
}
async function main(){
  // Arabic zeros with wide spacing, a rounded border, and a bidi order label.
  for(const f of independent.filter(f=>["hold-4","hold-10","control-0"].includes(f.id)))await check(f);
  for(const f of development.filter(f=>/^red-(9|10|11|12|13|18)$|^var-(6|7)$|^negative-/.test(f.id)))await check(f);
  // Two callers share the workers. Both must retain their own small region.
  for(let i=0;i<3;i++)await Promise.all([check(development[0]),check(development[1])]);
}
main().then(()=>process.exit(0),()=>{process.stdout.write("Contact regression: "+stage,()=>process.exit(1));});
