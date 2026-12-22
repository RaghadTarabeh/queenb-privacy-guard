import { iou } from "./geometry.js";

export const side = 640;

// Image is placed at (0,0). Discard right/bottom letterbox margins before padding.
export function project(cx, cy, w, h, size, padding = 0, forehead = 0) {
  const { width, height } = size;
  if (![cx,cy,w,h,width,height,padding,forehead].every(Number.isFinite) ||
      Math.min(w,h,width,height) <= 0 || padding < 0 || forehead < 0) return null;
  if (cx+w/2 <= 0 || cy+h/2 <= 0 || cx-w/2 >= width || cy-h/2 >= height) return null;
  const x = Math.max(0, (cx - w*(0.5+padding))/width);
  const y = Math.max(0, (cy - h*(0.5+padding+forehead))/height);
  const right = Math.min(1, (cx + w*(0.5+padding))/width);
  const bottom = Math.min(1, (cy + h*(0.5+padding))/height);
  return right > x && bottom > y ? { x, y, width: right-x, height: bottom-y } : null;
}

function tensor(output, rows, cols) {
  if (output?.dims?.join(",") !== [1, rows, cols].join(",") ||
      !(output.data instanceof Float32Array) || output.data.length !== rows*cols ||
      !output.data.every(Number.isFinite)) throw Error("Invalid inference output");
  return output.data;
}

export function decode(type, outputs, size, padding = 0.08, forehead = 0) {
  const face = type === "face";
  const predictions = face ? null : tensor(Object.values(outputs)[0], 8400, 85);
  const candidates = [];
  let offset = 0;
  for (const stride of [8,16,32]) {
    const cells = side / stride, count = cells*cells;
    const boxes = face ? tensor(outputs["bbox_"+stride], count, 4) : predictions;
    const cls = face && tensor(outputs["cls_"+stride], count, 1);
    const obj = face && tensor(outputs["obj_"+stride], count, 1);
    for (let i=0; i<count; i++) {
      const j = face ? i*4 : (offset+i)*85;
      const p = face ? cls[i] : boxes[j+5]; // COCO class zero only
      const q = face ? obj[i] : boxes[j+4];
      if (p < 0 || p > 1 || q < 0 || q > 1) throw Error("Invalid model score");
      const confidence = face ? Math.sqrt(p*q) : p*q;
      if (confidence < (face ? 0.65 : 0.4)) continue;
      // OpenCV Zoo assigns each anchor to its highest-scoring class before NMS.
      if (!face) {
        const others = boxes.subarray(j+6,j+85);
        if (others.some(score => score < 0 || score > 1)) throw Error("Invalid class probability");
        if (others.some(score => score > p)) continue;
      }
      const cx = (i%cells + boxes[j])*stride;
      const cy = (Math.floor(i/cells) + boxes[j+1])*stride;
      const w = Math.exp(boxes[j+2])*stride, h = Math.exp(boxes[j+3])*stride;
      if (!Number.isFinite(w+h+cx+cy) || w*h === 0) throw Error("Invalid model box");
      const raw = project(cx,cy,w,h,size);
      if (raw) candidates.push({ raw, confidence, box: face ? project(cx,cy,w,h,size,padding,forehead) : raw });
    }
    offset += count;
  }
  // Suppress duplicates within a class before expanding face regions.
  const kept = [];
  for (const c of candidates.sort((a,b) => b.confidence-a.confidence)) {
    if (!kept.some(k => iou(k.raw,c.raw) > (face ? 0.45 : 0.6))) kept.push(c);
  }
  return kept.map(({box, confidence}) => ({
    type, box, confidence, text: face ? "Visible face" : "Visible person",
  }));
}

// For advice only, never delete or join selectable regions. Require a unique
// candidate in both directions and strong containment in the upper body.
export function associations(findings) {
  const people = findings.filter(f => f.type === "person" && f.box);
  const pairs = new Map();
  for (const face of findings.filter(f => f.type === "face" && f.box)) {
    const a = face.box;
    const matches = people.filter(({box:b}) => {
      const w = Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x));
      const h = Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
      const relativeY = (a.y+a.height/2-b.y)/b.height;
      return w*h >= 0.85*a.width*a.height && a.height < b.height*0.6 &&
        relativeY >= 0 && relativeY <= 0.45;
    });
    if (matches.length === 1) pairs.set(face,matches[0]);
  }
  const unique = new Set();
  for (const person of pairs.values()) {
    if ([...pairs.values()].filter(p => p === person).length === 1) unique.add(person);
  }
  return unique;
}
