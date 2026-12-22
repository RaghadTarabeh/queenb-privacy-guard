import sharp from "sharp";

export const originals = [[420,"png"],[700,"jpeg"],[960,"webp"],[1280,"png"],[1600,"jpeg"]]
  .map(([width, format]) => ({ name: "original-"+width, lang: "en", width, height: width/2,
    format, original: true, lines: [["demo@example.org","email"]] }));

// Each labelled line is one expected blur region. Unlabelled text is a distractor.
function scene(name, lang, lines, options = {}) {
  return { name, lang, lines, ...options };
}
export const development = [
  ...originals,
  scene("benchmark","mixed",[["בית ספר עננים","school"],["شارع الغيوم","street_sign"],
    ["demo@example.org","email"]],{width:840,height:400,size:38,plain:true}),
  scene("chat","en",[["Today  09:15"],["Send it to"],["student.test@example.com","email"],["Thanks!"]],{width:560,height:900,dark:true}),
  scene("profile","en",[["My profile"],["@sky_mock","social_handle"],["user_name@example.net","email"]],{format:"webp"}),
  scene("timetable","he",[["בית ספר עננים","school"],["יום שני"],["08:30    מתמטיקה"]]),
  scene("certificate","ar",[["المدرسة النموذجية","school"],["شهادة تقدير"]],{font:"Tahoma"}),
  scene("delivery","en",[["Shipping label","package_label"],["83 Cloudleaf Road","address"],["Parcel 4"]]),
  scene("shopping","en",[["Order #0541234567"],["4111 1111 1111 1111","credit_card"],["Total $19.99"]]),
  scene("boarding","en",[["Boarding pass"],["Gate B12"],["test123@example.org","email"]],{format:"jpeg",quality:48}),
  scene("ticket","en",[["Summer concert"],["Seat 15"],["+1 (202) 555-0147","phone"]]),
  scene("verification","mixed",[["Verification code 582041"],["קוד אימות 582041"],["رمز التحقق ٥٨٢٠٤١"]],{unsupported:true}),
  scene("map","ar",[["العنوان"],["شارع المثال ٤","address"]],{dark:true}),
  scene("inbox","en",[["Inbox"],["first.last+demo@example.com","email"],["student@school.example.org","email"]],{size:23}),
  scene("contacts","mixed",[["טלפון"],["054-1234567","phone"],["البريد الإلكتروني"],["test123@example.org","email"]]),
  scene("angled","en",[["Registration"],["student.test@example.com","email"]],{angle:6}),
  scene("background","en",[["Field day"],["user_name@example.net","email"]],{width:4032,height:3024,size:22,format:"jpeg"}),
  scene("ordinary","en",[["Lunch today?"],["We like school"],["www.example.org"],["12/12/2026   25 + 12 = 37"]]),
  scene("identity","he",[["תעודת זהות"],["123456782","id_number"]],{font:"Tahoma"}),
  scene("landline","he",[["מספר טלפון"],["02-123-4567","phone"]],{light:true}),
  scene("split","en",[["demo @ example . org","email"]],{edge:true}),
  scene("hebrew-address","he",[["כתובת"],["רחוב הדוגמה 15","address"]]),
  scene("arabic-id","ar",[["رقم الهوية"],["١٢٣٤٥٦٧٨٢","id_number"]]),
  scene("negative-he","he",[["אני אוהבת בית ספר"],["מחיר 125"],["הזמנה 0541234567"]]),
  scene("negative-ar","ar",[["أحب المدرسة"],["رقم الطلب 123456782"],["السعر ١٢٥"]]),
  scene("negative-codes","en",[["SKU: 123-45-678"],["random 7654321"],["125 units"],["user_name"]]),
];

// Evaluate separately after freezing changes.
export const holdout = [
  scene("night","en",[["New message"],["night.box+post@example.net","email"]],{dark:true,size:25,format:"webp"}),
  scene("parcel","en",[["42 Mistleaf Avenue","address"],["+44 20 7946 0182","phone"]],{format:"jpeg",quality:60}),
  scene("class","he",[["בית ספר פרחים","school"],["יום ראשון"]],{size:36}),
  scene("place","ar",[["شارع النور ١٢","address"],["رقم الهاتف"],["٠٥٢ ١٢٣ ٤٥٦٧","phone"]],{width:640,height:1024}),
  scene("letter","mixed",[["דואר אלקטרוני"],["cloud @ example . net","email"],["البريد الإلكتروني"]],{size:28}),
  scene("friends","mixed",[["Good morning"],["בוקר טוב"],["صباح الخير"],["14/03/2026"]]),
  scene("poster","en",[["www.example.net"],["SKU 987654321"],["Price $15.30"]],{angle:-5}),
  scene("small-print","en",[["helpdesk@example.org","email"]],{width:1440,height:2560,size:17,light:true}),
  scene("rtl-inbox","mixed",[["بريد mail@example.net","email"]],{target:"mail@example.net"}),
];

