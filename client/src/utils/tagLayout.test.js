import { describe, expect, it } from "vitest";
import { crowdedTags } from "./tagLayout.js";

const rect = (left, top, width = 80, height = 14) =>
  ({ left, top, right: left + width, bottom: top + height });

describe("crowdedTags", () => {
  it("shows every tag that has room", () => {
    expect(crowdedTags([rect(0, 0), rect(0, 20), rect(100, 0)]).size).toBe(0);
  });

  it("hides a tag that would cover an earlier one", () => {
    expect([...crowdedTags([rect(0, 0), rect(40, 8), rect(0, 40)])]).toEqual([1]);
  });

  it("does not let a hidden tag hide others", () => {
    expect([...crowdedTags([rect(0, 0), rect(0, 10), rect(0, 20)])]).toEqual([1]);
  });
});
