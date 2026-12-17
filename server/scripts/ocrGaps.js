import sharp from "sharp";
import { render } from "./ocrFixtures.js";

// Rows describe a scene, optional context line and one labelled target.
// Keep previously examined Phase 13 holdouts separate from these new ones.
function cases(rows) {
  return rows.map(([name,lang,scenario,label,text,type,options={}]) => ({
    name,lang,scenario,label,text,type,...options,
    lines:[...(label?[[label]]:[]),[text,type]],
  }));
}
export const gaps = cases([
  ["digits-mobile","ar","digits","رقم الهاتف","٠٥٤١٢٣٤٥٦٧","phone"],
  ["digits-land","ar","digits","هاتف","٠٢-١٢٣٤٥٦٧","phone"],
  ["digits-east","ar","digits","رقم تلفوني","۰۵۳۱۲۳۴۵۶۷","phone"],
  ["digits-mixed","mixed","digits","טלפון","05٤-123٤567","phone"],
  ["digits-id","ar","digits","رقم الهوية","١٢٣٤٥٦٧٨٢","id_number",{size:42}],
  ["digits-card","ar","digits","بطاقة","٤١١١ ١١١١ ١١١١ ١١١١","credit_card"],
  ["digits-country","he","digits","מספר פלאפון","+972 54 123 4567","phone"],
  ["home","ar","location","عنوان المنزل","شارع السحاب ٢٧","address"],
  ["block","ar","location","حي الندى","بناية 24","address",{firstType:"address"}],
  ["house","ar","location","موقعي","رقم البيت 32","address"],
  ["flat","ar","location","العنوان","شقة ٣","address"],
  ["school-city","ar","location","مدينة الضباب","مدرسة الندى","school"],
  ["my-school","ar","location","اسم مدرستي","مدرستي: مدرسة القمر","school"],
  ["he-name","he","location","שם בית הספר","בית ספר פרחים","school"],
  ["he-flat","he","location","כתובת מגורים","דירה 25","address"],
  ["he-home","he","location","כתובת","מספר בית 19","address"],
  ["two-scripts","mixed","location","العنوان","شارع עננים 25","address"],
  ["chat-mail","en","chat","Send it to my email","sun.box@example.org","email"],
  ["chat-phone","en","chat","My phone number is","052-1234567","phone",{dark:true}],
  ["chat-home","en","chat","This is my home address","28 Fiction Road","address"],
  ["chat-school","ar","chat","اسم مدرستي","مدرسة القمر","school",{dark:true}],
  ["chat-he","he","chat","המספר שלי הוא","03-1234567","phone"],
  ["chat-he-place","he","chat","הכתובת שלי היא","רחוב העננים 31","address",{dark:true}],
  ["chat-ar","ar","chat","عنوان بيتي","شارع الخيال 18","address"],
  ["chat-ar-mail","mixed","chat","ابعثيلي على الإيميل","blue_box@example.org","email",{size:17,dark:true,format:"jpeg"}],
  ["chat-he-mail","mixed","chat","שלחי לי למייל","pupil@example.net","email",{size:20}],
  ["chat-link","en","chat","Check this out","https://example.org/news",null,{dark:true}],
  ["chat-talk","ar","chat","صباح الخير","المدرسة ممتعة",null],
  ["chat-free","he","chat","מה נשמע","ניפגש מחר",null,{dark:true}],
  ["signature","en","small","Regards","light@example.org","email",{size:15,light:true,width:1080,height:2160}],
  ["small-edge","en","small","","office@example.net","email",{size:13,width:1200,height:2200,edge:true,format:"jpeg"}],
  ["low-contact","he","small","מספר טלפון","054-7654321","phone",{size:19,light:true}],
  ["small-rtl","mixed","small","דואר אלקטרוני","new.mail@example.net","email",{size:16,width:960,height:1920,light:true}],
  ["grid","en","document","Registration form","desk@example.net","email",{angle:5,socialFrame:true}],
  ["schedule","he","document","יום שני","בית ספר הגשם","school",{angle:-4,socialFrame:true}],
  ["shipping","ar","document","عنوان التوصيل","شارع الغيوم 14","address",{firstType:"package_label"}],
  ["cheap","en","negative","Prices","125 units at $9.99"],
  ["ordinary","ar","negative","موقع","مدرستي جميلة"],
  ["normal","he","negative","יום ראשון","אני אוהבת בית ספר"],
  ["empty","en","negative","",""],
  ["profile","mixed","document","Contact","person@example.org","email",{socialFrame:true}],
  ["dates","en","negative","Meeting","14/05/2026 10:35"],
]);

