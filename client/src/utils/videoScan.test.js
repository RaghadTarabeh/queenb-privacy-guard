import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/scanApi.js", () => ({ scanImage: vi.fn() }));
vi.mock("./videoFrames.js", () => ({ extractVideoFrames: vi.fn() }));

import { scanImage } from "../api/scanApi.js";
import { extractVideoFrames } from "./videoFrames.js";
import { groupVideoFindings, scanVideo, videoResultStatuses } from "./videoScan.js";

beforeEach(() => vi.resetAllMocks());

describe("groupVideoFindings", () => {
  it("groups the same type only across consecutive frames and keeps each frame's boxes", () => {
    const firstBox = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
    const secondBox = { x: 0.2, y: 0.3, width: 0.2, height: 0.3 };
    const result = groupVideoFindings([
      { timestamp: 0, findings: [{ type: "face", box: firstBox }] },
      { timestamp: 1, findings: [{ type: "face", box: secondBox }, { type: "phone" }] },
      { timestamp: 2, findings: [{ type: "phone", box: firstBox }] },
      { timestamp: 3, findings: [] },
      { timestamp: 4, findings: [{ type: "face", box: firstBox }] },
    ]);

    expect(result).toEqual({
      findings: [
        {
          type: "face",
          startTimestamp: 0,
          endTimestamp: 1,
          frames: [
            { timestamp: 0, boxes: [firstBox] },
            { timestamp: 1, boxes: [secondBox] },
          ],
        },
        {
          type: "phone",
          startTimestamp: 1,
          endTimestamp: 2,
          frames: [
            { timestamp: 1, boxes: [null] },
            { timestamp: 2, boxes: [firstBox] },
          ],
        },
        {
          type: "face",
          startTimestamp: 4,
          endTimestamp: 4,
          frames: [{ timestamp: 4, boxes: [firstBox] }],
        },
      ],
      failures: [],
    });
  });

  it("reports failed frames and starts a new group after a failure", () => {
    const box = { x: 0, y: 0, width: 0.5, height: 0.5 };
    expect(groupVideoFindings([
      { timestamp: 0, findings: [{ type: "face", box }] },
      { timestamp: 1, error: new Error("Frame scan failed") },
      { timestamp: 2, findings: [{ type: "face", box }] },
    ])).toEqual({
      findings: [
        { type: "face", startTimestamp: 0, endTimestamp: 0, frames: [{ timestamp: 0, boxes: [box] }] },
        { type: "face", startTimestamp: 2, endTimestamp: 2, frames: [{ timestamp: 2, boxes: [box] }] },
      ],
      failures: [{ timestamp: 1, error: "Frame scan failed" }],
    });
  });

  it("keeps the thumbnail from the first frame where a grouped finding appears", () => {
    const firstThumbnail = new Blob(["first"], { type: "image/jpeg" });
    const laterThumbnail = new Blob(["later"], { type: "image/jpeg" });
    const result = groupVideoFindings([
      { timestamp: 0, findings: [{ type: "face" }], thumbnail: firstThumbnail },
      { timestamp: 1, findings: [{ type: "face" }], thumbnail: laterThumbnail },
    ]);

    expect(result.findings[0].thumbnail).toBe(firstThumbnail);
  });

  it("keeps possible screens separate from confirmed screens", () => {
    const result = groupVideoFindings([
      { timestamp: 0, findings: [{ type: "screen", suggested: true }] },
      { timestamp: 1, findings: [{ type: "screen" }] },
    ]);

    expect(result.findings).toEqual([
      {
        type: "screen",
        suggested: true,
        startTimestamp: 0,
        endTimestamp: 0,
        frames: [{ timestamp: 0, boxes: [null] }],
      },
      {
        type: "screen",
        startTimestamp: 1,
        endTimestamp: 1,
        frames: [{ timestamp: 1, boxes: [null] }],
      },
    ]);
  });
});

describe("videoResultStatuses", () => {
  it.each([
    [{ findings: [], failures: [{ timestamp: 0 }], successfulFrameCount: 0, cancelled: false }, ["couldNotCheck"]],
    [{ findings: [], failures: [{ timestamp: 0 }], successfulFrameCount: 1, cancelled: false }, ["partial"]],
    [{ findings: [], failures: [], successfulFrameCount: 1, cancelled: false }, ["none"]],
    [{ findings: [{ type: "face" }], failures: [], successfulFrameCount: 1, cancelled: false }, []],
    [{ findings: [], failures: [], successfulFrameCount: 0, cancelled: true }, ["cancelled"]],
    [{ findings: [], failures: [{ timestamp: 0 }], successfulFrameCount: 1, cancelled: true }, ["cancelled", "partial"]],
  ])("maps scan outcome to %s", (result, expected) => {
    expect(videoResultStatuses(result)).toEqual(expected);
  });
});

