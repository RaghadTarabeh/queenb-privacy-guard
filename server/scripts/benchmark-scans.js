// From server: node --experimental-test-module-mocks scripts/benchmark-scans.js [warm runs]
// No dotenv, server entry point, database, external AI, file inputs or image output.
import { mock } from "node:test";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import express from "express";
import sharp from "sharp";
import { writeBarcode, prepareZXingModule } from "zxing-wasm/writer";
import { artwork } from "./illustration.js";

const runs = Number(process.argv[2] ?? 3);
if (!Number.isInteger(runs) || runs < 1) throw Error("Expected a positive run count");
Object.assign(process.env, { AI_PROVIDER:"tesseract", VISION_ENABLED:"false", OPENAI_API_KEY:"", MONGO_URI:"" });
const require = createRequire(import.meta.url);
prepareZXingModule({ overrides: {
  wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")),
}});
const now = () => performance.now();
const service = name => new URL("../src/services/" + name + ".js", import.meta.url);
let sample, ocrStart, barcodeStart;
const delay = monitorEventLoopDelay({ resolution: 10 });
function add(key, duration) {
  if (sample) sample[key] = (sample[key] ?? 0) + duration;
}
function timed(key, fn) {
  return async (...args) => {
    const start = now();
    if (key === "ocr") ocrStart = start;
    if (key === "exif" && sample) sample.validation = start-sample.arrival;
    if (key === "codes") barcodeStart = start;
    if ((key === "init" || key === "en") && sample) sample.ocrPrep ??= start - ocrStart;
    try { return await fn(...args); } finally { add(key, now() - start); }
  };
}
function sync(key, fn) {
  return (...args) => {
    const start = now();
    try { return fn(...args); } finally { add(key, now() - start); }
  };
}
async function instrument(name, replacements) {
  const real = await import(name);
  mock.module(name, { exports: { ...real, ...replacements(real) } });
}
await instrument("tesseract.js", t => ({
  createWorker: timed("init", async (...args) => {
    const worker = await t.createWorker(...args);
    worker.recognize = timed(args[0] === "eng" ? "en" : "mixed", worker.recognize.bind(worker));
    return worker;
  }),
}));
await instrument(service("textRules"), t => ({ findSensitiveText: sync("rules", t.findSensitiveText) }));
await instrument(service("barcodeReader"), t => ({
  readBarcodes: async (...args) => {
    if (sample && !sample.reader) sample.codePrep = now()-barcodeStart;
    return timed("reader",t.readBarcodes)(...args);
  },
}));
for (const [name, fn, key] of [
  ["metadataService","readMetadata","exif"], ["ocrService","ocrAnalyze","ocr"],
  ["barcodeService","barcodeAnalyze","codes"], ["riskService","buildReport","risk"],
]) {
  await instrument(service(name), t => ({ [fn]: (key === "risk" ? sync : timed)(key,t[fn]) }));
}
await instrument(service("peopleService"), t => ({
  detectPeople: async buffer => {
    const timings = {};
    const start = now();
    const result = await t.detectPeople(buffer, { timings });
    let prep = now()-start;
    for (const [type, { initMs, runMs }] of Object.entries(timings)) {
      add(type,runMs);
      add(type+"Init",initMs);
      prep -= initMs + runMs;
    }
    add("peoplePrep",prep);
    return result;
  },
}));
const routes = (await import("../src/routes/scanRoutes.js")).default;
const app = express();
app.use("/api/scans", (req,res,next) => {
  const start = now();
  req.once("end", () => add("receive",now()-start));
  if (sample) sample.arrival = start;
  res.once("finish", () => add("server",now()-start));
  next();
}, routes);
app.use((err,req,res,next) => res.status(500).json({}));
const server = app.listen(0,"127.0.0.1");
await new Promise(resolve => server.once("listening",resolve));

