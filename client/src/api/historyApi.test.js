import { afterEach, beforeEach, expect, it, vi } from "vitest";

let store;
beforeEach(() => {
  store = {};
  vi.stubGlobal("localStorage", {
    getItem: (key) => store[key] ?? null,
    setItem: (key, value) => { store[key] = value; },
  });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ scans: [], defaultLevel: "solid", skipTypes: [] })));
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

it("history is off by default and a scan then sends no ID", async () => {
  const { historyHeaders } = await import("./historyApi.js");
  expect(historyHeaders()).toEqual({});
  expect(store).toEqual({});
});

it("settings and history use the same ID, and saving settings does not turn history on", async () => {
  const { getHistory, historyHeaders } = await import("./historyApi.js");
  const { putSettings } = await import("./scanApi.js");
  await putSettings({ defaultLevel: "solid", skipTypes: [] });
  expect(historyHeaders()).toEqual({});
  await getHistory();
  const [settingsId, historyId] = fetch.mock.calls.map(([, o]) => o.headers["X-Anonymous-Client-ID"]);
  expect(settingsId).toBeTruthy();
  expect(historyId).toBe(settingsId);

  const { setSaveHistory } = await import("../utils/historyPreference.js");
  setSaveHistory(true);
  expect(historyHeaders()).toEqual({ "X-Anonymous-Client-ID": settingsId, "X-Save-History": "true" });
});
