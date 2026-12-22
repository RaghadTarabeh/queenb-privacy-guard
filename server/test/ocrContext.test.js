import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { findSensitiveText, maskText } from "../src/services/textRules.js";

// Fixed synthetic silhouettes keep font fallback and single-pixel contacts
// reproducible. Only the supplementary font has these shapes.
function glyph(char) {
  let seed = char.charCodeAt(0);
  return Buffer.from(Array.from({ length: 12 * 16 }, (_, i) => {
    const x = i % 12, y = Math.floor(i / 12);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (x === 0 || x === 11 ? y === 8 : y === 0 || y === 15 || seed >>> 31) ? 255 : 0;
  }));
}

function line(text, left, top, width) {
  return { text, confidence: 92, words: [{ text,
    bbox: { x0:left, y0:top, x1:left+width, y1:top+16 } }] };
}

test("contextual glyph recovery requires independent evidence", async t => {
  let lines, bands, phones, crops, calls, lastMode;
  t.mock.module("sharp", { exports: { default(input, options) {
    if (!input?.text?.text) return sharp(input, options);
    const { text, font } = input.text;
    const data = font === "Segoe UI 30" ? glyph(text) : Buffer.alloc(192);
    return { extractChannel() { return this; }, raw() { return this; },
      async toBuffer() { return { data, info:{ width:12, height:16 } }; } };
  } } });
  t.mock.module("../src/services/textBands.js", { exports: { textBands: () => bands } });
  t.mock.module("../src/services/phoneBands.js", { exports: {
    phoneBands: () => phones, trimPhonePadding() {},
  } });
  t.mock.module("tesseract.js", { exports: { OEM:{ LSTM_ONLY:1 },
    createWorker: async languages => ({ async recognize(input, options) {
      lastMode = options?.tessedit_pageseg_mode;
      calls++;
      const rows = calls > 2 ? crops.shift() ?? [] : languages.includes("ara") ? lines : [];
      return { data:{ text:rows.map(r => r.text).join("\n"), blocks:[{ paragraphs:[{ lines:rows }] }] } };
    } }),
  } });
  const { ocrAnalyze } = await import("../src/services/ocrService.js");
  const raw = { width:640, height:180, channels:1 };
  async function run(printed, { label, mixed, chat, join, district, heading } = {}) {
    const pixels = Buffer.alloc(raw.width * raw.height, 255);
    const left = chat ? 340 : 38, top = 92;
    let x = left;
    for (const [index, char] of [...printed].entries()) {
      if (char === "-") {
        pixels.fill(0, 100 * raw.width + x, 100 * raw.width + x + 8);
        x += 12;
        continue;
      }
      if (index === join) x -= 4;
      const ink = glyph(char);
      for (let i = 0; i < ink.length; i++) {
        if (ink[i]) pixels[(top + Math.floor(i / 12)) * raw.width + x + i%12] = 0;
      }
      x += 16;
    }
    const width = x-left-4, rect = { left,top,width,height:16,scale:2 };
    calls = 0;
    lines = label ? [line(label,38,52,100),line("unreadable",left,top,width)] : [];
    if (heading) {
      const street = line("شارع",left+width+64,top,48);
      street.words.unshift(...line("IV",left,top,width).words);
      street.words.push(...line("الورد",left+width+6,top,52).words);
      lines = [line(heading,left,top-30,95),street];
    }
    phones = mixed ? [{ ...rect, top:top-2, height:20 }] : [];
    if (mixed) lines = [line(mixed,left,top,width)];
    bands = [];
    crops = [];
    if (chat) {
      bands = [rect, { ...rect, left:28, top:40 }];
      crops = [[],[line(chat,0,0,160)]];
    }
    if (district) {
      lines = [line("حي الزهور",38,62,105)];
      bands = [rect];
      crops = [[line(district,0,0,width*2)]];
    }
    const hits = await ocrAnalyze(await sharp(pixels,{raw}).png().toBuffer());
    for (const hit of hits) {
      assert.equal(hit.text,maskText(hit.type));
      assert.ok(!JSON.stringify(hit).includes(printed));
    }
    if (hits.length && !district) {
      const b = hits[0].box;
      assert.ok(b.x*raw.width <= left && (b.x+b.width)*raw.width >= left+width);
      assert.ok(b.y*raw.height <= top && (b.y+b.height)*raw.height >= top+16);
    }
    return hits.map(h => h.type);
  }

  await t.test("a misplaced house token needs a nearby home label and readable digits", async () => {
    assert.deepEqual(await run("٣٨",{heading:"عنوان المنزل"}),["address"]);
    assert.deepEqual(await run("٣٨",{heading:"رقم الطلب"}),[]);
    assert.deepEqual(await run("XY",{heading:"عنوان المنزل"}),[]);
  });
  await t.test("Arabic landline under an independent chat label in reverse band order", async () => {
    assert.deepEqual(await run("٠٤٨٦٢٣٧١٩",{chat:"رقم الهاتف"}),["phone"]);
    assert.equal(calls,4);
    assert.equal(lastMode,"13");
    for (const chat of ["رقم الطلب","السعر","عنوان المنزل"]) {
      assert.deepEqual(await run("٠٤٨٦٢٣٧١٩",{chat}),[]);
    }
    assert.deepEqual(await run("٠١٨٦٢٣٧١٩",{chat:"هاتفي"}),[]);
  });
  await t.test("one touching pair under an ID label still needs a valid checksum", async () => {
    const options = {label:"رقم الهوية",join:4};
    assert.deepEqual(await run("٢٤٦٨١٣٧٩٤",options),["id_number"]);
    assert.deepEqual(await run("٢٤٦٨١٣٧٩٣",options),[]);
    assert.deepEqual(await run("٢٤٦٨١٣٧٩٤",{...options,label:"Order"}),[]);
  });
  await t.test("mixed mobile requires the exact Western digits and Arabic substitutions", async () => {
    const printed = "05٢-784٦319";
    assert.deepEqual(await run(printed,{mixed:"05X-784Y319"}),["phone"]);
    assert.equal(calls,2);
    for (const mixed of ["05X-784Y318","Order 05X-784Y319","05X-78XY319","05X-784Y319%"]) {
      assert.deepEqual(await run(printed,{mixed}),[]);
    }
    assert.deepEqual(await run("052-7846319",{mixed:"05X-784Y319"}),[]);
  });
  await t.test("district permits one aligned building line, never arbitrary numbers", async () => {
    assert.deepEqual(await run("٤٢١٨٥٦",{district:"شقة ١٨"}),["address","address"]);
    assert.equal(calls,3);
    assert.deepEqual(await run("٤٢١٨٥٦",{district:"Order 1256"}),["address"]);
  });
});

test("unrelated numbers do not qualify as phones or IDs", () => {
  for (const text of ["Order 052-7846319","السعر ٠٤٨٦٢٣٧١٩","048623719 USD",
    "0527846319%","2026-09-17","048623719 x 600 px","ID 246813793","SKU 246813794","987654321012"]) {
    assert.ok(!findSensitiveText(text).some(m => ["phone","id_number"].includes(m.type)));
  }
});


test("sloped address has room for the outer ink after canvas rounding", async () => {
  const { locateLines } = await import("../src/services/ocrService.js");
  const words = ["49","Maple","Street"].map((text,i) => line(text,30+i*52,150-i*5,48).words[0]);
  const [hit] = locateLines([{confidence:95,words}], {width:640,height:300});
  assert.equal(hit.type,"address");
  assert.ok(Math.round(hit.box.y*300) <= 137);
  assert.ok(Math.round((hit.box.y+hit.box.height)*300) >= 169);
});
