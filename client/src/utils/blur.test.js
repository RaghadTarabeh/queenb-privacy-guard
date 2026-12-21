import { describe, expect, it } from "vitest";
import { blurRegion } from "./blur.js";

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
