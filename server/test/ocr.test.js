import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Isolate Tesseract's long-lived workers from the test runner.
test("synthetic OCR images", () => {
  const child = spawnSync(process.execPath, [fileURLToPath(new URL("./fixtures/images.js", import.meta.url))],
    { encoding: "utf8", timeout: 120000 });
  console.log(child.stdout);
  assert.equal(child.status, 0);
});
