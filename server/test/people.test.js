import { test, mock } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import sharp from "sharp";
import { associations, decode, project } from "../src/services/peopleGeometry.js";
import { createPeopleDetector, preparePeopleImage } from "../src/services/peopleService.js";
import { buildReport } from "../src/services/riskService.js";

globalThis.fetch = () => { throw Error("External access prohibited"); };
const size = {width:640,height:320};
const input = Buffer.alloc(0);
const prepare = async () => ({ info:size });
function tensor(rows,cols) {
  return {dims:[1,rows,cols],data:new Float32Array(rows*cols)};
}
function faces(...columns) {
  const output = {};
  for (const stride of [8,16,32]) {
    for (const key of ["cls","obj","bbox"]) output[key+"_"+stride] = tensor((640/stride)**2,key==="bbox"?4:1);
  }
  for (const column of columns) {
    const i = 8*80+column;
    output.cls_8.data[i] = 0.81;
    output.obj_8.data[i] = 1;
    output.bbox_8.data.set([0,0,Math.log(6),Math.log(6)],4*i);
  }
  return output;
}
function bodies(active = true) {
  const output = tensor(8400,85);
  if (active) output.data.set([0,0,Math.log(14),Math.log(30),0.9,0.8],(18*80+15)*85);
  return {output};
}
const report = (aiFindings,peopleDetection) => buildReport({ aiFindings,metadata:{peopleDetection} });
test("one YuNet face and raw confidence", () => {
  const [f] = decode("face",faces(15),size,0);
  assert.equal(f.type,"face");
  assert.ok(Math.abs(f.confidence-0.9)<1e-6);
  assert.ok(Math.abs(f.box.x-96/640)<1e-6);
  assert.ok(Math.abs(f.box.y-40/320)<1e-6);
});
test("NMS suppresses a duplicate but preserves nearby faces", () => {
  assert.equal(decode("face",faces(15,16,20),size).length,2);
});
test("person only uses COCO class 0 and objectness", () => {
  const [f] = decode("person",bodies(),size);
  assert.equal(f.type,"person");
  assert.ok(Math.abs(f.confidence-0.72)<1e-6);
  const other = bodies(false);
  other.output.data.set([1,0,1],4);
  assert.deepEqual(decode("person",other,size),[]);
});
test("aspect-ratio mapping excludes letterbox padding", () => {
  assert.deepEqual(project(320,160,320,160,size),{x:0.25,y:0.25,width:0.5,height:0.5});
  assert.equal(project(310,500,50,50,size),null);
});
test("clip partial face and custom padding on all edges", () => {
  assert.deepEqual(project(0,0,128,64,size,0.25),{x:0,y:0,width:0.15,height:0.15});
  const b = project(630,315,80,80,size,0.1);
  assert.equal(b.x+b.width,1);
  assert.equal(b.y+b.height,1);
  assert.equal(project(0,0,-1,12,size),null);
});
test("EXIF rotation precedes shared in-memory RGB resize", async () => {
  const jpeg = await sharp({create:{width:40,height:80,channels:3,background:"red"}})
    .withMetadata({orientation:6}).jpeg().toBuffer();
  const {info,data} = await preparePeopleImage(jpeg);
  assert.deepEqual([info.width,info.height,info.channels],[640,320,3]);
  assert.ok(data[0]>240);
});
test("unambiguous pair, independent blur selections and one consent tip", () => {
  const items = [...decode("face",faces(15),size),...decode("person",bodies(),size)];
  assert.equal(associations(items).size,1);
  const r = report(items);
  assert.equal(r.riskLevel,"medium");
  assert.equal(r.findings.filter(f=>f.box).length,2);
  assert.equal(r.findings.filter(f=>f.tip.includes("comfortable")).length,1);
  for (const f of r.findings) {
    assert.equal(f.source,"image");
    assert.deepEqual(Object.keys(f).sort(),["box","confidence","label","severity","source","text","tip","type"]);
  }
});
test("ambiguous nearby bodies or two faces stay unpaired", () => {
  const f = decode("face",faces(15),size)[0], p = decode("person",bodies(),size)[0];
  assert.equal(associations([f,p,{...p}]).size,0);
  assert.equal(associations([f,{...f},p]).size,0);
  assert.equal(associations([{...f,box:{...f.box,y:0.6}},p]).size,0);
});
test("multiple people: single reminder, separate boxes", () => {
  const r = report(decode("face",faces(12,28),size));
  assert.equal(r.findings.filter(f=>f.tip.includes("permission")).length,1);
  assert.equal(r.findings.length,2);
});
test("missing models are distinct from a successful empty result", async () => {
  const missing = createPeopleDetector(async()=>{throw Object.assign(Error(),{code:"ENOENT"});},prepare);
  const result = await missing(input);
  assert.equal(result.coverage.face,"missing");
  const incomplete = report([],result.coverage);
  assert.notEqual(incomplete.riskLevel,"safe");
  assert.equal(incomplete.findings[0].box,undefined);
  const empty = createPeopleDetector(async type=>async()=>type==="face"?faces():bodies(false),prepare);
  const success = await empty(input);
  assert.equal(report([],success.coverage).riskLevel,"safe");
});
test("initialization error leaves the second model usable", async () => {
  const detector = createPeopleDetector(async type=>{
    if(type==="face") throw Error("init");
    return async()=>bodies();
  },prepare);
  const result = await detector(input);
  assert.equal(result.coverage.face,"failed");
  assert.equal(result.findings[0].type,"person");
});
test("invalid shape, nonfinite scores and invalid images fail closed", async () => {
  const bad = faces(2);
  bad.cls_8.data[0] = NaN;
  const detector = createPeopleDetector(async type=>async()=>type==="face"?bad:{},prepare);
  assert.deepEqual((await detector(input)).coverage,{face:"failed",person:"failed"});
  assert.equal((await createPeopleDetector()(input)).coverage.face,"invalid_image");
});
test("bounded concurrency and cached sessions", async () => {
  const load = mock.fn(async type=>async()=>type==="face"?faces():bodies(false));
  const detector = createPeopleDetector(load,prepare);
  const first = detector(input);
  assert.equal((await detector(input)).coverage.person,"busy");
  await first;
  await detector(input);
  assert.equal(load.mock.callCount(),2);
});
test("in-memory scan without Node filesystem write or network permission", () => {
  // This restricts JS APIs, not native code inside addons.
  const child = spawnSync(process.execPath, [
    "--permission", "--allow-fs-read=*", "--allow-addons", "--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import sharp from "sharp";
      import {createPeopleDetector} from "./src/services/peopleService.js";
      assert.equal(process.permission.has("fs.write"),false);
      assert.equal(process.permission.has("net"),false);
      const image = await sharp({create:{width:60,height:50,channels:3,background:"white"}}).png().toBuffer();
      const load = async type => async () => {
        const tensor = ${tensor.toString()};
        const faces = ${faces.toString()};
        const bodies = ${bodies.toString()};
        return type==="face" ? faces(15) : bodies();
      };
      const result = await createPeopleDetector(load)(image);
      assert.equal(result.findings.length,2);
    `], {cwd:fileURLToPath(new URL("../",import.meta.url)),timeout:20000});
  assert.equal(child.status,0);
});
test("detector failure preserves local OCR, barcode, metadata and existing high risk", async () => {
  process.env.AI_PROVIDER = "tesseract";
  const stub = (name,exports) => mock.module(new URL("../src/services/"+name+".js",import.meta.url),{exports});
  stub("ocrService",{ocrAnalyze:async()=>[{type:"phone"}]});
  stub("barcodeService",{barcodeAnalyze:async()=>[{type:"barcode"}]});
  stub("visionService",{visionAnalyze:async()=>[]});
  stub("peopleService",{detectPeople:async()=>{throw Error("unavailable");}});
  const { analyzeImage } = await import("../src/services/aiService.js");
  const coverage = {};
  const aiFindings = await analyzeImage(input,"image/png",false,coverage);
  const r = buildReport({metadata:{device:"fixture",peopleDetection:coverage},aiFindings});
  assert.deepEqual(r.findings.map(f=>f.type),["device","barcode","phone"]);
  assert.equal(r.riskLevel,"high");
  assert.equal(coverage.face,"failed");
});
