import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSettings, putSettings, ScanError } from "../api/scanApi.js";
import { DEFAULT_SETTINGS, loadSettings, normalizeSettings, saveSettings } from "./settings.js";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mockRequestUntilAborted() {
  let requestSignal;
  fetch.mockImplementation((_url, { signal }) => {
    requestSignal = signal;
    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => {
        reject(new DOMException("The operation was aborted.", "AbortError"));
      }, { once: true });
    });
  });
  return () => requestSignal;
}

describe("anonymous client ID", () => {
  it("reuses the ID when localStorage throws and never calls Math.random", async () => {
    const storage = {
      getItem: vi.fn(() => { throw new Error("localStorage unavailable"); }),
      setItem: vi.fn(() => { throw new Error("localStorage unavailable"); }),
    };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "stable-client-id") });

    const random = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random must not be used");
    });

    try {
      await vi.resetModules();
      const api = await import("../api/scanApi.js");
      fetch.mockResolvedValue({
        ok: true,
        json: vi.fn(async () => DEFAULT_SETTINGS),
      });

      await api.getSettings();
      await api.putSettings(DEFAULT_SETTINGS);

      const clientIds = fetch.mock.calls.map(([, options]) =>
        options.headers["X-Anonymous-Client-ID"]);
      expect(clientIds).toEqual(["stable-client-id", "stable-client-id"]);
      expect(storage.getItem).toHaveBeenCalledOnce();
      expect(storage.setItem).toHaveBeenCalledOnce();
      expect(random).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
  });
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
      signal: expect.any(AbortSignal),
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

describe("settings request timeouts", () => {
  it("aborts a settings read and reports a timeout ScanError", async () => {
    vi.useFakeTimers();
    const getRequestSignal = mockRequestUntilAborted();

    const result = getSettings().catch((caught) => caught);
    await vi.advanceTimersByTimeAsync(5000);
    const error = await result;

    expect(getRequestSignal().aborted).toBe(true);
    expect(error).toBeInstanceOf(ScanError);
    expect(error.message).toBe("Loading settings timed out. Using the default settings.");
  });

  it("uses defaults when a settings read times out", async () => {
    vi.useFakeTimers();
    const getRequestSignal = mockRequestUntilAborted();

    const pending = loadSettings();
    await vi.advanceTimersByTimeAsync(5000);

    await expect(pending).resolves.toEqual(DEFAULT_SETTINGS);
    expect(getRequestSignal().aborted).toBe(true);
  });

  it("aborts a settings save and reports the failed save", async () => {
    vi.useFakeTimers();
    const getRequestSignal = mockRequestUntilAborted();

    const result = putSettings({ defaultLevel: "strong", skipTypes: [] })
      .catch((caught) => caught);
    await vi.advanceTimersByTimeAsync(5000);
    const error = await result;

    expect(getRequestSignal().aborted).toBe(true);
    expect(error).toBeInstanceOf(ScanError);
    expect(error.message).toBe("Can't save settings.");
  });
});
