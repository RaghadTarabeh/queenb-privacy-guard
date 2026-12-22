import { test } from "node:test";
import assert from "node:assert/strict";
import { findSensitiveText, maskText } from "../src/services/textRules.js";
import { locateLines } from "../src/services/ocrService.js";
import { buildReport } from "../src/services/riskService.js";
import { combinePeople, createPeopleDetector } from "../src/services/peopleService.js";
import { decode } from "../src/services/peopleGeometry.js";
import { mergeFindings } from "../src/services/aiService.js";
import { isVisionEnabled, visionAnalyze } from "../src/services/visionService.js";

const controls = {
  none: ["Date 05-12-2025", "Price: 123456782", "123456782 ₪", "123456782 USD",
    "Product ID: 123456782", "SKU #4111 1111 1111 1111", "Item code: 4111 1111 1111 1111",
    "Receipt No. 123-45-678", "Random 12-345-67", "Reference: 0541234567", "Order ID 0541234567",
    "I Enjoy School", "Welcome To School", "Back To School", "Going To School", "School Is Fun",
    "مدرسة جديدة", "בית ספר חדש", "شارع مزدحم", "רחוב שקט", "A Tall Building", "Wide Road",
    "123", "Ordinary building", "I like school", "A quiet landscape", "Blue sky"],
  school: ["Spruce High School","مدرسة القمر","בית ספר כוכבים"],
  street_sign:["Willow Road","شارع النور","רחוב הדקל"], phone:["0541234567","Phone: 054-1234567"],
  credit_card:["4111 1111 1111 1111"], id_number:["ID: 123456782"], license_plate:["12-345-67"],
  address:["85 Silver Road"], house_number:["Building No. 17"],
};
for (const [type,values] of Object.entries(controls)) {
  values.forEach((s,i)=>test("text control "+type+" "+i,()=>{
    const results=findSensitiveText(s);
    assert.deepEqual(results.map(m=>m.type),type==="none"?[]:[type]);
    for(const result of results) assert.ok(!maskText(type,result.text).includes(result.text));
  }));
}
const box={x:0.15,y:0.1,width:0.25,height:0.4};
const region=(type,x=0.15)=>({type,box:{...box,x},confidence:0.66,text:maskText(type)});
const report=(aiFindings,metadata={})=>buildReport({metadata,aiFindings});
test("severity is independent of confidence and repetition",()=>{
  for(const type of ["id_number","credit_card","passport","address"]) {
    assert.equal(report([{...region(type),confidence:0.5}]).riskLevel,"high");
  }
  assert.equal(report([region("person"),region("person",0.46)]).riskLevel,"low");
  assert.equal(report([{...region("face"),confidence:0.99}]).riskLevel,"medium");
  assert.equal(report([],{gps:{lat:0,lon:0}}).riskLevel,"high");
});
test("building text without address context vs a full address",()=>{
  assert.equal(report([region("house_number")]).riskLevel,"medium");
  assert.equal(report([region("house_number"),region("address")]).findings[0].severity,"high");
});
test("repeated addresses and schools stay selectable with one tip per category",()=>{
  const exact=[region("school"),region("school",0.5),region("address"),region("address",0.6)];
  const merged=mergeFindings(exact,[region("school"),region("street_sign",0.6)]);
  const {findings}=report(merged);
  assert.equal(findings.filter(f=>f.box).length,4);
  assert.equal(findings.filter(f=>f.tip).length,2);
  assert.ok(findings.every(f=>f.source==="image"));
});
test("OCR duplicates require both matching tokens and geometry",()=>{
  const line=(text,x0)=>({confidence:92,words:[{text,bbox:{x0,y0:10,x1:x0+100,y1:40}}]});
  const a="demo@example.org", b="other@example.org";
  const located=locateLines([line(a,10),line(a,12),line(b,15),line(a,60)],{width:300,height:100});
  assert.equal(located.length,3);
  assert.ok(!JSON.stringify(located).includes("@"));
});
test("separate overlapping people from different scales",()=>{
  const p=region("person");
  assert.deepEqual(combinePeople([p],[region("person",0.16),region("person",0.3)]),[p,region("person",0.3)]);
});
const tensor=(n,c)=>({dims:[1,n,c],data:new Float32Array(n*c)});
function mockFaces(){
  const out={};
  for (const s of [8,16,32]) {
    for (const key of ["cls","obj","bbox"]) out[key+"_"+s]=tensor((640/s)**2,key==="bbox"?4:1);
  }
  for(const i of [1608,1640]) out.cls_8.data[i]=out.obj_8.data[i]=0.9;
  return out;
}
function mockBody(){
  const out=tensor(8400,85);
  out.data.set([0,0,1,2,0.9,0.9],1608*85);
  return out;
}
test("invalid alternate class score rejects malformed output",()=>{
  const out=mockBody();
  out.data[1608*85+8]=2;
  assert.throws(()=>decode("person",{out},{width:640,height:640}));
});
test("second person pass keeps first detections on failure and warns", async()=>{
  let runs=0;
  const detect=createPeopleDetector(async type=>async()=>{
    if(type==="face") return mockFaces();
    if(++runs===2) throw Error("test failure");
    return {out:mockBody()};
  },async()=>({info:{width:640,height:640}}));
  const {findings,coverage}=await detect(Buffer.alloc(0));
  assert.deepEqual(coverage,{face:"ok",person:"failed"});
  assert.equal(findings.length,3);
  const r=report(findings,{peopleDetection:coverage});
  assert.ok(r.findings.some(f=>f.tip.includes("unavailable")));
  assert.equal(r.riskLevel,"medium");
});
test("local evaluation does not need external Vision or consent",async()=>{
  delete process.env.OPENAI_API_KEY;
  delete process.env.VISION_ENABLED;
  assert.equal(isVisionEnabled(),false);
  assert.deepEqual(await visionAnalyze(Buffer.alloc(0),false),[]);
});
