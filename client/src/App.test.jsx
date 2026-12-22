import { describe, expect, it } from "vitest";
import {
  clearAllAreaHistory,
  createDetectedAreas,
  pushAreaHistory,
  undoAreaHistory,
} from "./App.jsx";

describe("createDetectedAreas", () => {
  it("uses the supplied level and keeps the finding type separate", () => {
    const areas = createDetectedAreas([
      { type: "face", label: "Visible face", box: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 } },
    ], "light", []);

    expect(areas).toEqual([{
      id: "auto-0",
      box: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
      type: "Visible face",
      findingType: "face",
      source: "auto",
      level: "light",
      blurred: true,
    }]);
  });

  it("marks skipped finding types as not blurred", () => {
    const [area] = createDetectedAreas([
      { type: "license_plate", label: "Car license plate", box: { x: 0, y: 0, width: 1, height: 1 } },
    ], "solid", ["license_plate"]);

    expect(area.blurred).toBe(false);
  });

  it("uses skipTypes to leave matching findings unblurred", () => {
    const findings = [
      { box: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }, type: "face", label: "Face" },
      { box: { x: 0.5, y: 0.6, width: 0.2, height: 0.1 }, type: "phone", label: "Phone" },
    ];

    const areas = createDetectedAreas(findings, "strong", ["face"]);

    expect(areas.map(({ blurred }) => blurred)).toEqual([false, true]);
  });

  it("ignores findings without a box", () => {
    expect(createDetectedAreas([{ type: "gps", label: "Location" }], "strong", []))
      .toEqual([]);
  });

  it("omits missing boxes while preserving findings with boxes", () => {
    const box = { x: 0.2, y: 0.3, width: 0.4, height: 0.5 };
    const areas = createDetectedAreas([
      { type: "gps", label: "GPS" },
      { box, type: "phone", label: "Phone" },
    ]);

    expect(areas).toHaveLength(1);
    expect(areas[0].box).toBe(box);
  });

  it("handles broken skipTypes safely", () => {
    const [area] = createDetectedAreas([
      { type: "face", label: "Visible face", box: { x: 0, y: 0, width: 1, height: 1 } },
    ], "strong", null);

    expect(area.blurred).toBe(true);
  });
});

describe("area history", () => {
  const original = [{ id: "auto-0" }];
  const changed = [{ id: "manual-0" }];

  it("pushes a snapshot when areas change", () => {
    expect(pushAreaHistory(original, [], changed)).toEqual({
      areas: changed,
      history: [original],
    });
  });

  it("undoes the latest snapshot and removes it", () => {
    expect(undoAreaHistory(changed, [original])).toEqual({
      areas: original,
      history: [],
    });
  });

  it("does nothing when undo has no history", () => {
    expect(undoAreaHistory(original, [])).toEqual({
      areas: original,
      history: [],
    });
  });

  it("clears areas and stores the previous snapshot", () => {
    expect(clearAllAreaHistory(original, [])).toEqual({
      areas: [],
      history: [original],
    });
  });

  it("Clear all removes all areas and saves them in history", () => {
    const areas = [{ id: "manual-0", blurred: true }];

    expect(clearAllAreaHistory(areas, [])).toEqual({
      areas: [],
      history: [areas],
    });
  });

  it("restores areas after Clear all is undone", () => {
    const areas = [{ id: "manual-0", blurred: true }];
    const cleared = clearAllAreaHistory(areas, []);

    expect(undoAreaHistory(cleared.areas, cleared.history)).toEqual({
      areas,
      history: [],
    });
  });

  it("does nothing when clear all sees no areas", () => {
    expect(clearAllAreaHistory([], [[{ id: "old" }]])).toEqual({
      areas: [],
      history: [[{ id: "old" }]],
    });
  });
});
