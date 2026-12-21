/**
 * Privacy Advisor Retry Service tests.
 *
 * Tests duplicate processing prevention,
 * cooldown behavior and category isolation.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

// Load a fresh service instance for each test.
async function loadService(t, cooldown) {
  const original =
    process.env.ADVISOR_AI_RETRY_COOLDOWN_MS;

  t.after(() => {
    if (original === undefined) {
      delete process.env.ADVISOR_AI_RETRY_COOLDOWN_MS;
    } else {
      process.env.ADVISOR_AI_RETRY_COOLDOWN_MS =
        original;
    }
  });

  if (cooldown === undefined) {
    delete process.env.ADVISOR_AI_RETRY_COOLDOWN_MS;
  } else {
    process.env.ADVISOR_AI_RETRY_COOLDOWN_MS =
      String(cooldown);
  }

  t.mock.timers.enable({
    apis: ["Date"],
    now: 1000000,
  });

  return import(
    `../src/services/advisorRetryService.js?test=${encodeURIComponent(t.name)}`
  );
}

test("allows processing a valid risk type", async t => {
  const { tryStartAdvice } = await loadService(t);

  assert.equal(tryStartAdvice("phone"), true);
});

test("blocks duplicate processing", async t => {
  const { tryStartAdvice } = await loadService(t);

  assert.equal(tryStartAdvice("phone"), true);
  assert.equal(tryStartAdvice("phone"), false);
});

test("releases category after successful processing", async t => {
  const { tryStartAdvice, finishAdvice } =
    await loadService(t);

  assert.equal(tryStartAdvice("phone"), true);

  finishAdvice("phone", true);

  assert.equal(tryStartAdvice("phone"), true);
});

test("blocks retry immediately after failure", async t => {
  const { tryStartAdvice, finishAdvice } =
    await loadService(t);

  assert.equal(tryStartAdvice("phone"), true);

  finishAdvice("phone", false);

  assert.equal(tryStartAdvice("phone"), false);
});

test("allows retry after default cooldown", async t => {
  const { tryStartAdvice, finishAdvice } =
    await loadService(t);

  assert.equal(tryStartAdvice("phone"), true);

  finishAdvice("phone", false);

  t.mock.timers.tick(299999);

  assert.equal(tryStartAdvice("phone"), false);

  t.mock.timers.tick(1);

  assert.equal(tryStartAdvice("phone"), true);
});

test("supports configurable cooldown", async t => {
  const { tryStartAdvice, finishAdvice } =
    await loadService(t, 1000);

  assert.equal(tryStartAdvice("phone"), true);

  finishAdvice("phone", false);

  t.mock.timers.tick(999);

  assert.equal(tryStartAdvice("phone"), false);

  t.mock.timers.tick(1);

  assert.equal(tryStartAdvice("phone"), true);
});

test("processes different categories independently", async t => {
  const { tryStartAdvice, finishAdvice } =
    await loadService(t);

  assert.equal(tryStartAdvice("phone"), true);
  assert.equal(tryStartAdvice("address"), true);

  finishAdvice("phone", false);
  finishAdvice("address", true);

  assert.equal(tryStartAdvice("phone"), false);
  assert.equal(tryStartAdvice("address"), true);
});

test("rejects unsupported risk types", async t => {
  const { tryStartAdvice } = await loadService(t);

  assert.equal(tryStartAdvice("unknown_type"), false);
  assert.equal(tryStartAdvice(""), false);
  assert.equal(tryStartAdvice(null), false);
  assert.equal(tryStartAdvice(undefined), false);
});

test("ignores finishing a category that was not started", async t => {
  const { tryStartAdvice, finishAdvice } =
    await loadService(t);

  finishAdvice("phone", false);

  assert.equal(tryStartAdvice("phone"), true);
});

test("missing success flag is treated as failure", async t => {
  const { tryStartAdvice, finishAdvice } =
    await loadService(t);

  assert.equal(tryStartAdvice("phone"), true);

  finishAdvice("phone");

  assert.equal(tryStartAdvice("phone"), false);
});

for (const invalid of [
  "0",
  "-100",
  "invalid",
  "1.5",
  "86400001",
]) {
  test(`invalid cooldown ${invalid} uses default`, async t => {
    const { tryStartAdvice, finishAdvice } =
      await loadService(t, invalid);

    assert.equal(tryStartAdvice("phone"), true);

    finishAdvice("phone", false);

    t.mock.timers.tick(299999);

    assert.equal(tryStartAdvice("phone"), false);

    t.mock.timers.tick(1);

    assert.equal(tryStartAdvice("phone"), true);
  });
}