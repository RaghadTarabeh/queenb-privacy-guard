// Original vector illustration, generated entirely in memory. No external assets.
import sharp from "sharp";
import assert from "node:assert/strict";
import { detectPeople } from "../src/services/peopleService.js";
import { iou } from "../src/services/geometry.js";

import { artwork } from "./illustration.js";
const single = await sharp(artwork).png().toBuffer();
const reference = {face:[256,17,88,112], person:[174,9,252,673]};
const rss = () => Math.round(process.memoryUsage().rss / 1048576);
console.log("initial process RSS MiB",rss());
async function check(name,buffer,width,height,placements) {
  const timings = {};
  const start = performance.now();
  const { findings, coverage } = await detectPeople(buffer,{timings});
  assert.deepEqual(coverage,{face:"ok",person:"ok"});
  console.log(name,Math.round(performance.now()-start),"ms, RSS MiB",rss(),timings);
  for (const type of ["face","person"]) {
    const targets = placements.map(([left,top,scale]) => {
      const [x,y,w,h] = reference[type];
      return {x:(left+x*scale)/width,y:(top+y*scale)/height,width:w*scale/width,height:h*scale/height};
    });
    for (const f of findings.filter(item => item.type===type)) {
      const scores = targets.map(t => iou(f.box,t));
      const best = Math.max(0,...scores);
      if (best>0) targets.splice(scores.indexOf(best),1);
      console.log(type,"score",f.confidence.toFixed(3),"IoU",best.toFixed(3));
    }
    if (targets.length) console.log(type,"unmatched",targets.length);
  }
}
await check("single",single,600,720,[[0,0,1]]);
for (const h of [140,240]) {
  const input = await sharp(single).resize({height:h}).png().toBuffer();
  const placements = [[15,25,h/720],[240,46,h/720]];
  const image = await sharp({create:{width:640,height:540,channels:3,background:"#ece5da"}})
    .composite(placements.map(([left,top])=>({input,left,top}))).png().toBuffer();
  await check("pair "+h,image,640,540,placements);
}
const rotated = await sharp(single).rotate(270).withMetadata({orientation:6}).jpeg().toBuffer();
await check("EXIF 6",rotated,600,720,[[0,0,1]]);
