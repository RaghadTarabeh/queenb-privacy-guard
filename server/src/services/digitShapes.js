import sharp from "sharp";

// A fallback for isolated printed numerals, never a letter substitution table.
// Match the ink against local font glyphs. Only the synthetic reference shapes
// survive a request. Reject joined, ambiguous or low-contrast components.
function components(data, width, height, splitAt = -1) {
  const parts = [];
  let current;
  for (let x=0; x<width; x++) {
    let top=height, bottom=-1;
    for (let y=0; y<height; y++) {
      if (!data[y*width+x]) continue;
      top=Math.min(top,y);
      bottom=y;
    }
    if (bottom<0) { current=undefined; continue; }
    if (!current || x === splitAt) {
      current={left:x,top,bottom};
      parts.push(current);
    }
    current.right=x;
    current.top=Math.min(current.top,top);
    current.bottom=Math.max(current.bottom,bottom);
  }
  for (const p of parts) {
    p.w=p.right-p.left+1;
    p.h=p.bottom-p.top+1;
    p.mask=[];
    for (let j=0;j<16;j++) for (let i=0;i<12;i++) {
      const x=p.left+Math.floor((i+.5)*p.w/12);
      const y=p.top+Math.floor((j+.5)*p.h/16);
      p.mask.push(data[y*width+x]);
    }
  }
  return parts;
}

let atlas, smallAtlas, extraAtlas;
async function references(fonts=["Arial 32","Tahoma 40","Arial 48"]) {
  const samples=[];
  for (const font of fonts) {
    // Isolate each digit so bidi layout cannot reorder the atlas.
    for (const text of "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹0123456789") {
      const {data,info}=await sharp({text:{text,font,rgba:true}})
        .extractChannel("alpha").raw().toBuffer({resolveWithObject:true});
      const parts=components(data.map(v=>Number(v>=128)),info.width,info.height);
      if (parts.length===1) samples.push({...parts[0],digit:text.charCodeAt(0)&15, arabic:text.charCodeAt(0)>127});
    }
  }
  return samples;
}

const MARGIN = .035;
function classify(part, samples) {
  let bestArabic=Infinity, bestWestern=Infinity;
  const scores=Array(10).fill(Infinity);
  for (const s of samples) {
    const aspect=Math.abs(Math.log(part.w*s.h/(part.h*s.w)));
    if (aspect>.55) continue;
    let errors=0;
    for (let i=0;i<s.mask.length;i++) errors+=Number(part.mask[i]!==s.mask[i]);
    const score=errors/s.mask.length+aspect*.18;
    if (s.arabic) bestArabic=Math.min(bestArabic,score);
    else bestWestern=Math.min(bestWestern,score);
    scores[s.digit]=Math.min(scores[s.digit],score);
  }
  const best=Math.min(...scores);
  if (best>.24 || scores.filter(score=>score<best+MARGIN).length!==1) return null;
  return {similarity:1-best, digit:String(scores.indexOf(best)), arabic:bestArabic < bestWestern,
    clearArabic: bestWestern - bestArabic >= MARGIN};
}

// Consider only a cross-script tie. Both readings must independently pass
// the same distance and uniqueness tests within their respective scripts.
function tiedFive(part, samples) {
  const arabic = classify(part, samples.filter(s => s.arabic));
  if (arabic?.digit !== "5") return null;
  const western = classify(part, samples.filter(s => !s.arabic));
  return western?.digit === "0" && Math.abs(arabic.similarity - western.similarity) < MARGIN
    ? arabic : null;
}

// The height-based split can miss both spaces in a tightly set RTL mobile.
// Compare the two expected boundaries with the seven within-group gaps.
function hasRtlMobileSpacing(parts) {
  if (parts.length !== 10) return false;
  const gaps = parts.slice(1).map((part, i) => part.left - parts[i].right);
  if (!gaps.every(gap => Number.isFinite(gap) && gap > 0)) return false;
  const median = [...gaps].sort((a, b) => a - b)[4];
  const boundary = Math.min(gaps[3], gaps[6]);
  const interior = Math.max(...gaps.filter((_, i) => i !== 3 && i !== 6));
  // A one-pixel difference could just be antialiasing at the cutoff.
  return boundary >= 2 * median && interior < 2 * median && boundary - interior >= 2;
}

// A faint antialiasing bridge can merge two full-height digits in a
// column projection. A stricter mask can only remove ink, so every new
// component must belong to one original span, in the same reading order.
function splitPhonePair(parts, pixels, width, height, mid, light, range) {
  const tallest = Math.max(...parts.map(p => p.h));
  const widest = parts.reduce((a, b) => a.w > b.w ? a : b);
  const peers = parts.filter(p => p !== widest);
  if (widest.h < tallest * .6 || widest.w < 1.5 * Math.max(...peers.map(p => p.w))) return null;

  const threshold = mid + (light ? -1 : 1) * range / 8;
  const core = pixels.map(v => Number((v > threshold) !== light));
  const refined = components(core, width, height);
  if (refined.length !== 11) return null;
  for (const p of parts) {
    const children = refined.filter(c => c.left >= p.left && c.right <= p.right);
    const [a, b] = children;
    if (p !== widest) {
      // In particular a disappearing zero must not offset a second split.
      if (children.length !== 1 || a.w * 2 < p.w || a.h * 2 < p.h) return null;
      continue;
    }
    if (children.length !== 2 || Math.min(a.w, b.w) < p.w / 4 ||
        Math.min(a.h, b.h) < tallest * .45 ||
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + 1 < Math.min(a.h, b.h) / 2) return null;
  }
  // The physical RTL layout must be seven digits, a dash, then the prefix.
  const dash = refined[7];
  if (dash.w <= 2 * dash.h || dash.h >= tallest * .3) return null;
  return { refined, widest };
}

