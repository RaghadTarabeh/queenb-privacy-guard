// No dotenv, HTTP server, external AI or MongoDB connection.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Scan from "../src/models/Scan.js";
import { scanSummary, saveSummary } from "../src/services/scanStorage.js";
import { buildReport } from "../src/services/riskService.js";

const enabled = () => true;
const categories = [
  "gps", "device", "id_card", "phone", "id_number", "credit_card", "email",
  "social_handle", "boarding_pass", "qr_code", "barcode", "passport", "document",
  "house_number", "street_sign", "package_label", "landmark", "address",
  "license_plate", "school", "screen", "face", "person", "other",
];
const box = {x:0.12,y:0.2,width:0.23,height:0.17};
const detection = {type:"phone",text:"fictional private text",box,confidence:0.9};
const report = {riskLevel:"high",findings:[detection,detection,{type:"email"}]};
const expected = {riskLevel:"high",findingTypes:["phone","email"]};

test("all approved categories are recognized by the risk service and Scan schema",async ()=>{
  const findings = categories.map(type=>({type}));
  const summary = scanSummary({riskLevel:"high",findings});
  assert.deepEqual(summary.findingTypes,categories);
  await assert.doesNotReject(new Scan(summary).validate());
  const result=buildReport({metadata:{},aiFindings:findings});
  const fallback=result.findings.at(-1).label;
  assert.ok(result.findings.slice(0,-1).every(f=>f.label!==fallback));
  assert.equal(Scan.schema.path("findingTypes").instance,"Array");
  assert.equal(Scan.schema.path("findingTypes").getEmbeddedSchemaType().instance,"String");
  assert.ok(Scan.schema.path("createdAt"));
  assert.ok(Scan.schema.path("user"));
});
test("first occurrence order is stable; duplicate boxes remain in the live report",()=>{
  assert.deepEqual(scanSummary(report),expected);
  assert.equal(report.findings.length,3);
  assert.deepEqual(report.findings[0].box,box);
});
for(const riskLevel of ["safe","low","medium","high"]) {
  test("preserve risk level "+riskLevel,()=>{
    assert.deepEqual(scanSummary({riskLevel,findings:[]}),{riskLevel,findingTypes:[]});
  });
}
test("reject unsupported identifiers, injection, inherited fields and coercion",()=>{
  const findings=[null,1,"face",[],{},Object.create({type:"email"}),
    {get type(){throw Error("must not execute")}},
    ...["PHONE","phone ","__proto__","constructor","toString","$where","demo@example.org",
      "phone\u0000",["email"],{$ne:null},{toString(){return "phone";}},new String("face")]
      .map(type=>({type})), {type:"school"}];
  assert.deepEqual(scanSummary({riskLevel:"medium",findings}),{riskLevel:"medium",findingTypes:["school"]});
});
test("malformed reports and unapproved risk levels never reach create",async()=>{
  const create=mock.fn();
  for(const bad of [null,{}, {...report,findings:null},{...report,riskLevel:{$gt:0}},{...report,riskLevel:"critical"}])
    assert.equal(await saveSummary(bad,{create},enabled),undefined);
  assert.equal(create.mock.callCount(),0);
});
test("offline storage skips the database",async()=>{
  const create=mock.fn();
  assert.equal(await saveSummary(report,{create},()=>false),undefined);
  assert.equal(create.mock.callCount(),0);
});
test("connection check and validation failures remain optional",async()=>{
  assert.equal(await saveSummary(report,Scan,()=>{throw Error("offline");}),undefined);
  const db={create:async()=>{throw new mongoose.Error.ValidationError();}};
  assert.equal(await saveSummary(report,db,enabled),undefined);
});
test("deadline returns no ID, never retries or mutates the report on late completion",async()=>{
  let finish;
  const create=mock.fn(()=>new Promise(resolve=>{finish=resolve;}));
  assert.equal(await saveSummary(report,{create},enabled,10),undefined);
  finish({_id:"late"});
  await Promise.resolve();
  assert.equal(create.mock.callCount(),1);
  assert.ok(!("scanId" in report));
});

const gps={lat:12.34,lon:56.78};
const upload=Buffer.from("synthetic image");
const raw={...detection,buffer:upload,base64:upload.toString("base64"),filename:"synthetic.png",
  embedding:[0.2],faceCrop:upload,rawResponse:{private:true},user:"untrusted",value:gps};
const ai=[raw,raw,{...raw,type:"face"},{...raw,type:"person"},{...raw,type:"barcode"},
  {...raw,type:"unknown"},{...raw,type:"address"}];
function stub(name,exports) {
  mock.module(new URL("../src/"+name+".js",import.meta.url),{exports});
}
stub("services/metadataService",{readMetadata:async()=>({device:"fixture",gps,takenAt:"fixture"})});
stub("services/aiService",{analyzeImage:async(buffer,mime,consent,coverage)=>{
  assert.equal(consent,false);
  Object.assign(coverage,{face:"ok",person:"failed"});
  return ai;
}});
stub("config/db",{isDBConnected:enabled});
const {createScan,getScanHistory}=await import("../src/controllers/scanController.js");

