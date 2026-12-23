import { describe, expect, it, vi } from "vitest";
import { blurRegion, createExportBlob } from "./blur.js";

function createStripe(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = x % 2 === 0 ? 255 : 0;
      const index = (y * width + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }
  return data;
}

function luminanceSpread(data, width, rect) {
  const left = rect.x;
  const right = rect.x + rect.width;
  let min = 255;
  let max = 0;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = left; x < right; x++) {
      const index = (y * width + x) * 4;
      const luminance = 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
      min = Math.min(min, luminance);
      max = Math.max(max, luminance);
    }
  }
  return max - min;
}

describe("blurRegion", () => {
  it.each([
    ["light", 64],
    ["strong", 128],
    ["strong", 200],
  ])("preserves a uniform %s region at intensity %i", (level, intensity) => {
    const width = 40;
    const height = 30;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < data.length; index += 4) {
      data[index] = intensity;
      data[index + 1] = intensity;
      data[index + 2] = intensity;
      data[index + 3] = 255;
    }
    const rect = { x: 5, y: 5, width: 30, height: 20 };
    const result = blurRegion(data, width, height, rect, level);

    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        const index = (y * width + x) * 4;
        expect(result[index]).toBe(intensity);
        expect(result[index + 1]).toBe(intensity);
        expect(result[index + 2]).toBe(intensity);
        expect(result[index + 3]).toBe(255);
      }
    }
  });

  it("preserves channel averages in a patterned light region", () => {
    const width = 24;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        data[index] = x % 2 === 0 ? 220 : 20;
        data[index + 1] = y % 2 === 0 ? 180 : 60;
        data[index + 2] = (x + y) % 2 === 0 ? 200 : 40;
        data[index + 3] = 255;
      }
    }
    const rect = { x: 4, y: 3, width: 16, height: 14 };
    const result = blurRegion(data, width, height, rect, "light");
    let before = [0, 0, 0];
    let after = [0, 0, 0];
    let count = 0;
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        const index = (y * width + x) * 4;
        before[0] += data[index];
        before[1] += data[index + 1];
        before[2] += data[index + 2];
        after[0] += result[index];
        after[1] += result[index + 1];
        after[2] += result[index + 2];
        count++;
      }
    }
    for (let channel = 0; channel < 3; channel++) {
      expect(after[channel] / count).toBeCloseTo(before[channel] / count, 0);
    }
  });

  it("changes only pixels inside the region", () => {
    const width = 20;
    const height = 12;
    const data = createStripe(width, height);
    const rect = { x: 5, y: 3, width: 8, height: 6 };
    const result = blurRegion(data, width, height, rect, "strong");

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height) continue;
        const index = (y * width + x) * 4;
        expect(result[index]).toBe(data[index]);
        expect(result[index + 1]).toBe(data[index + 1]);
        expect(result[index + 2]).toBe(data[index + 2]);
        expect(result[index + 3]).toBe(data[index + 3]);
      }
    }
  });

  it.each([1200, 4000])("strongly reduces stripe spread at %ipx", (size) => {
    const height = 400;
    const data = createStripe(size, height);
    const rect = { x: 20, y: 20, width: size - 40, height: height - 40 };
    const before = luminanceSpread(data, size, rect);
    const result = blurRegion(data, size, height, rect, "strong");
    const after = luminanceSpread(result, size, rect);

    expect(before / after).toBeGreaterThan(10);
  });

  it.each([1200, 4000])("solid flat fill reduces stripe spread at %ipx", (size) => {
    const height = 400;
    const data = createStripe(size, height);
    const rect = { x: 20, y: 20, width: size - 40, height: height - 40 };
    const before = luminanceSpread(data, size, rect);
    const result = blurRegion(data, size, height, rect, "solid");
    const after = luminanceSpread(result, size, rect);

    expect(before / after).toBeGreaterThan(100);
  });

  it("solid fills the region with one average color", () => {
    const width = 12;
    const height = 8;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        data[index] = x * 20;
        data[index + 1] = y * 30;
        data[index + 2] = 100;
        data[index + 3] = 255;
      }
    }
    const rect = { x: 2, y: 2, width: 6, height: 4 };
    const result = blurRegion(data, width, height, rect, "solid");
    const first = (rect.y * width + rect.x) * 4;
    const color = [result[first], result[first + 1], result[first + 2]];

    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        const index = (y * width + x) * 4;
        expect([result[index], result[index + 1], result[index + 2]]).toEqual(color);
      }
    }
  });
});

describe("createExportBlob", () => {
  it("creates a full-resolution JPEG blob", async () => {
    const blob = new Blob(["image"], { type: "image/jpeg" });
    const drawImage = vi.fn();
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage }),
      toBlob: vi.fn((callback) => callback(blob)),
    };
    vi.stubGlobal("document", { createElement: () => canvas });

    try {
      const image = { naturalWidth: 8, naturalHeight: 6 };
      await expect(createExportBlob(image, [])).resolves.toBe(blob);
      expect(canvas.width).toBe(8);
      expect(canvas.height).toBe(6);
      expect(drawImage).toHaveBeenCalledWith(image, 0, 0, 8, 6);
      expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.92);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects when the browser cannot encode the image", async () => {
    const canvas = {
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob: (callback) => callback(null),
    };
    vi.stubGlobal("document", { createElement: () => canvas });

    try {
      await expect(createExportBlob({ naturalWidth: 1, naturalHeight: 1 }, []))
        .rejects.toThrow("Could not create image export");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
