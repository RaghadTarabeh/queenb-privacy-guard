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

it("errors carry a code that the page can translate", async () => {
  const { getHistory, getStats } = await import("./historyApi.js");
  fetch.mockRejectedValueOnce(new TypeError("offline"));
  await expect(getHistory()).rejects.toMatchObject({ code: "unreachable" });
  fetch.mockResolvedValueOnce(Response.json({ error: "private details" }, { status: 503 }));
  await expect(getStats()).rejects.toMatchObject({ code: "unavailable" });
});

it("a real scan request sends no history headers after opting out, even with a stale saved value", async () => {
  const { setSaveHistory } = await import("../utils/historyPreference.js");
  const { scanImage } = await import("./scanApi.js");
  const historyHeadersSent = () => {
    const headers = new Headers(fetch.mock.lastCall[1].headers);
    return [headers.get("X-Save-History"), headers.has("X-Anonymous-Client-ID")];
  };
  const scan = (options) => scanImage(new Blob(["x"], { type: "image/png" }), options).catch(() => {});

  setSaveHistory(true);
  await scan();
  expect(historyHeadersSent()).toEqual(["true", true]);

  await scan({ saveHistory: false });
  expect(historyHeadersSent()).toEqual([null, false]);
  expect(fetch.mock.lastCall[1].body.get("saveHistory")).toBe("false");

  localStorage.setItem = () => { throw new Error("full"); };
  setSaveHistory(false);
  expect(store["save-history"]).toBe("true");
  await scan();
  expect(historyHeadersSent()).toEqual([null, false]);
  expect(fetch.mock.lastCall[1].body.has("saveHistory")).toBe(false);
});
