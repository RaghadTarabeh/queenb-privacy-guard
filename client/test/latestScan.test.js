import test from "node:test";
import assert from "node:assert/strict";
import { latestScan } from "../src/utils/latestScan.js";

test("a newer scan makes the older one stale and cancels its request", () => {
  const next = latestScan();
  const first = next();
  assert.equal(first.isCurrent(), true);
  assert.equal(first.signal.aborted, false);

  const second = next();
  assert.equal(first.isCurrent(), false);
  assert.equal(first.signal.aborted, true);
  assert.equal(second.isCurrent(), true);
  assert.equal(second.signal.aborted, false);
});

test("a late reply from an older photo cannot replace the newer report", async () => {
  // Regression: photo A answered after photo B, and A's findings were shown on B.
  const next = latestScan();
  let shown = null;
  async function select(name, delay) {
    const scan = next();
    const report = await new Promise(resolve => setTimeout(() => resolve({ photo: name }), delay));
    if (scan.isCurrent()) shown = report;
  }
  await Promise.all([select("A", 30), select("B", 5)]);
  assert.deepEqual(shown, { photo: "B" });
});

test("separate scan sequences do not affect each other", () => {
  const one = latestScan()();
  const other = latestScan()();
  assert.equal(one.isCurrent(), true);
  assert.equal(other.isCurrent(), true);
});
