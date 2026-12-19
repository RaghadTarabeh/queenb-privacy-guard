// From server: node --experimental-test-module-mocks scripts/check-vision-browser.js <client-dist>
// Build with VITE_API_URL=http://127.0.0.1:5000. Supply playwright-core via NODE_PATH.
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import express from "express";
import { readFileSync } from "node:fs";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
import { setup, blank, completed, passport, secret } from "../test/fixtures/visionHarness.js";
import { development, renderContact } from "./contactFixtures.js";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const output = "test-output/issue6";
let stage = "setup";
async function check() {
  await mkdir(output, { recursive: true });
  const { state, app, origin, close } = await setup({ realLocal: true, port: 5000 });
  app.use(express.static(process.argv[2]));
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-background-networking"] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", () => errors.push("page error"));
    const phone = (await renderContact(development[0])).image;
    const require = createRequire(import.meta.url);
    prepareZXingModule({ overrides: {
      wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")),
    } });
    const qr = await writeBarcode("https://mock.invalid/demo", { format: "QRCode", scale: 6 });
    let legacy = false, reject = false;
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/scans") {
        if (reject) return route.fulfill({ status: 503, json: { error: secret } });
        if (legacy) {
          const response = await route.fetch();
          const data = await response.json();
          delete data.metadata.coverage;
          return route.fulfill({ json: data });
        }
      }
      return route.continue();
    });
    await page.goto(origin);
    const consent = page.getByRole("checkbox");
    const input = page.locator("input[type=file]");
    const summary = page.locator("[data-partial]");
    async function scan(name, status, options = {}) {
      stage = name;
      const { people, image = blank, finding, screenshot } = options;
      assert.equal(await consent.isChecked(), false);
      if (status) await consent.check();
      process.env.VISION_ENABLED = status === "skipped" ? "false" : "true";
      state.coverage = { face: "ok", person: "ok", ...people };
      state.reply = async () => {
        if (status === "failed") throw Error(secret);
        return completed(finding === "passport" ? [passport] : []);
      };
      const before = state.calls;
      const pending = page.waitForResponse(r => r.url() === origin+"/api/scans");
      await input.setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: image });
      const response = await pending;
      await page.waitForFunction(() => !document.querySelector("input[type=file]").disabled);
      assert.equal(await consent.isChecked(), false);
      if (reject) {
        assert.equal(response.status(), 503);
        await page.getByRole("alert").waitFor();
        assert.ok(!(await page.locator("body").innerText()).includes(secret));
        return;
      }
      assert.equal(response.status(), 200);
      const report = await response.json();
      assert.equal(report.metadata.coverage?.vision, legacy ? undefined : status);
      assert.equal(state.calls-before, status && status !== "skipped" ? 1 : 0);
      assert.ok(!JSON.stringify(report).includes(secret));
      const partial = Boolean(people || legacy || (status && status !== "ok"));
      await summary.waitFor();
      const text = await summary.innerText();
      assert.equal(await summary.getAttribute("data-partial"), String(partial));
      assert.equal(text.includes("Scan incomplete"), partial);
      assert.equal(text.includes("online AI check"), Boolean(legacy || (status && status !== "ok")));
      assert.equal(text.includes("faces or people"), Boolean(people));
      assert.equal(text.includes("No sensitive information detected"), !partial && !finding);
      assert.equal(await summary.locator("[data-level]").count(), finding ? 1 : 0);
      assert.equal(await page.locator('[role="status"] [data-partial]').count(), 1);
      assert.equal(await summary.locator("h2 svg").count(), 1);
      assert.ok(!(await page.locator("body").innerText()).includes(secret));
      if (finding) {
        const f = report.findings.find(h => h.type === finding);
        const severity = finding === "qr_code" ? "low" : "high";
        assert.ok(f?.box && f.severity === severity);
        assert.equal(await summary.locator("[data-level="+severity+"]").count(), 1);
        const frames = await page.locator(".box").evaluateAll(nodes => nodes.map(n =>
          ["left","top","width","height"].map(k=>parseFloat(n.style[k])/100)));
        assert.ok(frames.some(coords => coords.every((v,i)=>Math.abs(v-Object.values(f.box)[i])<.0001)));
      }
      assert.ok(await summary.evaluate(el => el.scrollWidth <= el.clientWidth+1 &&
        el.getBoundingClientRect().right <= innerWidth+1 && el.getBoundingClientRect().left >= -1));
      if (screenshot) await page.screenshot({ path: output+"/"+name+".png", fullPage: true });
      console.log(name, "OK");
    }

    await scan("local", undefined);
    await scan("empty", "ok");
    await scan("success", "ok", { finding: "passport" });
    await scan("people-only", "ok", { people: { person: "busy" }, screenshot: true });
    await scan("local-people", undefined, { people: { face: "failed" } });
    await scan("skipped", "skipped", { screenshot: true });
    await scan("skipped-busy", "skipped", { people: { person: "busy" }, screenshot: true });
    legacy = true;
    await scan("old-server", "ok", { screenshot: true });
    legacy = false;
    reject = true;
    await scan("http-error", "failed");
    reject = false;
    await scan("retry-local", undefined);
    for (const width of [320,375,768,1280,1440]) {
      await page.setViewportSize({ width, height: 940 });
      await page.evaluate(() => document.documentElement.dir = "ltr");
      await scan("failed-"+width, "failed", { screenshot: true });
      await page.evaluate(() => document.documentElement.dir = "rtl");
      await scan("combined-"+width, "failed", { people: { face: "failed" }, screenshot: true });
    }
    await scan("phone-failed", "failed", { image: phone, finding: "phone", screenshot: true });
    await scan("qr-failed", "failed", {
      image: Buffer.from(await qr.image.arrayBuffer()), finding: "qr_code", screenshot: true,
    });
    await scan("retry-ok", "ok");
    assert.equal(errors.length, 0);
  } finally {
    await browser.close();
    close();
  }
}
check().then(() => process.exit(0), e => {
  console.error("Check failed", stage, e.name, e.stack?.match(/check-vision-browser\.js:\d+/)?.[0]);
  process.exit(1);
});
