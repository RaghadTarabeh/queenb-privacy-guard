import { scanImage } from "../api/scanApi.js";
import { extractVideoFrames } from "./videoFrames.js";

function failureMessage(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message || "Frame scan failed.";
}

export function groupVideoFindings(frameResults) {
  const findings = [];
  const failures = [];
  const activeGroups = new Map();

  for (const result of frameResults) {
    if (result.error != null) {
      failures.push({ timestamp: result.timestamp, error: failureMessage(result.error) });
      activeGroups.clear();
      continue;
    }

    const boxesByType = new Map();
    for (const finding of result.findings) {
      if (!boxesByType.has(finding.type)) boxesByType.set(finding.type, []);
      boxesByType.get(finding.type).push(finding.box ?? null);
    }

    for (const [type, group] of activeGroups) {
      if (group.endTimestamp + 1 !== result.timestamp || !boxesByType.has(type)) {
        activeGroups.delete(type);
      }
    }

    for (const [type, boxes] of boxesByType) {
      let group = activeGroups.get(type);
      if (!group || group.endTimestamp + 1 !== result.timestamp) {
        group = { type, startTimestamp: result.timestamp, endTimestamp: result.timestamp, frames: [] };
        findings.push(group);
        activeGroups.set(type, group);
      } else {
        group.endTimestamp = result.timestamp;
      }
      group.frames.push({ timestamp: result.timestamp, boxes });
    }
  }

  return { findings, failures };
}

export async function scanVideo(file) {
  const frames = await extractVideoFrames(file);
  const frameResults = [];

  for (const { timestamp, blob } of frames) {
    try {
      const report = await scanImage(blob, { allowExternalAI: false, saveHistory: false });
      frameResults.push({ timestamp, findings: report.findings });
    } catch (error) {
      frameResults.push({ timestamp, error });
    }
  }

  return groupVideoFindings(frameResults);
}
