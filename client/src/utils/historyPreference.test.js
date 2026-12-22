import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "save-history";
const ID_KEY = "anonymous-client-id";
let store;
let storage;

beforeEach(() => {
  store = {};
  storage = {
    getItem: vi.fn((key) => store[key] ?? null),
    setItem: vi.fn((key, value) => { store[key] = String(value); }),
    removeItem: vi.fn((key) => { delete store[key]; }),
  };
  vi.stubGlobal("localStorage", storage);
  vi.resetModules(); // a fresh import = a page reload
});
afterEach(() => vi.unstubAllGlobals());

const blocked = () => { throw new DOMException("blocked", "SecurityError"); };
const full = () => { throw new DOMException("full", "QuotaExceededError"); };
const loadPreference = () => import("./historyPreference.js");
const scanHeaders = async () => (await import("../api/historyApi.js")).historyHeaders();

describe("turning history off", () => {
  it("works at once when saving fails and the old 'on' value can still be read", async () => {
    const { getSaveHistory, setSaveHistory } = await loadPreference();
    setSaveHistory(true);
    storage.setItem.mockImplementation(full);
    storage.removeItem.mockImplementation(full);

    setSaveHistory(false);

    expect(store[KEY]).toBe("true"); // the stale value is really still there
    expect(getSaveHistory()).toBe(false);
    expect(await scanHeaders()).toEqual({});
  });

  it("beats an 'on' value that was already saved before this visit", async () => {
    store[KEY] = "true";
    storage.setItem.mockImplementation(full);
    storage.removeItem.mockImplementation(full);
    const { getSaveHistory, setSaveHistory } = await loadPreference();
    expect(getSaveHistory()).toBe(true);
    setSaveHistory(false);
    expect(getSaveHistory()).toBe(false);
    expect(await scanHeaders()).toEqual({});
  });

  it("removes the old value when it can't be overwritten, so a reload stays off", async () => {
    store[KEY] = "true";
    storage.setItem.mockImplementation(full);
    const { setSaveHistory } = await loadPreference();
    expect(setSaveHistory(false)).toBe(true);
    vi.resetModules();
    expect((await loadPreference()).getSaveHistory()).toBe(false);
  });

  it("is kept after a reload", async () => {
    const { setSaveHistory } = await loadPreference();
    setSaveHistory(true);
    expect(setSaveHistory(false)).toBe(true);
    vi.resetModules();
    expect((await loadPreference()).getSaveHistory()).toBe(false);
    expect(await scanHeaders()).toEqual({});
  });
});

describe("storage problems", () => {
  it("is off by default, also when storage is blocked or missing", async () => {
    expect((await loadPreference()).getSaveHistory()).toBe(false);
    storage.getItem.mockImplementation(blocked);
    vi.resetModules();
    expect((await loadPreference()).getSaveHistory()).toBe(false);
    vi.stubGlobal("localStorage", undefined);
    vi.resetModules();
    expect((await loadPreference()).getSaveHistory()).toBe(false);
  });

  it("never treats an unexpected value as on", async () => {
    for (const value of ["", "TRUE", "1", "null", "yes"]) {
      store[KEY] = value;
      vi.resetModules();
      expect((await loadPreference()).getSaveHistory()).toBe(false);
    }
  });

  it("works for this visit and reports that it wasn't saved when storage is blocked", async () => {
    storage.getItem.mockImplementation(blocked);
    storage.setItem.mockImplementation(blocked);
    storage.removeItem.mockImplementation(blocked);
    const { getSaveHistory, isSaveHistoryStored, setSaveHistory } = await loadPreference();
    expect(isSaveHistoryStored()).toBe(true); // nothing chosen yet, so nothing to warn about
    expect(setSaveHistory(true)).toBe(false);
    expect(isSaveHistoryStored()).toBe(false);
    expect(getSaveHistory()).toBe(true);
    expect(setSaveHistory(false)).toBe(false);
    expect(getSaveHistory()).toBe(false);
  });

  it("works the same way when localStorage doesn't exist", async () => {
    vi.stubGlobal("localStorage", undefined);
    const { getSaveHistory, setSaveHistory } = await loadPreference();
    expect(setSaveHistory(true)).toBe(false);
    expect(getSaveHistory()).toBe(true);
    expect(setSaveHistory(false)).toBe(false);
    expect(getSaveHistory()).toBe(false);
  });

  it("notices a write that silently did nothing", async () => {
    storage.setItem.mockImplementation(() => {});
    const { setSaveHistory } = await loadPreference();
    expect(setSaveHistory(true)).toBe(false);
  });

  it("turns history off when the saved choice is cleared or turned off in another tab", async () => {
    const { getSaveHistory, setSaveHistory } = await loadPreference();
    setSaveHistory(true);
    delete store[KEY];
    expect(getSaveHistory()).toBe(false);
    setSaveHistory(true);
    store[KEY] = "false";
    expect(getSaveHistory()).toBe(false);
  });
});

it("changing the choice never changes the ID shared with the settings", async () => {
  const { getAnonymousClientId } = await import("./anonymousClientId.js");
  const { setSaveHistory } = await loadPreference();
  const id = getAnonymousClientId();
  setSaveHistory(true);
  setSaveHistory(false);
  expect(store[ID_KEY]).toBe(id);
  expect(getAnonymousClientId()).toBe(id);
});
