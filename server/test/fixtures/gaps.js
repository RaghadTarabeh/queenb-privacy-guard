import assert from "node:assert/strict";
import { gaps,renderGap } from "../../scripts/ocrGaps.js";
import { social,holdout,development,render } from "../../scripts/ocrFixtures.js";
import { ocrAnalyze } from "../../src/services/ocrService.js";
import { maskText } from "../../src/services/textRules.js";
import { canvasBox, match } from "../../scripts/coverage.js";

for(const [fixtures,names] of [
  [development,["arabic-id","map"]],[social,["chat","contacts","delivery","angled"]],
  [holdout,["place","small-print"]],[gaps,["digits-card","digits-east","chat-talk","empty"]],
]) {
  for (const name of names) {
    const fixture=fixtures.find(f=>f.name===name);
    const {image,width,height,truth}=await (fixture.scenario?renderGap:render)(fixture);
    const findings=await ocrAnalyze(image);
    for(const f of findings) assert.equal(f.text,maskText(f.type));
    const {rows,extra}=match(truth,findings.map(({type,box})=>({type,box:canvasBox(box,width,height)})));
    assert.equal(extra.length,0,name);
    assert.ok(rows.every(r=>r.coverage>=.97),name);
  }
}
process.exit(0);
