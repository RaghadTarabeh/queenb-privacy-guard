import { describe, expect, it } from "vitest";
import { getFrameTimestamps } from "./videoFrames.js";

describe("getFrameTimestamps", () => {
  it.each([
    [0.5, [0]],
    [2, [0, 1]],
    [2.5, [0, 1, 2]],
    [15, Array.from({ length: 15 }, (_, second) => second)],
  ])("samples whole seconds before the end of a %s-second video", (duration, expected) => {
    expect(getFrameTimestamps(duration)).toEqual(expected);
  });

  it.each([15, 15.04, 15.5])("accepts %s seconds and samples no more than 15 frames", (duration) => {
    expect(getFrameTimestamps(duration)).toEqual(
      Array.from({ length: 15 }, (_, second) => second),
    );
  });

  it("rejects a video longer than 15.5 seconds", () => {
    expect(() => getFrameTimestamps(15.6)).toThrow("longer than 15 seconds");
  });

  it.each([0, -1, Infinity, NaN])("rejects an unreadable duration: %s", (duration) => {
    expect(() => getFrameTimestamps(duration)).toThrow("no readable duration");
  });
});
