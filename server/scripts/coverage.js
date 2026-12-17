import { iou } from "../src/services/geometry.js";

export function valid(b) {
  return b && [b.x,b.y,b.width,b.height].every(Number.isFinite) &&
    b.x >= 0 && b.y >= 0 && b.width > 0 && b.height > 0 &&
    b.x+b.width <= 1+1e-12 && b.y+b.height <= 1+1e-12;
}

// Mirror the canvas's independent rounding and clipping.
export function canvasBox(b,w,h) {
  if (!valid(b) || !(w>0 && h>0)) return null;
  const x=Math.round(b.x*w), y=Math.round(b.y*h);
  if (x>=w || y>=h) return null;
  return {x:x/w,y:y/h,width:Math.min(w-x,Math.max(1,Math.round(b.width*w)))/w,
    height:Math.min(h-y,Math.max(1,Math.round(b.height*h)))/h};
}

export function metrics(a,b) {
  if (!valid(a) || !valid(b)) throw Error("Invalid region");
  const intersection = Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)) *
    Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
  return {iou:iou(a,b),coverage:Math.min(1,intersection/(a.width*a.height)),
    excess:Math.max(0,1-intersection/(b.width*b.height))};
}

// Maximum-cardinality assignment with higher-IoU candidates attempted first.
// Each truth and prediction may be used once per image.
export function match(truth,predictions) {
  const links = truth.map(t => predictions.flatMap((p,j) => {
    if (!valid(p.box) || p.type!==t.type) return [];
    const m=metrics(t.box,p.box);
    return m.iou>=0.5 ? [{j,...m}] : [];
  }).sort((a,b)=>b.iou-a.iou));
  const owners=new Map();
  function claim(i,seen) {
    for (const edge of links[i]) {
      if (seen.has(edge.j)) continue;
      seen.add(edge.j);
      if (!owners.has(edge.j) || claim(owners.get(edge.j).i,seen)) {
        owners.set(edge.j,{i,edge});
        return true;
      }
    }
    return false;
  }
  truth.forEach((_,i)=>claim(i,new Set()));
  const rows=truth.map(t=>({type:t.type,coverage:0}));
  for (const {i,edge} of owners.values()) Object.assign(rows[i],edge);
  return {rows, extra:predictions.filter((_,j)=>!owners.has(j))};
}

export function summarize(rows) {
  const hits=rows.filter(r=>r.j!==undefined);
  const mean=(items,k)=>items.length ? +(items.reduce((s,r)=>s+r[k],0)/items.length).toFixed(4) : null;
  return {expected:rows.length,hits:hits.length,miss:rows.length-hits.length,
    iou:mean(hits,"iou"),coverage:mean(hits,"coverage"),excess:mean(hits,"excess"),
    overall:mean(rows,"coverage")};
}