// Additional presentation stress test. Keep the original evaluation images
// unchanged and place them inside synthetic messaging/document layouts.
export const social = development.slice(originals.length + 1, originals.length + 16)
  .map(f => ({ ...f, socialFrame: true }));

function frame(name, w, h, dark) {
  const ink = dark ? "#454868" : "#e7ebfa";
  const shapes = [];
  if (name === "chat") {
    for (const [i,width] of [190,215,480,160].entries()) {
      shapes.push('<rect x="10" y="'+(58+55*i)+'" width="'+width+'" height="48" rx="18" fill="'+ink+'"/>');
    }
    shapes.push('<rect x="16" y="'+(h-75)+'" width="92%" height="54" rx="24" fill="'+ink+'"/>');
  } else if (name === "map" || name === "background") {
    shapes.push('<path d="M0 270 L650 320 L900 120 M350 0 L550 440 M650 0 L450 440" fill="none" stroke="'+ink+'" stroke-width="20"/>',
      '<circle cx="505" cy="283" r="14" fill="#df465f"/>');
  } else if (["ticket","boarding","delivery"].includes(name)) {
    shapes.push('<path d="M620 42V430" stroke="#9098af" stroke-width="3" stroke-dasharray="8 8"/>');
    for(let i=0;i<29;i++) shapes.push('<rect x="'+(660+6*i)+'" y="110" width="'+(1+i%4)+'" height="125" fill="#374061"/>');
  } else if (["profile","contacts","certificate"].includes(name)) {
    shapes.push('<circle cx="735" cy="149" r="83" fill="'+ink+'"/><circle cx="735" cy="132" r="32" fill="#a5afce"/><path d="M676 200Q735 106 794 200" fill="#a5afce"/>');
  } else {
    for(let i=0;i<5;i++) shapes.push('<path d="M12 '+(110+55*i)+'h'+(w-24)+'" stroke="'+ink+'" stroke-width="2"/>');
    if(name==="timetable") shapes.push('<path d="M350 44V400 M580 44V400" stroke="#b5bbd3"/>');
  }
  return Buffer.from('<svg width="'+w+'" height="'+h+'">'+shapes.join("")+'</svg>');
}

export async function render({name,socialFrame,width=900,height=440,lines,original,plain,size=30,font="Arial",
  format="png",dark,light,angle=0,quality,edge,target}) {
  const layers=[], truth=[];
  const background=dark?"#182035":"white";
  if (socialFrame) layers.push({input:frame(name,width,height,dark),left:0,top:0});
  if (!original && !plain) {
    const bar = Buffer.from('<svg width="'+width+'" height="36"><rect width="100%" height="36" fill="#8758ab"/><circle cx="20" cy="18" r="6" fill="white"/></svg>');
    layers.push({input:bar,top:0,left:0});
  }
  for (const [i,[text,type]] of lines.entries()) {
    const color=dark?"white":light?"#bbbbbb":"black";
    const label=original?text:'<span foreground="'+color+'">'+text+'</span>';
    const glyphs = sharp({text:{text:label,font:font+" "+size,rgba:!original}});
    const {data:input,info}=await glyphs.png().toBuffer({resolveWithObject:true});
    const left=original?Math.floor((width-info.width)/2):edge?1:24;
    const top=original?Math.floor((height-info.height)/2):(plain?24:68)+i*(size+25);
    if (left+info.width>width || top+info.height>height) throw Error("Clipped fixture");
    layers.push(original?{input}:{input,left,top});
    if (!type) continue;
    const region=target?await sharp({text:{text:target,font:font+" "+size}}).metadata():info;
    truth.push({type,box:{x:left/width,y:top/height,width:region.width/width,height:region.height/height}});
  }
  let image=await sharp({create:{width,height,channels:3,background}}).composite(layers).png().toBuffer();
  if (angle) {
    const rad=angle*Math.PI/180, c=Math.cos(rad), s=Math.sin(rad);
    const rotated=await sharp(image).rotate(angle,{background}).png().toBuffer({resolveWithObject:true});
    for (const {box:b} of truth) {
      const x=(b.x+b.width/2-.5)*width, y=(b.y+b.height/2-.5)*height;
      const w=(b.width*width*c+b.height*height*Math.abs(s))/rotated.info.width;
      const h=(b.height*height*c+b.width*width*Math.abs(s))/rotated.info.height;
      Object.assign(b,{x:.5+(c*x-s*y)/rotated.info.width-w/2,y:.5+(s*x+c*y)/rotated.info.height-h/2,width:w,height:h});
    }
    image=rotated.data;
    width=rotated.info.width;
    height=rotated.info.height;
  }
  return {image:await sharp(image)[format](quality?{quality}:{}).toBuffer(),truth,width,height};
}
