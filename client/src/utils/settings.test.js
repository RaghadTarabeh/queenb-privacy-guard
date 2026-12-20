import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, normalizeSettings, saveSettings } from "./settings.js";

function createLocalStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((key) => values.has(key) ? values.get(key) : null),
    setItem: vi.fn((key, value) => values.set(key, value)),
  };
}

beforeEach(() => {
  delete globalThis.chrome;
});

afterEach(() => {
  delete globalThis.localStorage;
  delete globalThis.chrome;
});

describe("normalizeSettings", () => {
  it("uses defaults for missing, null, and array values", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings([])).toEqual(DEFAULT_SETTINGS);
  });

  it("ignores unknown fields and preserves valid known fields", () => {
    expect(normalizeSettings({
      defaultLevel: "light",
      skipTypes: ["face", "license_plate"],
      unknown: true,
    })).toEqual({
      defaultLevel: "light",
      skipTypes: ["face", "license_plate"],
    });
  });

  it("falls back on unknown levels and invalid skipTypes", () => {
    expect(normalizeSettings({ defaultLevel: "extreme", skipTypes: [] }))
      .toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ defaultLevel: "strong", skipTypes: "face" }))
      .toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ defaultLevel: "strong", skipTypes: ["face", 42] }))
      .toEqual(DEFAULT_SETTINGS);
  });
});

describe("loadSettings", () => {
  it("returns defaults when local storage is missing", async () => {
    globalThis.localStorage = createLocalStorage();
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it("returns defaults for corrupt JSON", async () => {
    globalThis.localStorage = createLocalStorage({ settings: "{bad json" });
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it("loads and normalizes valid stored settings", async () => {
    globalThis.localStorage = createLocalStorage({
      settings: JSON.stringify({
        defaultLevel: "strong",
        skipTypes: ["phone"],
        unknown: "ignored",
      }),
    });
    await expect(loadSettings()).resolves.toEqual({
      defaultLevel: "strong",
      skipTypes: ["phone"],
    });
  });

  it("returns defaults for missing Chrome storage", async () => {
    globalThis.chrome = {
      storage: { local: { get: vi.fn(async () => ({})) } },
    };
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });
});

describe("saveSettings", () => {
  it("saves normalized settings", async () => {
    const storage = createLocalStorage();
    globalThis.localStorage = storage;

    await expect(saveSettings({
      defaultLevel: "light",
      skipTypes: ["screen"],
    })).resolves.toEqual({
      defaultLevel: "light",
      skipTypes: ["screen"],
    });
    expect(storage.setItem).toHaveBeenCalledOnce();
  });

  it("does not write invalid skipTypes", async () => {
    const storage = createLocalStorage();
    globalThis.localStorage = storage;

    await expect(saveSettings({ defaultLevel: "strong", skipTypes: "face" }))
      .rejects.toThrow("Invalid settings");
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("rejects when local storage cannot be written", async () => {
    globalThis.localStorage = {
      setItem: vi.fn(() => { throw new Error("storage unavailable"); }),
    };

    await expect(saveSettings({ defaultLevel: "strong", skipTypes: [] }))
      .rejects.toThrow("storage unavailable");
  });
});
