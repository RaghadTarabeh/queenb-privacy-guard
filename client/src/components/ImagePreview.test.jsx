import { describe, expect, it } from "vitest";
import { boxTagClass, createManualArea } from "./ImagePreview.jsx";

describe("createManualArea", () => {
  it("uses the supplied default level and starts blurred", () => {
    const box = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
    expect(createManualArea(box, "manual-0", "light")).toEqual({
      id: "manual-0",
      box,
      type: "Manual area",
      source: "manual",
      level: "light",
      blurred: true,
    });
  });
});

describe("boxTagClass", () => {
  it("keeps tags inside the photo", () => {
    expect(boxTagClass({ x: 0.1, y: 0.3, width: 0.2 })).toBe("box-tag");
    expect(boxTagClass({ x: 0.1, y: 0.02, width: 0.2 })).toBe("box-tag is-below");
    expect(boxTagClass({ x: 0.7, y: 0.3, width: 0.2 })).toBe("box-tag is-right");
  });
});
