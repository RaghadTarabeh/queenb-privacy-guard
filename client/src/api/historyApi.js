// Calls to the server for the history page (see docs/API.md).

import { getAnonymousClientId } from "../utils/anonymousClientId.js";
import { getSaveHistory } from "../utils/historyPreference.js";

const API_URL = import.meta.env?.VITE_API_URL || "http://localhost:5000";

// Headers for a scan. The anonymous ID is sent only when history is ON.
export function historyHeaders() {
  if (!getSaveHistory()) return {};
  try {
    return { "X-Anonymous-Client-ID": getAnonymousClientId(), "X-Save-History": "true" };
  } catch {
    return {}; // no ID, no history: the scan itself must still work
  }
}

// The page shows the message for error.code in the app language.
export class HistoryError extends Error {
  constructor(code) {
    super(code);
    this.name = "HistoryError";
    this.code = code; // "unreachable" or "unavailable"
  }
}

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}/api/history${path}`, {
      ...options,
      headers: { "X-Anonymous-Client-ID": getAnonymousClientId() },
    });
  } catch {
    throw new HistoryError("unreachable");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new HistoryError("unavailable");
  }
  return data;
}

// filters: { riskLevel: "high,medium", type: "phone", from: "2026-12-01", to: "2026-12-31" }
export function getHistory(filters = {}, page = 1) {
  const params = new URLSearchParams({ page: String(page), limit: "10" });
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return request(`?${params}`);
}

export function getStats() {
  return request("/stats");
}

export function deleteScan(id) {
  return request(`/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function deleteAllScans() {
  return request("", { method: "DELETE" });
}
