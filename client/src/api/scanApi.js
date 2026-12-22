// All calls to the server live here, so components never call fetch() directly.

import { getClientId, getSaveHistory } from "../utils/storage.js";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// Every request carries her anonymous ID, so the server knows whose history it is.
async function request(path, options = {}) {
  const headers = { "X-Client-Id": await getClientId(), ...options.headers };

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch {
    throw new Error("The server did not respond. Is it running?");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "The server did not respond. Is it running?");
  }
  return data;
}

export async function scanImage(file) {
  const formData = new FormData();
  formData.append("image", file);

  return request("/api/scans", {
    method: "POST",
    body: formData,
    // The server saves the result only when this is "true"
    headers: { "X-Save-History": String(await getSaveHistory()) },
  }); // shape: see docs/API.md
}

// filters: { riskLevel: "high,medium", type: "phone", from: "2026-12-01", to: "2026-12-31" }
export async function getHistory(filters = {}, page = 1) {
  const params = new URLSearchParams({ page: String(page), limit: "10" });
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return request(`/api/scans?${params}`);
}

export async function getStats() {
  return request("/api/scans/stats");
}

export async function deleteScan(id) {
  return request(`/api/scans/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function deleteAllScans() {
  return request("/api/scans", { method: "DELETE" });
}
