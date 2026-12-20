// Optional Windows smoke test. Run against an isolated local npm run dev
// with AI and DB disabled, with playwright-core available via NODE_PATH.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

async function check() {
  const { barcodeScene, cases, safe } = await import("../test/fixtures/barcodeScene.js");
  const buffer = await barcodeScene();
  const browser = await chromium.launch({ channel: "chrome", headless: true,
    args: ["--disable-background-networking"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
    const logs = [];
    page.on("console", msg => logs.push(msg.text()));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.hostname === "localhost" ? route.continue() : route.abort();
    });
    const health = page.waitForResponse(r => r.url().endsWith("/api/health"));
    await page.goto("http://localhost:5173");
    assert.equal((await (await health).json()).visionAvailable, false);
    const pending = page.waitForResponse(r => r.url().endsWith("/api/scans"));
    await page.locator("input[type=file]").setInputFiles({ name: "codes.png", mimeType: "image/png", buffer });
    const response = await pending;
    assert.equal(response.status(), 200);
    const report = await response.json();
    safe(report);
    assert.ok(!report.scanId);
    const regions = report.findings.filter(f => f.box);
    assert.equal(regions.length, cases.length);
    assert.deepEqual(regions.map(f => f.type).sort(), cases.map(([type]) => type).sort());
    await page.waitForFunction(n => document.querySelectorAll(".box").length === n &&
      document.querySelector("canvas")?.width === 960, regions.length);
    const text = await page.locator("body").innerText();
    safe([text, logs, await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])]);
    for (const message of ["Code contents hidden", "Travel details hidden", "QR code with a link"]) {
      assert.ok(text.includes(message));
    }
    const frames = page.locator(".box");
    const matches = await frames.evaluateAll((nodes, boxes) => {
      const ctx = document.querySelector("canvas").getContext("2d");
      return nodes.every((node, i) => {
        const b = boxes[i];
        const aligned = [b.x, b.y, b.width, b.height].every((v,j) =>
          Math.abs(parseFloat(node.style[["left","top","width","height"][j]]) / 100 - v) < .0001);
        // Black/white symbols acquire intermediate grays after blurring.
        const pixels = ctx.getImageData(b.x*960, b.y*960, b.width*960, b.height*960).data;
        return aligned && node.ariaLabel.includes("solid blur") &&
          pixels.some((v,k) => k%4 === 0 && v > 15 && v < 240);
      });
    }, regions.map(f => f.box));
    assert.ok(matches);
    await frames.first().click();
    await page.getByRole("radio", { name: "Low" }).click();
    assert.ok((await frames.first().getAttribute("aria-label")).includes("light blur"));
    assert.equal(await frames.count(), cases.length);
    console.log("Real HTTP, React report, eight automatic blur regions and manual level change passed.");
  } finally {
    await browser.close();
  }
}
check().catch(error => {
  console.error("Browser check failed", error.name, error.stack?.match(/check-barcode-browser\.cjs:\d+/)?.[0]);
  process.exitCode = 1;
});
