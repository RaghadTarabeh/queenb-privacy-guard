import sharp from "sharp";

// When both readers saw only whitespace or a clock, look for short bands
// of repeated horizontal intensity changes. Ignore broad fills and rules.
export async function textBands(image) {
  const {data,info:{width,height}} = await sharp(image).grayscale().raw().toBuffer({resolveWithObject:true});
  const bands = [];
  let band;
  for (let y=0; y<height; y++) {
    let edges=0, first=width, last=0;
    for (let x=1, i=y*width+1; x<width; x++,i++) {
      if (Math.abs(data[i]-data[i-1]) < 28) continue;
      if (++edges===2) first=x;
      last=x;
    }
    if (edges<9) continue;
    if (!band || y-band.end>3) {
      band={start:y,left:width,right:0,score:0};
      bands.push(band);
    }
    band.left=Math.min(band.left,first);
    band.right=Math.max(band.right,last);
    band.end=y;
    band.score=Math.max(band.score,edges);
  }
  const regions=[];
  for (const b of bands.sort((a,b)=>b.score-a.score)) {
    const h=b.end-b.start+1, w=b.right-b.left;
    if (h<5 || h>58 || w<65 || w>850 || w/h<3) continue;
    const left=Math.max(0,b.left-16), top=Math.max(0,b.start-6);
    const rect={left,top,width:Math.min(width,b.right+12)-left,height:Math.min(height,b.end+8)-top};
    const scale=h<18?3:2;
    if (rect.width*rect.height*scale*scale>440000) continue;
    regions.push({...rect,scale});
    if (regions.length===2) break;
  }
  return regions;
}
