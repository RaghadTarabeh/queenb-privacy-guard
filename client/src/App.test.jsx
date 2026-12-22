import { describe, expect, it } from "vitest";
import {
  clearAllAreaState,
  createDetectedAreas,
  undoAreaState,
} from "./App.jsx";

describe("createDetectedAreas", () => {
  it("uses skipTypes to leave matching findings unblurred", () => {
    const findings = [
      { box: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }, type: "face", label: "Face" },
      { box: { x: 0.5, y: 0.6, width: 0.2, height: 0.1 }, type: "phone", label: "Phone" },
    ];

    const areas = createDetectedAreas(findings, "strong", ["face"]);

    expect(areas.map(({ blurred }) => blurred)).toEqual([false, true]);
  });

  it("applies the supplied default blur level to every detected area", () => {
    const box = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
    const areas = createDetectedAreas([{ box, type: "phone", label: "Phone" }], "light");

    expect(areas).toEqual([
      {
        id: "auto-0",
        box,
        type: "Phone",
        findingType: "phone",
        source: "auto",
        level: "light",
        blurred: true,
      },
    ]);
  });

  it("omits findings that do not have a box", () => {
    const box = { x: 0.2, y: 0.3, width: 0.4, height: 0.5 };
    const areas = createDetectedAreas([
      { type: "gps", label: "GPS" },
      { box, type: "phone", label: "Phone" },
    ]);

    expect(areas).toHaveLength(1);
    expect(areas[0].box).toBe(box);
  });
});

describe("Clear all and Undo area state", () => {
  it("Clear all removes all areas and saves them in history", () => {
    const areas = [{ id: "manual-0", blurred: true }];
    const history = [];

    expect(clearAllAreaState(areas, history)).toEqual({
      areas: [],
      history: [areas],
    });
  });

  it("Undo restores the previous areas and removes that history entry", () => {
    const previousAreas = [{ id: "manual-0", blurred: true }];
    const history = [previousAreas];

    expect(undoAreaState([], history)).toEqual({
      areas: previousAreas,
      history: [],
    });
  });
});
