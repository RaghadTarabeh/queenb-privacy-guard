import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { detectorWorker } from "../src/services/detectorWorker.js";

test("queue caps, reuses, then retires failed and idle workers", async () => {
  let opened = 0, closed = 0;
  const use = detectorWorker(async () => ({
    id: ++opened, terminate() { closed++; },
  }), { idleMs: 25 });
  const first = use(w => wait(10, w.id));
  const second = use(w => w.id);
  await assert.rejects(use(() => 0), { status: 503 });
  assert.deepEqual(await Promise.all([first, second]), [1, 1]);
  await assert.rejects(use(() => { throw Error("private"); }), /Local detector unavailable/);
  assert.equal(await use(w => w.id), 2);
  await wait(60);
  assert.equal(closed, 2);
});

test("late initialization and stalled jobs time out and release their workers", async () => {
  let opened = 0, closed = 0;
  const use = detectorWorker(async () => {
    if (++opened === 1) await wait(90);
    return { terminate() { closed++; } };
  }, { timeoutMs: 30 });
  await assert.rejects(use(() => 0), { status: 504 });
  await assert.rejects(use(() => new Promise(() => {})), { status: 504 });
  assert.equal(await use(() => "recovered"), "recovered");
  await wait(100);
  assert.equal(closed, 2);
});