describe("scanVideo", () => {
  it("marks incomplete frames partial, omits the warning, and keeps real findings", async () => {
    const box = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
    extractVideoFrames.mockResolvedValue([
      { timestamp: 0, blob: new Blob(["frame"], { type: "image/jpeg" }) },
    ]);
    scanImage.mockResolvedValue({
      riskLevel: "high",
      metadata: { peopleDetection: { face: "failed", person: "ok" } },
      findings: [
        { type: "other", label: "Incomplete scan", tip: "Some checks were incomplete." },
        { type: "phone", box },
      ],
    });

    const result = await scanVideo(new Blob(["video"]));

    expect(result.findings.map(finding => finding.type)).toEqual(["phone"]);
    expect(result.incomplete).toBe(true);
    expect(videoResultStatuses(result)).toEqual(["partial"]);
    expect(videoResultStatuses({
      ...result, findings: [], incomplete: true,
    })).not.toContain("none");
  });

  it("scans frames in order without history or Vision and reports failures", async () => {
    const firstBlob = new Blob(["first"], { type: "image/jpeg" });
    const secondBlob = new Blob(["second"], { type: "image/jpeg" });
    extractVideoFrames.mockResolvedValue([
      { timestamp: 0, blob: firstBlob },
      { timestamp: 1, blob: secondBlob },
    ]);
    scanImage.mockRejectedValueOnce(new Error("Scanner unavailable"))
      .mockResolvedValueOnce({ findings: [{ type: "phone", box: { x: 0, y: 0, width: 0.2, height: 0.2 } }] });

    await expect(scanVideo(new Blob(["video"]))).resolves.toEqual({
      findings: [{
        type: "phone",
        startTimestamp: 1,
        endTimestamp: 1,
        frames: [{ timestamp: 1, boxes: [{ x: 0, y: 0, width: 0.2, height: 0.2 }] }],
        thumbnail: secondBlob,
      }],
      failures: [{ timestamp: 0, error: "Scanner unavailable" }],
      successfulFrameCount: 1,
      cancelled: false,
    });
    expect(scanImage).toHaveBeenNthCalledWith(1, firstBlob, { allowExternalAI: false, saveHistory: false });
    expect(scanImage).toHaveBeenNthCalledWith(2, secondBlob, { allowExternalAI: false, saveHistory: false });
  });

  it("keeps completed findings and stops when the active frame is cancelled", async () => {
    const controller = new AbortController();
    const frames = [
      { timestamp: 0, blob: new Blob(["first"], { type: "image/jpeg" }) },
      { timestamp: 1, blob: new Blob(["second"], { type: "image/jpeg" }) },
      { timestamp: 2, blob: new Blob(["third"], { type: "image/jpeg" }) },
    ];
    extractVideoFrames.mockResolvedValue(frames);
    scanImage.mockResolvedValueOnce({ findings: [{ type: "face", box: { x: 0, y: 0, width: 0.5, height: 0.5 } }] })
      .mockImplementationOnce(async (_blob, { signal }) => {
        controller.abort();
        const error = new Error("The video check was cancelled.");
        error.name = "AbortError";
        throw error;
      });

    await expect(scanVideo(new Blob(["video"]), { signal: controller.signal })).resolves.toEqual({
      findings: [{
        type: "face",
        startTimestamp: 0,
        endTimestamp: 0,
        frames: [{ timestamp: 0, boxes: [{ x: 0, y: 0, width: 0.5, height: 0.5 }] }],
        thumbnail: frames[0].blob,
      }],
      failures: [],
      successfulFrameCount: 1,
      cancelled: true,
    });
    expect(scanImage).toHaveBeenCalledTimes(2);
  });

  it("reports when no frame scan succeeded", async () => {
    extractVideoFrames.mockResolvedValue([
      { timestamp: 0, blob: new Blob(["frame"], { type: "image/jpeg" }) },
    ]);
    scanImage.mockRejectedValue(new Error("File too large"));

    await expect(scanVideo(new Blob(["video"]))).resolves.toMatchObject({
      findings: [],
      failures: [{ timestamp: 0, error: "File too large" }],
      successfulFrameCount: 0,
      cancelled: false,
    });
  });
});
