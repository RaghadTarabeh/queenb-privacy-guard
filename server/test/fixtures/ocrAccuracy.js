import sharp from "sharp";
import assert from "node:assert/strict";
import { ocrAnalyze } from "../../src/services/ocrService.js";
import { originals, development, render } from "../../scripts/ocrFixtures.js";
import { canvasBox, match } from "../../scripts/coverage.js";

async function check(fixture, rotate = false) {
  const {image,truth,width,height}=await render(fixture);
  // Store the pixels sideways and restore their original orientation via EXIF.
  const input = rotate ? await sharp(image).rotate(270).withMetadata({orientation:6}).jpeg().toBuffer() : image;
  const predictions=await ocrAnalyze(input);
  const {rows,extra}=match(truth,predictions.map(({type,box})=>({type,box:canvasBox(box,width,height)})));
  assert.equal(extra.length,0,fixture.name);
  assert.ok(rows.every(row=>row.coverage>=0.98),fixture.name);
  assert.ok(!JSON.stringify(predictions).includes("@"));
}

for (const fixture of originals) await check(fixture);
await check(development.find(f=>f.name==="benchmark"));
await Promise.all([check(originals[2]),check(development.find(f=>f.name==="negative-he"))]);
await check(originals[1], true);
for (const name of ["negative-ar", "landline", "split", "angled"]) {
  await check(development.find(f=>f.name===name));
}
process.exit(0);
