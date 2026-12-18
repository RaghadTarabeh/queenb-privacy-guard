// Tesseract sometimes gives a word the full height of its button. Trim
// rows with no repeated strokes and retain the normal four-pixel margin.
export function trimPhonePadding(box, pixels, { width, height }) {
  if (box.width * width > 5 * box.height * height) return;
  const left = Math.floor(box.x * width);
  const right = Math.min(width, Math.ceil((box.x + box.width) * width));
  const top = Math.floor(box.y * height);
  const bottom = Math.min(height, Math.ceil((box.y + box.height) * height));
  let first = bottom, last = top;
  for (let y = top; y < bottom; y++) {
    let edges = 0;
    for (let x = left+1; x < right; x++) {
      const i = y * width + x;
      if (Math.abs(pixels[i]-pixels[i-1]) >= 16) edges++;
    }
    if (edges >= 3) {
      first = Math.min(first, y);
      last = y;
    }
  }
  if (last - first < 5 || last - first < (bottom - top) / 5) return;
  const start = Math.max(top, first - 4);
  box.y = start / height;
  box.height = (Math.min(bottom, last + 5) - start) / height;
}

// Look for numeral-sized runs on a flat UI background. A run is only a
// proposal: no pixel pattern is itself sufficient to return a phone finding.
export function phoneBands(data,width,height) {
  const rows=[];
  let band;
  for(let y=0;y<height;y++){
    let edges=0;
    for(let i=y*width+1;i<(y+1)*width;i++) if(Math.abs(data[i]-data[i-1])>=32)edges++;
    if(edges<17)continue;
    if(!band||y-band.bottom>2){
      band={top:y,bottom:y};
      rows.push(band);
    }
    band.bottom=y;
  }
  if(rows.length>40)return [];
  const runs=[];
  for(const {top,bottom} of rows){
    const h=bottom-top+1;
    if(h<5||h>34)continue;
    // Split on whitespace wider than ordinary digit spacing. Ignore rules
    // at either side and distant icons without assuming a button location.
    let left,last,edges=0;
    function finish(){
      if(left===undefined)return;
      const w=last-left+1;
      if(w<40||w>380||w/h<4.5||w/h>16||edges<14) return;
      // Tabular digits tend to repeat vertical strokes at one regular pitch.
      // Compare column profiles one digit apart against half that distance.
      const columns=new Float32Array(w);
      for(let x=0;x<w;x++)for(let y=top;y<=bottom;y++)columns[x]+=data[y*width+left+x]/h;
      function delta(step){
        let total=0;
        for(let j=step;j<w;j++)total+=Math.abs(columns[j]-columns[j-step]);
        return total/(w-step);
      }
      let score=0;
      for(let p=Math.max(4,Math.ceil(w/16));p<=w/8;p++){
        score=Math.max(score,delta(Math.round(p/2))/(delta(p)+1));
      }
      if(score<1.05)return;
      const margin=Math.max(2,Math.round(h*.23));
      const x=Math.max(0,left-margin),y=Math.max(0,top-margin);
      runs.push({score,rect:{left:x,top:y,width:Math.min(width,last+margin+1)-x,height:Math.min(height,bottom+margin+1)-y}});
    }
    for(let x=1;x<width;x++){
      let count=0;
      for(let y=top;y<=bottom;y++){
        const i=y*width+x;
        if(Math.abs(data[i]-data[i-1])>=30)count++;
      }
      if(count<Math.ceil(h*.13))continue;
      if(left===undefined||x-last>Math.max(10,h*.85)){
        finish();
        left=x;
        edges=0;
      }
      edges++;
      last=x;
    }
    finish();
  }
  return runs.sort((a,b)=>b.score-a.score).map(r=>r.rect);
}
