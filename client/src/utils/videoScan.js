import { scanImage } from "../api/scanApi.js";
import { incompleteCoverage, isIncompleteWarning } from "../components/RiskReport.jsx";
import { extractVideoFrames } from "./videoFrames.js";

function failureMessage(error) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return message || "Frame scan failed.";
}

export function groupVideoFindings(frameResults) {
  const findings = [];
  const failures = [];
  const activeGroups = new Map();

  for (const result of frameResults) {
    if (Object.hasOwn(result, "error")) {
      failures.push({ timestamp: result.timestamp, error: failureMessage(result.error) });
      activeGroups.clear();
      continue;
    }

    const boxesByType = new Map();
    for (const finding of result.findings) {
      const suggested = finding.suggested === true;
      const key = `${finding.type}:${suggested}`;
      if (!boxesByType.has(key)) boxesByType.set(key, { type: finding.type, suggested, boxes: [] });
      boxesByType.get(key).boxes.push(finding.box ?? null);
    }

    for (const [key, group] of activeGroups) {
      if (group.endTimestamp + 1 !== result.timestamp || !boxesByType.has(key)) {
        activeGroups.delete(key);
      }
    }

    for (const [key, { type, suggested, boxes }] of boxesByType) {
      let group = activeGroups.get(key);
      if (!group || group.endTimestamp + 1 !== result.timestamp) {
        group = {
          type,
          ...(suggested && { suggested: true }),
          startTimestamp: result.timestamp,
          endTimestamp: result.timestamp,
          frames: [],
        };
        if (result.thumbnail) group.thumbnail = result.thumbnail;
        findings.push(group);
        activeGroups.set(key, group);
      } else {
        group.endTimestamp = result.timestamp;
      }
      group.frames.push({ timestamp: result.timestamp, boxes });
    }
  }

  return { findings, failures };
}

export function videoResultStatuses(result) {
  const statuses = [];
  if (result.cancelled) statuses.push("cancelled");
  if (result.successfulFrameCount === 0) {
    if (result.failures.length || !result.cancelled) statuses.push("couldNotCheck");
  } else if (result.failures.length || result.incomplete) {
    statuses.push("partial");
  } else if (!result.cancelled && !result.findings.length) {
    statuses.push("none");
  }
  return statuses;
}

export async function scanVideo(file, { signal, onProgress } = {}) {
  onProgress?.({ phase: "extracting", completed: 0, total: 0 });
  let frames;
  try {
    frames = await extractVideoFrames(file, { signal });
  } catch (error) {
    if (signal?.aborted) {
      return { findings: [], failures: [], successfulFrameCount: 0, cancelled: true };
    }
    throw error;
  }

  const frameResults = [];
  let cancelled = false;
  let incomplete = false;
  onProgress?.({ phase: "scanning", completed: 0, total: frames.length });

  for (const [index, { timestamp, blob }] of frames.entries()) {
    if (signal?.aborted) {
      cancelled = true;
      break;
    }
    try {
      const options = { allowExternalAI: false, saveHistory: false };
      if (signal) options.signal = signal;
      const report = await scanImage(blob, options);
      const coverage = incompleteCoverage(report);
      if (coverage.peopleIncomplete || coverage.visionIncomplete ||
          report.findings.some(isIncompleteWarning)) incomplete = true;
      frameResults.push({
        timestamp,
        findings: report.findings.filter(finding => !isIncompleteWarning(finding)),
        thumbnail: blob,
      });
    } catch (error) {
      if (signal?.aborted) {
        cancelled = true;
        break;
      }
      frameResults.push({ timestamp, error });
    }
    onProgress?.({ phase: "scanning", completed: index + 1, total: frames.length });
  }

  const result = {
    ...groupVideoFindings(frameResults),
    successfulFrameCount: frameResults.filter((result) => !Object.hasOwn(result, "error")).length,
    cancelled,
  };
  if (incomplete) result.incomplete = true;
  return result;
}
