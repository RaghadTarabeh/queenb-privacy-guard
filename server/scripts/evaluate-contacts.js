// From server: node --experimental-test-module-mocks scripts/evaluate-contacts.js development run-name
import { mock } from "node:test";
import { mkdir,writeFile } from "node:fs/promises";
import sharp from "sharp";
import express from "express";
import { development,independent,renderContact } from "./contactFixtures.js";
import { findSensitiveText,normalizeText } from "../src/services/textRules.js";
import { buildReport } from "../src/services/riskService.js";
import { iou } from "../src/services/geometry.js";
import assert from "node:assert/strict";
Object.assign(process.env,{AI_PROVIDER:"tesseract",VISION_ENABLED:"false",OPENAI_API_KEY:"",MONGO_URI:""});
const [split,name]=process.argv.slice(2);
if(!["development","independent","perf"].includes(split)||!/^[\w-]+$/.test(name))throw Error("Invalid arguments");
const dir="test-output/contacts/"+split+"-"+name;
let calls,ocrMs,values;
const tess=await import("tesseract.js");
mock.module("tesseract.js",{exports:{...tess,createWorker:async (...args)=>{
  const worker=await tess.createWorker(...args);
  const read=worker.recognize.bind(worker);
  worker.recognize=async (...input)=>{
    const stat={lang:args[0]==="eng"?"en":"mixed"};calls.push(stat);
    const start=performance.now();
    const result=await read(...input);
    stat.ms=Math.round(performance.now()-start);
    const digits=t=>normalizeText(t).replace(/\D/g,"");
    const lines=(result.data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines));
    stat.lines=lines.filter(l=>digits(l.text).length>=3).map(l=>({
      n:digits(l.text).length,confidence:Math.round(l.confidence),hyphen:l.text.includes("-"),
      exact:values.some(v=>digits(l.text).includes(digits(v))),phone:findSensitiveText(l.text).some(m=>m.type==="phone")}));
    return result;
  };
  return worker;
}}});
const url=new URL("../src/services/ocrService.js",import.meta.url);
const real=await import(url);
async function ocrAnalyze(image) {
  const start=performance.now();
  const result=await real.ocrAnalyze(image);
  ocrMs=Math.round(performance.now()-start);
  return result;
}
mock.module(url,{exports:{...real,ocrAnalyze}});
function overlap(a,b){
  return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*
    Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
}
async function main(){
  await mkdir(dir,{recursive:true});
  let server;
  let fixtures=split==="independent"?independent:development;
  if(split==="perf"){
    const app=express();
    app.use("/api/scans",(await import("../src/routes/scanRoutes.js")).default);
    server=app.listen(0,"127.0.0.1");
    await new Promise(r=>server.once("listening",r));
    const sample=[0,2,4,8,18,19,37,43].map(i=>development[i]);
    fixtures=[sample[0],...sample,...sample,...sample];
  }
  const results=[];
  for(const f of fixtures){
    const {image,truth,icons,width,height}=await renderContact(f);
    calls=[];values=f.values;
    const start=performance.now();
    let report;
    if(server){
      const form=new FormData();
      form.append("image",new Blob([image],{type:"image/"+f.format}),"synthetic."+f.format);
      const res=await fetch("http://127.0.0.1:"+server.address().port+"/api/scans",{method:"POST",body:form});
      assert.equal(res.status,200);report=await res.json();
    }else report=buildReport({metadata:{},aiFindings:await ocrAnalyze(image)});
    const ms=Math.round(performance.now()-start);
    const phones=report.findings.filter(h=>h.type==="phone");
    for(const h of phones){
      assert.equal(h.severity,"high");assert.equal(h.text,"Phone number");
      assert.ok(h.box.x>=0&&h.box.y>=0&&h.box.x+h.box.width<=1.001&&h.box.y+h.box.height<=1.001);
    }
    for(const v of values)if(!f.negative)assert.ok(!JSON.stringify(report).includes(v));
    const available=phones.slice();
    const rows=truth.map(b=>{
      const best=available.sort((a,c)=>iou(c.box,b)-iou(a.box,b))[0];
      if(!best||iou(best.box,b)<.05)return {coverage:0};
      available.shift();
      return {coverage:overlap(best.box,b)/(b.width*b.height),iou:iou(best.box,b),
        icon:icons.some(ic=>overlap(ic,best.box)>0),box:best.box};
    });
    const {values:omit,...meta}=f;
    results.push({...meta,rows,fp:available.length,ms,ocrMs,calls,
      direct:values.map(v=>findSensitiveText(v).some(m=>m.type==="phone")),
      location:report.findings.filter(h=>["address","street_sign"].includes(h.type)).map(h=>h.type)});
    if(!server){
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'">'+
        phones.map(({box:b})=>'<rect x="'+b.x*width+'" y="'+b.y*height+'" width="'+b.width*width+'" height="'+b.height*height+'" fill="#10b981" fill-opacity=".25" stroke="#088462"/>').join("")+'</svg>';
      await sharp(image).composite([{input:Buffer.from(svg)}]).png().toFile(dir+"/"+f.id+".png");
    }
  }
  if(server)results.shift();
  await writeFile(dir+"/report.json",JSON.stringify({peak:process.resourceUsage().maxRSS/1024,results},null,2));
  console.log(split,results.length);
}
main().then(()=>process.exit(0),e=>{console.error(e.name,e.code,e.stack.split("\n").find(l=>l.includes("evaluate-contacts.js")));process.exit(1);});
