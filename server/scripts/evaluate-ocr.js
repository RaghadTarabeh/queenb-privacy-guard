// From server: node scripts/evaluate-ocr.js [development|holdout|social|gaps|blind] [run-name]
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { gaps, blind, renderGap } from "./ocrGaps.js";
import { mock } from "node:test";

// Optional test-only timing, including calls inside reused workers.
let calls=0, retryMs=0, initialized=0;
if (process.execArgv.includes("--experimental-test-module-mocks")) {
  const tess = await import("tesseract.js");
  mock.module("tesseract.js",{exports:{...tess,createWorker:async (...args)=>{
    const worker=await tess.createWorker(...args);
    initialized++;
    const recognize=worker.recognize.bind(worker);
    worker.recognize=async (...input)=>{
      const retry=++calls>2;
      const start=performance.now();
      try {return await recognize(...input);}
      finally {if(retry) retryMs+=performance.now()-start;}
    };
    return worker;
  }}});
}
const {ocrAnalyze}=await import("../src/services/ocrService.js");
import { canvasBox, match, summarize } from "./coverage.js";
import { development, holdout, social, render } from "./ocrFixtures.js";

const [split="development",name="current"]=process.argv.slice(2);
if (!["development","holdout","social","gaps","blind"].includes(split) || !/^[a-z0-9-]+$/i.test(name)) throw Error("Invalid evaluation arguments");
const dir="test-output/phase13/"+split+"-"+name;
const results=[];
function stats(items,type) {
  const rows=items.flatMap(i=>i.rows).filter(r=>!type||r.type===type);
  const fp=items.flatMap(i=>i.extra).filter(t=>!type||t===type).length;
  const summary=summarize(rows);
  const {hits:tp,miss:fn}=summary;
  const ratio=(x,y)=>y?+(x/y).toFixed(4):null;
  return {tp,fp,fn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn),
    ...summary,partial:rows.filter(r=>r.j!==undefined&&r.coverage<.9999).length,
    ms:items.reduce((sum,i)=>sum+i.ms,0)};
}
async function evaluate() {
  await mkdir(dir,{recursive:true});
  for (const fixture of ({development,holdout,social,gaps,blind})[split]) {
    const {image,truth,width,height}=await (fixture.scenario ? renderGap : render)(fixture);
    calls=retryMs=0;
    const start=performance.now();
    const predictions=(await ocrAnalyze(image)).map(({type,box})=>({type,box:canvasBox(box,width,height)}));
    const ms=Math.round(performance.now()-start);
    const {rows,extra}=match(truth,predictions);
    const {name,lang,format="png",unsupported}=fixture;
    results.push({name,lang,ms,scenario:fixture.scenario,retries:calls?calls-2:undefined,retryMs:calls?Math.round(retryMs):undefined,rows,extra:extra.map(f=>f.type),unsupported});
    const rect=({box:b},color)=>'<rect x="'+b.x*width+'" y="'+b.y*height+'" width="'+b.width*width+'" height="'+b.height*height+'" stroke="'+color+'" fill="none" stroke-width="2"/>';
    const svg='<svg width="'+width+'" height="'+height+'">'+truth.map(t=>rect(t,"#00ae69")).join("")+
      predictions.map(p=>rect(p,"#ff3366")).join("")+'</svg>';
    await writeFile(dir+"/"+name+"."+format,image);
    await sharp(image).composite([{input:Buffer.from(svg)}]).png().toFile(dir+"/"+name+"-boxes.png");
  }
  const scored=results.filter(i=>!i.unsupported);
  const languages={},categories={};
  for(const lang of new Set(scored.map(i=>i.lang))) languages[lang]=stats(scored.filter(i=>i.lang===lang));
  for(const type of new Set(scored.flatMap(i=>[...i.rows.map(r=>r.type),...i.extra]))) {
    categories[type]=stats(scored.filter(i=>i.rows.some(r=>r.type===type)||i.extra.includes(type)),type);
  }
  const scenarios={};
  for(const key of new Set(scored.map(i=>i.scenario).filter(Boolean))) scenarios[key]=stats(scored.filter(i=>i.scenario===key));
  const report={scenarios,initialized,total:stats(scored),languages,categories,peakMiB:process.resourceUsage().maxRSS/1024,results};
  await writeFile(dir+"/report.json",JSON.stringify(report,null,2));
  console.log(report.total);
}
evaluate().then(()=>process.exit(0),err=>{console.error(err);process.exit(1);});
