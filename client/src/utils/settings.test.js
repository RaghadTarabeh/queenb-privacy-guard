import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, normalizeSettings, saveSettings } from "./settings.js";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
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
  it("returns defaults when the settings endpoint is unavailable", async () => {
    fetch.mockResolvedValue({ ok: false });
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it("sends the anonymous client id header", async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: vi.fn(async () => DEFAULT_SETTINGS),
    });

    await loadSettings();
    expect(fetch.mock.calls[0][1]).toEqual({
      headers: {
        "X-Anonymous-Client-ID": expect.any(String),
      },
    });
  });

  it("returns defaults for an invalid JSON response", async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: vi.fn(async () => { throw new Error("invalid JSON"); }),
    });
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it("loads and normalizes valid server settings", async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: vi.fn(async () => ({
        defaultLevel: "strong",
        skipTypes: ["phone"],
        unknown: "ignored",
      })),
    });
    await expect(loadSettings()).resolves.toEqual({
      defaultLevel: "strong",
      skipTypes: ["phone"],
    });
  });
});

describe("saveSettings", () => {
  it("saves normalized settings", async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: vi.fn(async () => ({
        defaultLevel: "light",
        skipTypes: ["screen"],
      })),
    });

    await expect(saveSettings({
      defaultLevel: "light",
      skipTypes: ["screen"],
    })).resolves.toEqual({
      defaultLevel: "light",
      skipTypes: ["screen"],
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Anonymous-Client-ID": expect.any(String),
      },
    });
  });

  it("does not write invalid skipTypes", async () => {
    await expect(saveSettings({ defaultLevel: "strong", skipTypes: "face" }))
      .rejects.toThrow("Invalid settings");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects when the settings endpoint cannot be written", async () => {
    fetch.mockResolvedValue({ ok: false });

    await expect(saveSettings({ defaultLevel: "strong", skipTypes: [] }))
      .rejects.toThrow("Can't save settings.");
  });
});
