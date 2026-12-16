// All calls to the server live here, so components never call fetch() directly.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// allowExternalAI: the user ticked "Deeper check with online AI" for THIS scan.
// Only then may the server send the photo to OpenAI.
export async function scanImage(file, { allowExternalAI = false } = {}) {
  const formData = new FormData();
  formData.append("image", file);
  if (allowExternalAI === true) formData.append("allowExternalAI", "true");

  const res = await fetch(`${API_URL}/api/scans`, {
    method: "POST",
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "The server did not respond. Is it running?");
  }
  return data; // shape: see docs/API.md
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
