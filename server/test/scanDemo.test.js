import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setup, blank } from "./fixtures/visionHarness.js";
import { post, imageForm } from "./fixtures/scanHttp.js";

const { origin, state, close } = await setup({ provider: "mock" });
after(close);

test("demo mode rejects invalid images before returning demo findings or saving", async () => {
  await post(origin, imageForm("invalid"), 400, "The image could not be decoded.");
  assert.equal(state.writes.length, 0);
  const form = imageForm(blank);
  form.append("allowExternalAI", "true");
  const report = await post(origin, form);
  assert.equal(report.metadata.coverage.vision, "skipped");
  assert.equal(state.calls, 0);
  assert.ok(report.findings.length && report.findings.every(f => f.demo));
});