async function scan(image) {
  const form = new FormData();
  form.append("image",new Blob([image], { type:"image/png" }),"fixture.png");
  const start = now();
  const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/scans", {method:"POST",body:form});
  if (!res.ok) throw Error("Scan status " + res.status);
  const report = await res.json();
  add("total",now()-start);
  return report;
}
async function scene(width,height,lines=[],size=32,layers=[]) {
  for (const [i,text] of lines.entries()) {
    const input = await sharp({text:{text,font:"Arial "+size,rgba:true}}).png().toBuffer();
    layers.push({ input,left:24,top:24+i*(size+25) });
  }
  return sharp({create:{width,height,channels:3,background:"white"}}).composite(layers)
    .withExif({IFD0:{Make:"Synthetic"}}).png().toBuffer();
}
async function code(format,text,angle,scale) {
  const {image} = await writeBarcode(text,{format,scale});
  return sharp(Buffer.from(await image.arrayBuffer())).rotate(angle,{background:"white"}).png().toBuffer();
}
const fields = ["demo@example.org","83 Cloudleaf Road"];
const fixtures = [
  ["small",["email"],()=>scene(420,120,[fields[0]],13)],
  ["720p",["email","address"],()=>scene(1280,720,fields)],
  ["1080p",["email","address"],()=>scene(1920,1080,fields,46)],
  ["phone",["email","address"],()=>scene(4032,3024,fields,88)],
  ["blank",[],()=>sharp({create:{width:640,height:480,channels:3,background:"white"}}).png().toBuffer()],
  ["languages",["school","street_sign","email"],()=>scene(840,400,["בית ספר עננים","شارع الغيوم",fields[0]],38)],
  ["figure",["face","person"],()=>sharp(artwork).png().toBuffer()],
  ["codes",["qr_code","barcode"],async()=>scene(800,420,[],32,[
    {input:await code("QRCode","https://example.org",15,3),left:25,top:40},
    {input:await code("Code128","DEMO",-15,3),left:250,top:130},
  ])],
];
function signature({findings,riskLevel,metadata}) {
  const boxes = findings.map(f=>[f.type,f.severity,f.box]);
  return [riskLevel,metadata.peopleDetection,boxes,createHash("sha256").update(JSON.stringify(findings)).digest("hex").slice(0,16)];
}
function stats(rows) {
  return Object.fromEntries(Object.keys(rows[0]).map(key=>{
    const v=rows.map(r=>r[key]).sort((a,b)=>a-b);
    const n=v.length;
    const values=[v[0],(v[Math.floor((n-1)/2)]+v[Math.floor(n/2)])/2,v[n-1]];
    if(n>=20) values.push(v[Math.ceil(n*.95)-1]);
    return [key,values.map(x=>Number(x.toFixed(2)))];
  }));
}
async function run() {
  for(const [name,expected,make] of fixtures) {
    const image=await make();
    const rows=[], outcomes=new Set();
    for(let i=name==="small"?-1:0;i<runs;i++) {
      delay.reset();
      sample={init:0};
      const result=await scan(image);
      sample.loopMax=delay.max/1e6;
      delete sample.arrival;
      const signatureKey=JSON.stringify(signature(result));
      if(!outcomes.has(signatureKey)) {
        const remaining=[...expected,...(name==="blank"||name==="figure"?[]:["device"])];
        let tp=0;
        for(const f of result.findings) {
          const j=remaining.indexOf(f.type);
          if(j>=0){ remaining.splice(j,1);tp++; }
        }
        console.log(name,"TP FP FN",tp,result.findings.length-tp,remaining.length,signatureKey);
        outcomes.add(signatureKey);
      }
      sample.rss=process.memoryUsage().rss/1048576;
      if(i<0) console.log("cold",JSON.stringify(stats([sample])));
      else rows.push(sample);
      sample=null;
    }
    console.log(name,JSON.stringify(stats(rows)));
  }
  const pair=[await fixtures[0][2](),await fixtures[4][2]()];
  const rows=[];
  for(let i=0;i<runs;i++){
    const start=now();
    const reports=await Promise.all(pair.map(scan));
    if(!reports[0].findings.some(f=>f.type==="email")||reports[1].findings.some(f=>f.type==="email")) throw Error("Isolation failure");
    rows.push({pair:now()-start});
    console.log("coverage",reports.map(r=>r.metadata.peopleDetection));
  }
  console.log("concurrent",JSON.stringify(stats(rows)),"peak MiB",process.resourceUsage().maxRSS/1024);
}
delay.enable();
run().then(()=>process.exit(0),e=>{console.error(e.name,e.code || "benchmark failed");process.exit(1);});