// A pair of full-size printed digits may touch at one pixel. Require a
// unique narrow connection, independent of the ID checksum or digit values.
function splitIdPair(parts, ink, width, height, samples) {
  const [wide, peer] = [...parts].sort((a,b) => b.w - a.w);
  if (wide.w < peer.w * 1.5 || wide.h < Math.max(...parts.map(p => p.h)) * .8 ||
      classify(wide, samples)) return null;
  const margin = Math.ceil(wide.w / 3);
  let cut;
  for (let x = wide.left + margin; x <= wide.right + 1 - margin; x++) {
    let links = 0;
    for (let y = wide.top; y <= wide.bottom; y++) {
      const i = y * width + x;
      if (ink[i-1] && ink[i]) links++;
    }
    if (links !== 1) continue;
    if (cut !== undefined) return null;
    cut = x;
  }
  return cut === undefined ? null : components(ink, width, height, cut);
}

export async function readDigitGroups(image, size, b, { arabicPhone=false, pixels:frame, labelType, arabicLine=false, mixedToken }={}) {
  const left=Math.max(0,b.x0-3), top=Math.max(0,b.y0-3);
  const width=Math.min(size.width,b.x1+3)-left, height=Math.min(size.height,b.y1+3)-top;
  if (width<5 || height<9 || width>800 || height>96) return null;
  let pixels;
  if(frame){
    pixels=Buffer.alloc(width*height);
    for(let y=0;y<height;y++){
      const start=(top+y)*size.width+left;
      frame.copy(pixels,y*width,start,start+width);
    }
  } else pixels=await sharp(image).extract({left,top,width,height}).grayscale().raw().toBuffer();
  let low=255, high=0;
  for (const v of pixels) {low=Math.min(low,v);high=Math.max(high,v);}
  if (high-low<60) return null;
  const mid=(high+low)/2, light=pixels[0]>mid;
  const ink=pixels.map(v=>Number((v>mid)!==light));
  let parts=components(ink,width,height);
  if (!parts.length || parts.length>24) return null;
  // A curved button edge can enter the crop before the ten digits and dash.
  // Only discard a separated, much taller stroke. Recheck the geometry after
  // trimming faint antialiasing so that a digit cannot disappear unnoticed.
  if (arabicPhone && parts.length === 12) {
    function hasBorder(p, mask, fringe = 0) {
      if (p.length !== 12) return false;
      const [edge, first] = p;
      if (edge.h <= 1.5 * Math.max(...p.slice(1).map(c => c.h))) return false;
      const gap = first.left - edge.right;
      if ((edge.w - fringe) * 3 < edge.h && gap > 2 * first.w) return true;
      // A rounded outline can flare toward the digits at the crop edges.
      // Verify a thin stroke spanning the crop and measure separation only
      // on rows occupied by the first digit.
      if (edge.h !== height || edge.w * 2 >= height) return false;
      for (let y = 0; y < height; y++) {
        let count = 0;
        for (let x = edge.left; x <= edge.right; x++) {
          if (!mask[y * width + x]) continue;
          if (++count > 3 || (y >= first.top && y <= first.bottom && first.left - x <= 2 * first.w)) return false;
        }
        if (!count) return false;
      }
      return true;
    }
    // Allow a one-pixel antialiasing fringe only on the initial reading.
    if (!hasBorder(parts, ink, 1)) return null;
    const threshold = mid + (light ? -1 : 1) * (high - low) / 16;
    const core = pixels.map(v => Number((v > threshold) !== light));
    const refined = components(core, width, height);
    if (hasBorder(refined, core)) {
      parts = refined.slice(1);
    } else {
      // A faint one-pixel rule can disappear entirely. Keep the original
      // glyphs only if every remaining component survives in its own bounds.
      if (parts[0].w !== 1 || refined.length !== parts.length - 1 ||
          !refined.every((p, i) => p.left >= parts[i+1].left && p.right <= parts[i+1].right)) return null;
      parts.shift();
    }
  }
  const original = parts;
  const split = arabicPhone && parts.length === 10
    ? splitPhonePair(parts, pixels, width, height, mid, light, high - low) : null;
  let maxH=Math.max(...parts.map(p=>p.h));
  if (maxH<8) return null;
  const dash=p=>p.w>2*p.h && p.h<maxH*.3;
  if (mixedToken && (parts.length !== 11 || !dash(parts[3]) || parts.filter(dash).length !== 1)) return null;
  // Unlabelled RTL numbers need stronger evidence than labelled lines.
  // Require a separator and a complete run of separately readable glyphs.
  if(arabicPhone && !split && (![10,11].includes(parts.length)||parts.filter(dash).length!==1))return null;
  let samples=await (atlas ??= references().catch(()=>[]));
  const joinedId = labelType === "id_number" && parts.length === 8;
  if (joinedId) {
    parts = splitIdPair(parts, ink, width, height, samples);
    if (parts?.length !== 9) return null;
  }
  if(arabicPhone){
    const small=await (smallAtlas ??= references(["Arial","Tahoma","Segoe UI"]
      .flatMap(font=>[14,20,28].map(px=>font+" "+px))).catch(()=>[]));
    samples=samples.concat(small);
    // Do not reinterpret an already readable landline as a mobile number.
    if (split && !classify(split.widest, samples)) {
      parts = split.refined;
      maxH = Math.max(...parts.map(p => p.h));
    }
    if (maxH < 8 || parts.filter(dash).length !== 1) return null;
  }
  const groups=[""];
  const labelledId = labelType === "id_number" && parts.length === 9;
  const labelledMobile = labelType === "phone" && parts.length === 10;
  let clearArabic = 0, ties = 0, expanded;
  let prev, arabic=0, similarity=1;
  for (const p of parts) {
    if (dash(p)) { prev=undefined; continue; }
    // Arabic zero is a tiny dot in a full-width cell. Keep the explicit
    // separator mandatory, but allow a full cell between dots.
    const gap = arabicPhone && prev?.h < maxH*.45 ? maxH : maxH*.8;
    if (groups.at(-1) && (!prev || p.left-prev.right>gap)) groups.push("");
    let result=classify(p,samples);
    // Font hinting changes short strokes. Only expand the references for
    // a labelled or independently corroborated token, using the same limits.
    if (!result && (labelledId || labelType === "phone" || labelType === "address" || mixedToken)) {
      extraAtlas ??= references(["Arial","Tahoma","Segoe UI","Times New Roman"]
        .flatMap(font => [24,30,36,42].map(px => font+" "+px))).catch(()=>[]);
      expanded ??= samples.concat(await extraAtlas);
      result = classify(p, expanded);
    }
    if (!result && ((!joinedId && labelledId) || labelledMobile)) {
      result = tiedFive(p, samples);
      ties++;
    } else if (result?.clearArabic) clearArabic++;
    if (!result || (arabicPhone && !result.arabic)) return null;
    similarity=Math.min(similarity,result.similarity);
    if (result.arabic) arabic++;
    const {digit}=result;
    if (mixedToken) {
      const expected = mixedToken[groups.join("").length];
      if (result.arabic ? !result.clearArabic || /\d/.test(expected) : digit !== expected) return null;
    }
    if (p.h<maxH*.45 && digit!=="0") return null;
    groups[groups.length-1]+=digit;
    prev=p;
  }
  if (mixedToken) {
    if (groups.length !== 2 || !/^05\d$/.test(groups[0]) || groups[1].length !== 7 || !arabic) return null;
  } else if(arabicPhone && (groups.length!==2 || groups[0].length!==7))return null;
  if ((arabicLine || joinedId) && (groups.length !== 1 || clearArabic !== parts.length)) return null;
  if (arabicPhone && parts !== original && !/^05\d$/.test(groups[1])) return null;
  // A tightly set RTL mobile can arrive as one group whether or not a glyph
  // was tied. Without a tie, every digit must be clearly Arabic and the
  // visual order must already end with the mobile prefix.
  if (labelledMobile && clearArabic + ties === parts.length && groups.length === 1 &&
      (ties || /05[0-9]$/.test(groups[0])) && hasRtlMobileSpacing(parts)) {
    const digits = groups[0];
    groups.splice(0, 1, digits.slice(0, 4), digits.slice(4, 7), digits.slice(7));
  }
  if (ties) {
    // Never count an inferred glyph as evidence for another. The caller
    // still checks the full labelled number (including the ID checksum).
    if (clearArabic < 8 || clearArabic + ties !== parts.length) return null;
    if (labelledId && groups.length !== 1) return null;
    // Phones have no checksum. Require a full RTL 4-3-3 layout, including
    // an independently read Arabic zero in the mobile prefix.
    if (labelledMobile && !(groups.length === 3 && groups[0].length === 4 &&
        groups[1].length === 3 && /^05\d$/.test(groups[2]))) return null;
  }
  // Restore RTL group order only for Arabic-script groups. Never reverse digits.
  return {
    similarity,
    digits: (arabic > parts.length/2 ? groups.reverse() : groups).join(""),
    // The stricter mask is for reading only. Keep the full original ink.
    bbox: { x0:left+original[0].left, x1:left+original.at(-1).right+1,
      y0:top+Math.min(...original.map(p=>p.top)), y1:top+Math.max(...original.map(p=>p.bottom))+1 },
  };
}