async function scan(){
  let response;
  await createScan({file:{buffer:upload,mimetype:"image/png",originalname:"synthetic.png"},
    body:{allowExternalAI:"false",user:"untrusted",riskLevel:"safe",findingTypes:["injected"]}},
    {json:value=>{response=value;}},err=>{throw err;});
  return response;
}
test("controller sends only approved fields and retains active analysis for Blur",async t=>{
  const id = new mongoose.Types.ObjectId();
  const create=t.mock.method(Scan,"create",async()=>({_id:id}));
  const response=await scan();
  assert.equal(create.mock.callCount(),1);
  assert.deepEqual(create.mock.calls[0].arguments,[{
    riskLevel:"high",findingTypes:["gps","device","phone","face","person","barcode","address"],
  }]);
  assert.equal(response.scanId,id);
  assert.equal(response.findings.filter(f=>f.box).length,ai.length);
  assert.deepEqual(response.findings.find(f=>f.type==="face").box,box);
  assert.equal(response.metadata.peopleDetection.person,"failed");
  assert.deepEqual(response.metadata,{hasMetadata:true,peopleDetection:{face:"ok",person:"failed"}});
  assert.equal(response.findings.find(f=>f.type==="phone").text,"Phone number");
  for(const finding of response.findings) {
    assert.ok(Object.keys(finding).every(key=>["type","source","severity","label","tip","box","confidence","text"].includes(key)));
  }
  assert.doesNotMatch(JSON.stringify(response),/fixture|synthetic|fictional|12\.34|56\.78|untrusted/);
  assert.equal(response.riskLevel,"high");
});
for(const mode of ["rejected","missing ID"]) {
  test("controller retains scan without a fake scanId on "+mode,async t=>{
    t.mock.method(Scan,"create",async()=>{
      if(mode==="rejected") throw Error("simulated private driver message");
      return {};
    });
    const r=await scan();
    assert.ok(!("scanId" in r));
    assert.equal(r.findings.filter(f=>f.box).length,ai.length);
    assert.equal(r.metadata.peopleDetection.person,"failed");
    assert.ok(!JSON.stringify(r).includes("driver message"));
  });
}
test("anonymous requests cannot query the latest scans or spoof an owner",async t=>{
  const find=t.mock.method(Scan,"find",()=>{throw Error("unscoped");});
  let result;
  await getScanHistory({query:{user:"x"},body:{user:"x"},headers:{user:"x"}},{json:r=>{result=r;}});
  assert.deepEqual(result,[]);
  assert.equal(find.mock.callCount(),0);
});
test("history query is scoped, projected and limited to 20",async t=>{
  const id=new mongoose.Types.ObjectId();
  const record={_id:new mongoose.Types.ObjectId(),createdAt:new Date(),...expected};
  const query={select:mock.fn(()=>query),sort:mock.fn(()=>query),limit:mock.fn(()=>[
    new Scan({...record,user:id,findingTypes:["phone","private text","phone","email"]}),
    {...record,riskLevel:"private text"},
  ])};
  const find=t.mock.method(Scan,"find",()=>query);
  let result;
  await getScanHistory({user:{_id:id}},{json:value=>{result=value;}});
  assert.deepEqual(result,[record]);
  assert.deepEqual(find.mock.calls[0].arguments,[{user:id}]);
  assert.equal(query.select.mock.calls[0].arguments[0],"_id riskLevel findingTypes createdAt");
  assert.deepEqual(query.sort.mock.calls[0].arguments,[{createdAt:-1}]);
  assert.deepEqual(query.limit.mock.calls[0].arguments,[20]);
});

test("Mongoose inserts only summary fields and generated bookkeeping",async t=>{
  const insert=t.mock.method(Scan.collection,"insertOne",async doc=>({acknowledged:true,insertedId:doc._id}));
  const response=await scan();
  assert.equal(insert.mock.callCount(),1);
  const [{_id,createdAt,updatedAt,__v,...fields}]=insert.mock.calls[0].arguments;
  assert.ok(_id.equals(response.scanId));
  assert.ok(createdAt instanceof Date && updatedAt instanceof Date);
  assert.equal(__v,0);
  assert.deepEqual(fields,{riskLevel:"high",findingTypes:["gps","device","phone","face","person","barcode","address"]});
});

test("invalid owners and database errors return empty history",async t=>{
  const find=t.mock.method(Scan,"find",()=>{throw Error("private driver details");});
  for(const _id of [{$ne:null},"invalid",new mongoose.Types.ObjectId()]){
    let result;
    await getScanHistory({user:{_id}},{json:value=>{result=value;}});
    assert.deepEqual(result,[]);
  }
  assert.equal(find.mock.callCount(),1);
});