export const blind = cases([
  ["letterbox","en","chat","Can you reach me here?","mint.star@example.net","email",{dark:true,size:19,format:"jpeg"}],
  ["meeting","mixed","chat","איפה נפגשים","شارع الزهور 23","address",{size:24}],
  ["home-phone","ar","chat","هذا رقمي","٠٣١٢٣٤٥٦٧","phone",{dark:true}],
  ["teacher","he","chat","שם בית הספר","בית ספר הגבעה","school"],
  ["delivery","ar","location","عنوان بيتي","رقم البيت 67","address"],
  ["tower","ar","location","موقع المنزل","بناية 42","address",{font:"Tahoma"}],
  ["travel","he","digits","מספר טלפון","+972 (52) 345-6789","phone"],
  ["identity","ar","digits","رقم الهوية","٠٠٠٠٠٠٠١٨","id_number"],
  ["footer","en","small","Contact us","light.post@example.com","email",{width:1280,height:2400,size:18,light:true,format:"jpeg"}],
  ["card","mixed","small","البريد الإلكتروني","ivy@example.org","email",{size:14,width:1050,height:1960}],
  ["desk","en","document","Course list","37 Sunrise Street","address",{angle:-3,socialFrame:true}],
  ["evening","ar","chat","مساء الخير","كيف حالك اليوم؟",null,{dark:true}],
  ["terms","he","negative","שיעורים","שיעור בשעה 12:45"],
  ["link","en","chat","Read this","https://example.net/books"],
  ["store","ar","negative","المجموع","١٢٥ شيكل"],
]);

export async function renderGap(f) {
  if (f.scenario !== "chat") {
    if (!f.text) return {width:640,height:480,truth:[],image:await sharp({create:{width:640,height:480,channels:3,background:"white"}}).png().toBuffer()};
    if (f.firstType) f.lines[0][1]=f.firstType;
    return render(f);
  }
  const {dark,size=26,format="png"}=f;
  const width=640,height=920,truth=[],layers=[];
  const background=dark?"#172334":"#f1f3fa";
  const canvas=sharp({create:{width,height,channels:3,background}});
  for (const [i,text] of [f.label,f.text,"10:48"].entries()) {
    const ink=dark?"white":"#142030";
    const {data:input,info}=await sharp({text:{text:'<span foreground="'+ink+'">'+text+'</span>',font:"Arial "+(i===2?14:size),rgba:true}})
      .png().toBuffer({resolveWithObject:true});
    const top=105+i*94,left=i===1?width-info.width-45:42;
    if (left<20) throw Error("Oversize chat line");
    if(i!==2) {
      const color=dark?(i?"#425271":"#155362"):(i?"#d6edff":"white");
      const svg='<svg width="'+(info.width+36)+'" height="'+(info.height+30)+'"><rect width="100%" height="100%" rx="16" fill="'+color+'"/></svg>';
      layers.push({input:Buffer.from(svg),left:left-18,top:top-15});
    }
    layers.push({input,left,top});
    if(i===1&&f.type) truth.push({type:f.type,box:{x:left/width,y:top/height,width:info.width/width,height:info.height/height}});
  }
  return {width,height,truth,image:await canvas.composite(layers)[format]({quality:57}).toBuffer()};
}
