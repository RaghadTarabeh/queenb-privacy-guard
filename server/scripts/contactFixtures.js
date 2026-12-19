import sharp from "sharp";

const numbers = ["055-0000123","02-0000123","+972 55 000 0123","052 000 0123","0540000123","٠٥٥-٠٠٠٠١٢٣"];
const controls = ["₪ 123.45","10/12/2026","Order 0550000123","12:35","84712936471","42 + 708 = 750","055-12345","Contact us"];
const colors = {red:"#ce293e",black:"#161619",blue:"#1759b9",green:"#087e43",white:"#ffffff"};
const sizes = Array.from({length:12},(_,i)=>9+i);
const profile = size => ({id:"red-"+size,size,lang:"he",color:"red",format:"png",font:"Arial",
  border:"rounded",icon:true,width:470,values:[numbers[0]],layout:"profile"});
function variant(i,blind) {
  const k=blind?i+37:i;
  const size=9+(k*7)%12;
  const layout=["message","profile","button","message"][k%4];
  const n=k%6;
  const values=[numbers[n]];
  if (i===6 || i===7) values.push(i===6 ? numbers[n] : numbers[(n+1)%6]);
  return {id:(blind?"hold-":"var-")+i,size,lang:["he","ar","en"][(k+Math.floor(k/6))%3],
    color:Object.keys(colors)[k%5],format:["jpeg","png","webp"][(k+Math.floor(k/4))%3],
    font:["Tahoma","Arial","Verdana","Segoe UI"][k%4],border:["none","square","rounded"][(k+Math.floor(k/5))%3],
    icon:k%3!==0,width:[390,530,712,840,460][(k+Math.floor(k/3))%5],
    layout,values:blind?values.map(v=>v.replace("0123","0456").replace("٠١٢٣","٠٤٥٦")):values};
}
export const development=[...sizes.map(profile),...Array.from({length:24},(_,i)=>variant(i,false)),
  ...controls.map((v,i)=>({...variant(i,false),id:"negative-"+i,negative:true,values:[v]}))];
export const independent=[...Array.from({length:12},(_,i)=>variant(i,true)),
  ...["Order 0540000456","055-0088","18:34","Contact"].map((v,i)=>({...variant(i+13,true),id:"control-"+i,negative:true,values:[v]}))];

export async function renderContact(f) {
  const {size,width,format,values}=f;
  const height=(f.layout==="profile"?120:184)+(values.length-1)*55;
  const dark=f.color==="white",background=dark?"#192131":"white",fg=colors[f.color];
  const layers=[],truth=[],icons=[];
  async function type(value,fontSize,color) {
    const {data,info}=await sharp({text:{text:'<span foreground="'+color+'">'+value+'</span>',
      font:f.font+" "+fontSize,rgba:true,dpi:72}}).png().toBuffer({resolveWithObject:true});
    return {input:data,w:info.width,h:info.height};
  }
  const headings={he:["טל דוגמה","רחוב עננים 17"],ar:["جهة اتصال","رسالة جديدة"],en:["Example profile","Send a message"]};
  const header=[...headings[f.lang]];
  if(f.lang==="he" && f.layout!=="profile") header[1]=f.icon?"● רחוב עננים 17":"עיר הדוגמה";
  for(const [i,v] of header.entries()){
    const t=await type(v,i?Math.max(10,size):15,dark?"white":"#333333");
    layers.push({input:t.input,left:f.lang==="en"?15:width-t.w-16,top:9+i*29});
  }
  for(const [i,v] of values.entries()){
    const t=await type(v,size,fg);
    const w=Math.max(153,t.w+62), h=Math.max(28,t.h+12);
    const x=f.layout==="profile"?width-w-7:f.layout==="message"?21:Math.floor((width-w)/2);
    const y=(f.layout==="profile"?78:99)+55*i;
    const rect=f.border==="none"?"":'<rect x="1" y="1" width="'+(w-2)+'" height="'+(h-2)+'" rx="'+(f.border==="rounded"?h/2:0)+'" fill="none" stroke="'+fg+'"/>';
    const icon=f.icon?'<path d="M2 2h4l2 5-3 2q2 4 6 6l2-3 5 2v4Q4 20 2 2" transform="translate('+(w-28)+' '+(h/2-10)+')" fill="'+fg+'"/>':"";
    layers.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+rect+icon+'</svg>'),left:x,top:y});
    const left=x+12,top=y+Math.floor((h-t.h)/2);
    layers.push({input:t.input,left,top});
    if(!f.negative)truth.push({x:left/width,y:top/height,width:t.w/width,height:t.h/height});
    if(f.icon)icons.push({x:(x+w-26)/width,y:(y+h/2-8)/height,width:16/width,height:16/height});
  }
  const image=await sharp({create:{width,height,channels:3,background}}).composite(layers)
    .toFormat(format,{quality:f.layout==="message"?66:84}).toBuffer();
  return {image,truth,icons,width,height};
}
