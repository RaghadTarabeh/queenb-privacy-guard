// Only generated images enter this benchmark. No input path or uploads accepted.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { artwork } from "./illustration.js";
import { detectPeople } from "../src/services/peopleService.js";
import { ocrAnalyze } from "../src/services/ocrService.js";
import { canvasBox, match, summarize } from "./coverage.js";

const output = new URL("../test-output/",import.meta.url);
const preview = process.argv.includes("--preview");
if (preview) await mkdir(output,{recursive:true});
const rows=[], extras=[], trials = new Map();
const rect = ([x,y,w,h],W,H) => ({x:x/W,y:y/H,width:w/W,height:h/H});
async function record(name,image,w,h,truth,found) {
  const predictions = found.map(f=>({type:f.type,box:canvasBox(f.box,w,h)}));
  const result=match(truth,predictions);
  rows.push(...result.rows);
  extras.push(...result.extra.map(f=>f.type));
  console.log(name, result.rows.map(r=>r.type+"="+r.coverage.toFixed(3)).join(" "), "extra",result.extra.length);
  // Symmetric alternatives are meaningful only for the baseline run.
  for (const margin of [0.08,0.10,0.12,0.15]) {
    const changed=found.map(f=>{
      const a=f.box, scale=f.type==="face"?(margin-0.08)/1.16:0;
      const dx=a.width*scale,dy=a.height*scale;
      const x=Math.max(0,a.x-dx),y=Math.max(0,a.y-dy);
      return {type:f.type,box:canvasBox({x,y,width:Math.min(1,a.x+a.width+dx)-x,
        height:Math.min(1,a.y+a.height+dy)-y},w,h)};
    });
    if(!trials.has(margin)) trials.set(margin,[]);
    trials.get(margin).push(...match(truth,changed).rows.filter(r=>r.type==="face"));
  }
  if(!preview) return;
  const svg=(items,style)=>items.filter(t=>t.box).map(({box:b})=>
    `<rect x="${b.x*w}" y="${b.y*h}" width="${b.width*w}" height="${b.height*h}" ${style}/>`).join("");
  const overlay=content=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${content}</svg>`);
  const base=sharp(image).rotate();
  const original=await base.png().toBuffer();
  const panels=[original];
  for(const shapes of [
    svg(truth,'fill="none" stroke="#00a060" stroke-width="3"')+svg(predictions,'fill="none" stroke="#d30077" stroke-width="2"'),
    svg(predictions,'fill="black"')]) {
    panels.push(await sharp(original).composite([{input:overlay(shapes)}]).png().toBuffer());
  }
  const {fileURLToPath}=await import("node:url");
  await sharp({create:{width:w*3,height:h,channels:3,background:"white"}})
    .composite(panels.map((input,i)=>({input,top:0,left:w*i}))).png()
    .toFile(fileURLToPath(new URL(name+".png",output)));
}

const single=await sharp(artwork).png().toBuffer();
const pair=async h=>{
  const input=await sharp(single).resize({height:h}).png().toBuffer();
  return sharp({create:{width:640,height:540,channels:3,background:"#ece5da"}})
    .composite([{input,left:15,top:25},{input,left:240,top:46}]).png().toBuffer();
};
const targets=(W,H,x,y,s,face=true)=>{
  const result=[];
  for (const [type,l,t,w,h] of [["face",256,17,88,112],["person",174,9,252,673]]) {
    if (!face && type==="face") continue;
    const left=Math.max(0,x+l*s),top=Math.max(0,y+t*s);
    result.push({type,box:rect([left,top,Math.min(W,x+(l+w)*s)-left,Math.min(H,y+(t+h)*s)-top],W,H)});
  }
  return result;
};
async function people(name,image,w,h,truth) {
  const cpu=process.cpuUsage(),start=performance.now(),timings={};
  const r=await detectPeople(image,{timings, ...(process.argv.includes("--baseline") ? {forehead:0} : {})});
  assert.deepEqual(r.coverage,{face:"ok",person:"ok"});
  const used=process.cpuUsage(cpu);
  console.log("perf",name,Math.round(performance.now()-start),Math.round((used.user+used.system)/1000),
    Math.round(process.memoryUsage().rss/1048576),Math.round(timings.face.initMs),Math.round(timings.person.initMs));
  await record(name,image,w,h,truth,r.findings);
}
await people("single",single,600,720,targets(600,720,0,0,1));
for(const h of [140,240]) await people("pair"+h,await pair(h),640,540,
  [...targets(640,540,15,25,h/720),...targets(640,540,240,46,h/720)]);
const rotated=await sharp(single).rotate(270).withMetadata({orientation:6}).jpeg().toBuffer();
await people("orientation",rotated,600,720,targets(600,720,0,0,1));
await people("partial",await sharp(single).extract({left:0,top:0,width:600,height:420}).png().toBuffer(),
  600,420,targets(600,420,0,0,1));
const back=artwork.toString().split('<g transform="translate(0 -42)">')[0]+
  '<ellipse cy="-42" rx="44" ry="56" fill="#392920"/></g></svg>';
await people("back",await sharp(Buffer.from(back)).png().toBuffer(),600,720,targets(600,720,0,0,1,false));
const small=await sharp(single).resize(200,240).png().toBuffer();
const nearby=await sharp({create:{width:440,height:280,channels:3,background:"#ece5da"}})
  .composite([0,1].map(i=>({input:small,left:10+200*i,top:20}))).png().toBuffer();
await people("nearby",nearby,440,280,[...targets(440,280,10,20,1/3),...targets(440,280,210,20,1/3)]);
// Synthetic profile, face extent x=272..340, y=17..129.
const profile=back.split('<ellipse cy="-42"')[0]+
  '<ellipse cy="-42" rx="28" ry="56" fill="#cb906d"/><path d="M320 0" fill="none"/>'+
  '<path d="M20 -57L40 -26L20 -24" fill="#cb906d"/><circle cx="16" cy="-47" r="4"/>'+
  '<path d="M-28 -32Q-39 -114 15 -96L26 -70L-10 -60L-12 -25Z" fill="#392920"/></g></svg>';
await people("profile",await sharp(Buffer.from(profile)).png().toBuffer(),600,720,
  [...targets(600,720,0,0,1,false),{type:"face",box:rect([272,17,68,112],600,720)}]);
await people("small",small,200,240,targets(200,240,0,0,1/3));
const large=await sharp(single).resize(2500,3000).png().toBuffer();
await people("large",large,2500,3000,targets(2500,3000,0,0,25/6));
const blank=await sharp({create:{width:640,height:360,channels:3,background:"white"}}).png().toBuffer();
await people("empty",blank,640,360,[]);
const object=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="white"/><rect x="70" y="95" width="220" height="180" fill="#aa7733"/><circle cx="460" cy="240" r="80" fill="red"/></svg>')).png().toBuffer();
await people("objects",object,640,360,[]);
const concurrent=await Promise.all([single,small,large].map(b=>detectPeople(b)));
console.log("concurrent",concurrent.map(r=>r.coverage.person));
if(process.argv.includes("--baseline")) for (const [margin,values] of trials)
  console.log("margin",margin,JSON.stringify(summarize(values)));
for(const [type,text] of Object.entries({phone:"054-1234567",email:"demo@example.org",id_number:"123456782",
  school:"Moonleaf School",address:"83 Cloudleaf Road",street_sign:"Nimbus Avenue",
  package_label:"Shipping Label",license_plate:"123-45-678"})) {
  const {data:input,info}=await sharp({text:{text,font:"Arial 38",rgba:true}}).png().toBuffer({resolveWithObject:true});
  const image=await sharp({create:{width:720,height:190,channels:3,background:"white"}})
    .composite([{input,left:70,top:65}]).png().toBuffer();
  await record(type,image,720,190,[{type,box:rect([70,65,info.width,info.height],720,190)}],await ocrAnalyze(image));
}
const lines = [], parts = [];
for (const [i,text] of ["15 Example","Street"].entries()) {
  const {data:input,info}=await sharp({text:{text,font:"Arial 38",rgba:true}}).png().toBuffer({resolveWithObject:true});
  const top=40+i*49;
  lines.push({input,left:70,top});
  parts.push({type:"address",box:rect([70,top,info.width,info.height],720,190)});
}
const multiline=await sharp({create:{width:720,height:190,channels:3,background:"white"}})
  .composite(lines).png().toBuffer();
await record("multiline",multiline,720,190,parts,await ocrAnalyze(multiline));
for(const type of new Set(rows.map(r=>r.type))) console.log(type,JSON.stringify(summarize(rows.filter(r=>r.type===type))));
console.log("overall",JSON.stringify(summarize(rows)),"extra",extras);
process.exit(0);
