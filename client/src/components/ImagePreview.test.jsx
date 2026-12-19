import { describe, expect, it } from "vitest";
import { createManualArea } from "./ImagePreview.jsx";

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
