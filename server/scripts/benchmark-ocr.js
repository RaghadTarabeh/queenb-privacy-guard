// From server: node --experimental-test-module-mocks scripts/benchmark-ocr.js [rounds]
import { mock } from "node:test";
import express from "express";
import { gaps, renderGap } from "./ocrGaps.js";
import { social, originals, render } from "./ocrFixtures.js";

Object.assign(process.env,{AI_PROVIDER:"tesseract",VISION_ENABLED:"false",OPENAI_API_KEY:"",MONGO_URI:""});
const rounds=Number(process.argv[2] || 4);
if (!Number.isInteger(rounds) || rounds<1) throw Error("Invalid rounds");
let initialized=0, calls, retryMs, ocrMs;
const tess=await import("tesseract.js");
mock.module("tesseract.js",{exports:{...tess, createWorker:async (...args)=>{
  const worker=await tess.createWorker(...args);
  initialized++;
  const recognize=worker.recognize.bind(worker);
  worker.recognize=async (...input)=>{
    const retry=++calls>2, start=performance.now();
    try { return await recognize(...input); }
    finally { if (retry) retryMs+=performance.now()-start; }
  };
  return worker;
}}});
const service=new URL("../src/services/ocrService.js",import.meta.url);
const real=await import(service);
mock.module(service,{exports:{...real,ocrAnalyze:async buffer=>{
  const start=performance.now();
  try {return await real.ocrAnalyze(buffer);}
  finally {ocrMs=performance.now()-start;}
}}});
const app=express();
app.use("/api/scans",(await import("../src/routes/scanRoutes.js")).default);
const server=app.listen(0,"127.0.0.1");
await new Promise(resolve=>server.once("listening",resolve));

async function main() {
  const fixtures=[originals[0],...gaps.filter(f=>["digits-mobile","empty","signature"].includes(f.name)),
    social.find(f=>f.name==="chat")];
  const inputs=await Promise.all(fixtures.map(async f=>({
    name:f.name,image:(await (f.scenario?renderGap:render)(f)).image,
  })));
  const samples=[];
  for (let i=-1;i<rounds;i++) {
    for (const {name,image} of inputs) {
      const form=new FormData();
      form.append("image",new Blob([image],{type:"image/png"}),"fixture.png");
      calls=retryMs=ocrMs=0;
      const start=performance.now();
      const res=await fetch("http://127.0.0.1:"+server.address().port+"/api/scans",{method:"POST",body:form});
      if(!res.ok) throw Error("HTTP "+res.status);
      const report=await res.json();
      const total=performance.now()-start;
      if(i>=0) samples.push({name,total,ocrMs,retries:calls-2,retryMs,
        rssMiB:process.memoryUsage().rss/1048576,types:report.findings.map(f=>f.type)});
    }
  }
  console.log(JSON.stringify({initialized,peakMiB:process.resourceUsage().maxRSS/1024,samples}));
}
main().then(()=>process.exit(0),e=>{console.error(e.name,e.code);process.exit(1);});
