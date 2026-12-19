// Optional local Chrome test. Use an isolated dev server with DB and Vision
// disabled and playwright-core available via NODE_PATH.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const sharp = require("sharp");

let stage = "setup";
async function check() {
  const { development, renderContact } = await import("./contactFixtures.js");
  const browser = await chromium.launch({ channel: "chrome", headless: true,
    args: ["--disable-background-networking"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
    const errors = [];
    page.on("pageerror", () => errors.push("page error"));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.hostname === "localhost" ? route.continue() : route.abort();
    });
    const health = page.waitForResponse(r => r.url().endsWith("/api/health"));
    await page.goto("http://localhost:5173");
    assert.equal((await (await health).json()).visionAvailable, false);
    for (const id of ["red-9","red-10","var-7","red-12","red-9"]) {
      stage = id;
      const f = development.find(item => item.id === id);
      const { image, truth, width, height } = await renderContact(f);
      const pending = page.waitForResponse(r => r.url().endsWith("/api/scans"));
      await page.locator("input[type=file]").setInputFiles({
        name: id+"."+f.format, mimeType: "image/"+f.format, buffer: image,
      });
      const response = await pending;
      assert.equal(response.status(), 200);
      const report = await response.json();
      assert.ok(!report.scanId);
      const phones = report.findings.filter(h => h.type === "phone");
      assert.equal(phones.length, truth.length);
      assert.ok(phones.every(h => h.severity === "high" && h.text === "Phone number"));
      const boxes = report.findings.filter(h => h.box);
      await page.waitForFunction(n => document.querySelectorAll(".box").length === n &&
        document.body.innerText.includes("Phone number"), boxes.length);
      const text = await page.locator("body").innerText();
      assert.ok(text.includes("•••-•••-••••"));
      for (const value of f.values) assert.ok(!(text+JSON.stringify(report)).includes(value));
      const aligned = await page.locator(".box").evaluateAll((nodes, hits) =>
        nodes.every((node, i) => {
          const b = hits[i].box;
          return node.ariaLabel.includes("solid blur") && [b.x,b.y,b.width,b.height].every((v,j) =>
            Math.abs(parseFloat(node.style[["left","top","width","height"][j]]) / 100 - v) < .0001);
        }), boxes);
      assert.ok(aligned);
      stage = id+" download";
      const pendingDownload = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download safe photo" }).click();
      const download = await pendingDownload;
      const saved = await sharp(await download.path()).metadata();
      assert.equal(saved.format,"jpeg");
      assert.equal(saved.width,width);
      assert.equal(saved.height,height);
      await download.delete();
      console.log(id, response.status(), phones.length, "phone regions, masked report, aligned blur and JPEG OK");
    }
    assert.equal(errors.length,0);
  } finally {
    await browser.close();
  }
}
check().catch(error => {
  console.error("Browser check failed", stage, error.name, error.stack?.match(/check-contact-browser\.cjs:\d+/)?.[0]);
  process.exitCode = 1;
});
