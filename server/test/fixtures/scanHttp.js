import assert from "node:assert/strict";

export function imageForm(bytes, type = "image/png", field = "image") {
  const form = new FormData();
  form.append(field, new Blob([bytes], { type }), "synthetic");
  return form;
}

export async function post(origin, body, status = 200, error, options = {}) {
  const response = await fetch(origin + "/api/scans", {
    method: "POST", body, signal: AbortSignal.timeout(15000), ...options,
  });
  assert.match(response.headers.get("content-type"), /^application\/json/);
  assert.equal(response.status, status);
  const data = await response.json();
  if (error) assert.deepEqual(data, { error });
  else {
    assert.ok(["safe", "low", "medium", "high"].includes(data.riskLevel));
    assert.ok(Array.isArray(data.findings));
    assert.ok(data.metadata);
    for (const { box, confidence } of data.findings) {
      if (confidence !== undefined) assert.ok(Number.isFinite(confidence) && confidence >= 0 && confidence <= 1);
      if (box) {
        const { x, y, width, height } = box;
        assert.ok([x,y,width,height].every(Number.isFinite));
        assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= 1 && y + height <= 1);
      }
    }
  }
  return data;
}
