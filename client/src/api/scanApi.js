// All calls to the server live here, so components never call fetch() directly.

const API_URL = import.meta.env?.VITE_API_URL || "http://localhost:5000";
const SETTINGS_TIMEOUT_MS = 5000;

export class ScanError extends Error {}

const ANONYMOUS_CLIENT_ID_KEY = "anonymous-client-id";
let anonymousClientId;

function getAnonymousClientId() {
  if (anonymousClientId) return anonymousClientId;

  try {
    const stored = globalThis.localStorage?.getItem(ANONYMOUS_CLIENT_ID_KEY);
    if (stored) {
      anonymousClientId = stored;
      return anonymousClientId;
    }
  } catch {}

  const crypto = globalThis.crypto;
  let id;
  try {
    id = crypto?.randomUUID?.();
  } catch {}
  if (!id && typeof crypto?.getRandomValues === "function") {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  if (!id) throw new Error("Secure random number generation is unavailable.");

  anonymousClientId = id;
  try {
    globalThis.localStorage?.setItem(ANONYMOUS_CLIENT_ID_KEY, anonymousClientId);
  } catch {}
  return anonymousClientId;
}

function validReport(report) {
  const levels = ["safe", "low", "medium", "high"];
  if (!report || Object.hasOwn(report, "error") || !Array.isArray(report.findings) ||
      !report.metadata || typeof report.metadata !== "object" || Array.isArray(report.metadata)) return false;
  let highest = 0;
  for (const f of report.findings) {
    if (!f || typeof f.type !== "string" || typeof f.label !== "string" ||
        typeof f.tip !== "string" || !["image", "metadata"].includes(f.source)) return false;
    const severity = levels.indexOf(f.severity);
    if (severity < 1) return false;
    highest = Math.max(highest, severity);
    if (f.confidence !== undefined &&
        (!Number.isFinite(f.confidence) || f.confidence < 0 || f.confidence > 1)) return false;
    if (f.box != null) {
      const { x, y, width, height } = f.box;
      if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 ||
          width <= 0 || height <= 0 || x + width > 1 + 1e-12 || y + height > 1 + 1e-12) return false;
    }
  }
  return report.riskLevel === levels[highest];
}

export async function getSettings() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SETTINGS_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}/api/settings`, {
      headers: { "X-Anonymous-Client-ID": getAnonymousClientId() },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error();
    return await res.json();
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new ScanError("Loading settings timed out. Using the default settings.");
    }
    throw new ScanError("Can't reach settings. Using the default settings.");
  } finally {
    clearTimeout(timeout);
  }
}

export async function putSettings(settings) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SETTINGS_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}/api/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Anonymous-Client-ID": getAnonymousClientId(),
      },
      body: JSON.stringify(settings),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error();
    return await res.json();
  } catch {
    throw new ScanError("Can't save settings.");
  } finally {
    clearTimeout(timeout);
  }
}

// allowExternalAI: the user ticked "Deeper check with online AI" for THIS scan.
// Only then may the server send the photo to OpenAI.
// signal: cancels this request when the user chooses another photo.
export async function scanImage(file, { allowExternalAI = false, signal, timeoutMs = SCAN_TIMEOUT_MS } = {}) {
  const formData = new FormData();
  formData.append("image", file);
  if (allowExternalAI === true) formData.append("allowExternalAI", "true");

  // Linked by hand: AbortSignal.any is missing in older Safari versions.
  const request = new AbortController();
  let expired = false;
  const cancel = () => request.abort();
  const timer = setTimeout(() => { expired = true; request.abort(); }, timeoutMs);
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  try {
    return await send(formData, request.signal, () => expired);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

// A safety net for a server or connection that never answers. The server's own
// detectors give up after 60 seconds, so its 504 normally arrives first.
export const SCAN_TIMEOUT_MS = 90000;
const TOO_SLOW = "The photo check took too long. Try again.";

async function send(formData, signal, timedOut) {
  let res;
  try {
    res = await fetch(`${API_URL}/api/scans`, { method: "POST", body: formData, signal });
  } catch {
    if (timedOut()) throw new ScanError(TOO_SLOW);
    throw new ScanError("Can't reach the scanner. Check your connection and try again.");
  }
  if (res.status === 413) throw new ScanError("Choose a photo smaller than 10 MB.");
  if (res.status === 503) throw new ScanError("The scanner is busy. Try again shortly.");
  let data;
  try {
    data = await res.json();
  } catch (error) {
    if (timedOut()) throw new ScanError(TOO_SLOW);
    if (error instanceof TypeError) throw new ScanError("The connection was interrupted. Try again.");
  }
  if (!res.ok) {
    if (res.status === 400 && ["The image could not be decoded.", "Only image files are allowed"].includes(data?.error)) {
      throw new ScanError("This image could not be opened. Choose another photo.");
    }
    if (res.status === 400 && data?.error === "HEIC photos are not supported.") {
      throw new ScanError("HEIC photos can't be checked yet. Save it as JPEG or PNG and try again.");
    }
    if (res.status === 400 && data?.error === "The image is too large to check.") {
      throw new ScanError("This photo is too large to check. Choose a smaller photo.");
    }
    if (res.status === 504 && data?.error === "Detector timed out") {
      throw new ScanError(TOO_SLOW);
    }
    if (res.status >= 500) throw new ScanError("The server couldn't finish the check. Try again later.");
    throw new Error("Scan failed");
  }
  if (!validReport(data)) throw new ScanError("We couldn't check this photo. Choose it again to retry.");
  return data;
}

// Asks the server which checks it offers. If the server is down, offer nothing extra.
export async function getServerInfo() {
  try {
    const res = await fetch(`${API_URL}/api/health`);
    if (!res.ok) return { visionAvailable: false };
    const data = await res.json();
    return { visionAvailable: data?.visionAvailable === true };
  } catch {
    return { visionAvailable: false };
  }
}
