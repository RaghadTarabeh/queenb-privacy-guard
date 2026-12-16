// Frozen evaluation scenes only. Do not use these for threshold selection.
// Each synthetic standing figure occupies 110 x 320 design units.
import sharp from "sharp";
import assert from "node:assert/strict";
import { detectPeople } from "../src/services/peopleService.js";
import { match, summarize } from "./coverage.js";

const scenes = [
  ["single", [315, 28, 1.3]],
  ["group", [70,68,1], [290,48,1.2], [585,104,0.9]],
  ["background", [100,16,1.42], [560,182,0.38]],
  ["back", [221,64,1.15,"back"]],
  ["profile", [414,12,1.4,"side"]],
  ["partial", [373,235,1.1]],
  ["distant", [270,204,0.23]],
  ["mask", [468,34,1.32,"mask"]],
  ["overlap", [278,37,1.15],[372,78,1.23,"mask"]],
  ["dim", [305,42,1.24]],
  ["landscape"], ["building"], ["objects"], ["poster"],
];

function figure([x,y,s,pose],i) {
  const back = pose==="back";
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path fill="#2c3441" d="M17 144H92L98 308H63L54 186L44 308H10Z"/>
    <path fill="#222" d="M10 301H44V320H2Q0 310 10 301 M63 301H98L108 313V320H63Z"/>
    <path fill="#ad7159" d="M42 40H68V76H42Z M5 111H22V180Q8 204 0 178Z M88 111H105L110 178Q102 204 88 180Z"/>
    <path fill="${i%2?"#b5553b":"#1e6885"}" d="M43 54Q55 74 67 54L99 68L110 125L90 130V158H20V130L0 125L11 68Z"/>
    <ellipse cx="55" cy="26" rx="21" ry="26" fill="${back?"#342620":"#cb9273"}"/>
    <path fill="#342620" d="M34 26Q31 0 55 0Q81 0 75 25L67 12L43 16Z"/>
    ${back ? "" : pose==="side" ? '<path fill="#342620" d="M34 20H60V45H40Z"/><circle cx="68" cy="23" r="2"/><path fill="#cb9273" d="M73 20L80 31H71Z"/>' :
      '<ellipse fill="#fff" cx="46" cy="23" rx="5" ry="2"/><ellipse fill="#fff" cx="64" cy="23" rx="5" ry="2"/><circle cx="46" cy="23" r="2"/><circle cx="64" cy="23" r="2"/><path d="M55 23L52 32H57M48 37Q55 42 62 37" fill="none" stroke="#793d31"/>'}
    ${pose==="mask"?'<path fill="#ace6ef" d="M35 28Q55 23 75 28L67 47L55 52L43 47Z"/>':""}
  </g>`;
}
const rows=[],extras=[],times=[],rss=[];
for (const [name,...placements] of scenes) {
  const objects = {
    building:'<rect x="170" y="68" width="360" height="310" fill="#ccac8a"/><rect x="310" y="215" width="80" height="163" fill="#654332"/>',
    objects:'<rect x="210" y="168" width="26" height="170" fill="#594736"/><circle cx="223" cy="130" r="71" fill="#247743"/><rect x="460" y="238" width="120" height="115" fill="#b39157"/>',
    poster:'<rect x="270" y="45" width="240" height="330" fill="white"/>'+figure([335,55,0.95],0),
  };
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="480">
    <rect width="800" height="480" fill="#cbe0ef"/><path fill="#819e75" d="M0 244L170 92L390 251L591 139L800 260V480H0Z"/>
    <rect y="342" width="800" height="138" fill="#bdb7ad"/>
    ${objects[name]||""}${placements.map(figure).join("")}
  </svg>`;
  const image=await sharp(Buffer.from(svg)).modulate({brightness:name==="dim"?0.48:1}).png().toBuffer();
  const truth=placements.flatMap(([x,y,s,pose])=>{
    const box=(l,t,w,h)=>({x:(x+l*s)/800,y:(y+t*s)/480,width:w*s/800,height:Math.min(h*s,480-y-t*s)/480});
    return [{type:"person",box:box(0,0,110,320)},...pose==="back"?[]:
      [{type:"face",box:box(34,0,pose==="side"?46:42,52)}]];
  });
  const start=performance.now();
  const {findings,coverage}=await detectPeople(image,{multiScale:!process.argv.includes("--single-scale")});
  assert.deepEqual(coverage,{face:"ok",person:"ok"});
  times.push(performance.now()-start);
  rss.push(process.memoryUsage().rss/1048576);
  // A printed figure is a confusion probe. Report it separately from live-subject metrics.
  if (name==="poster") { console.log(name,findings.map(f=>f.type)); continue; }
  const result=match(truth,findings);
  console.log(name,result.rows.map(r=>r.type+"="+r.coverage.toFixed(2)),result.extra.map(f=>f.type));
  rows.push(...result.rows);
  extras.push(...result.extra);
}
for (const type of ["face","person"]) {
  const metrics=summarize(rows.filter(r=>r.type===type));
  console.log(type,JSON.stringify({...metrics,fp:extras.filter(f=>f.type===type).length}));
}
console.log("cold ms, warm mean ms, highest sampled RSS MiB", Math.round(times[0]),
  Math.round(times.slice(1).reduce((a,b)=>a+b)/(times.length-1)),Math.round(Math.max(...rss)));
