import { test } from "node:test";
import assert from "node:assert/strict";
import { metrics, match, summarize, canvasBox } from "../scripts/coverage.js";
import { associations, decode, project } from "../src/services/peopleGeometry.js";
import { createPeopleDetector, pixels } from "../src/services/peopleService.js";
import { buildReport } from "../src/services/riskService.js";

const box={x:0,y:0,width:0.5,height:0.5};
const face={type:"face",box};
test("partial overlap measures both denominators",()=>{
  const m=metrics(box,{...box,x:0.25,width:0.25});
  assert.deepEqual(m,{iou:0.5,coverage:0.5,excess:0});
  assert.deepEqual(metrics(box,{...box,width:1}),{iou:0.5,coverage:1,excess:0.5});
});
test("disjoint predictions have no privacy coverage",()=>{
  assert.deepEqual(metrics(box,{...box,x:0.5}),{iou:0,coverage:0,excess:1});
});
test("one-to-one matching includes a miss as zero",()=>{
  const {rows}=match([face,face],[face]);
  assert.deepEqual(summarize(rows),{expected:2,hits:1,miss:1,iou:1,coverage:1,excess:0,overall:0.5});
});
test("invalid, duplicate and wrong-class predictions cannot improve coverage",()=>{
  const r=match([face],[face,face,{type:"person",box},{type:"face",box:{...box,x:NaN}}]);
  assert.equal(r.extra.length,3);
  assert.equal(summarize(match([face],[]).rows).coverage,null);
  assert.throws(()=>metrics(box,{...box,width:-1}));
});
test("canvas filters metadata, preserves face and person selection and clips rounding",()=>{
  const regions=[{type:"gps"},face,{type:"landmark"},{type:"person",box}].filter(f=>f.box);
  assert.deepEqual(regions.map(f=>f.type),["face","person"]);
  assert.equal(canvasBox({x:.5,y:0,width:.5,height:1},5,5).width,.4);
  assert.equal(canvasBox({...box,x:1},5,5),null);
  assert.equal(canvasBox({x:0,y:0,width:.001,height:.001},100,100).width,.01);
});
test("portrait letterbox and forehead padding do not move the chin",()=>{
  const size={width:320,height:640};
  const a=project(160,60,80,100,size,0.08);
  const b=project(160,60,80,100,size,0.08,0.1);
  assert.equal(b.y,0);
  assert.equal(a.y+a.height,b.height);
  assert.equal(a.x,b.x);
  assert.equal(project(400,50,30,20,size),null);
});
test("RGB planar raw values and bottom/right 114 padding",()=>{
  const data=pixels({data:Buffer.from([1,22,233]),info:{width:1,height:1}},"person");
  assert.deepEqual([data[0],data[409600],data[819200],data[1],data[640]],[1,22,233,114,114]);
});
test("YOLOX rejects runner-up person and decodes grid at stride 16",()=>{
  const data=new Float32Array(8400*85);
  const j=(6400+41)*85;
  data.set([0,0,0,0,0.98,0.75,0.9],j);
  const run=()=>decode("person",{out:{dims:[1,8400,85],data}},{width:640,height:640});
  assert.equal(run().length,0);
  data[j+6]=0.5;
  const [f]=run();
  assert.ok(Math.abs(f.box.width-16/640)<1e-8);
  assert.equal(f.box.x,8/640);
});
test("two close faces contained by both bodies remain selectable",()=>{
  const items=[0.35,0.45].map(x=>({type:"face",box:{x,y:.22,width:.08,height:.09}}))
    .concat([.1,.25].map(x=>({type:"person",box:{x,y:.15,width:.6,height:.7}})));
  assert.equal(associations(items).size,0);
  const report=buildReport({metadata:{},aiFindings:items});
  assert.equal(report.findings.filter(f=>f.box).length,4);
  assert.equal(report.findings.filter(f=>f.tip.includes("permission")).length,1);
});
test("deadline leaves native work bounded and cannot report safe",async()=>{
  let release;
  const hold=new Promise(r=>{release=r;});
  const detect=createPeopleDetector(async()=>{throw Error("test");},()=>hold,10);
  const r=await detect(Buffer.alloc(0));
  assert.equal(r.coverage.face,"timeout");
  assert.notEqual(buildReport({metadata:{peopleDetection:r.coverage},aiFindings:[]}).riskLevel,"safe");
  assert.equal((await detect(Buffer.alloc(0))).coverage.person,"busy");
  release({});
});
