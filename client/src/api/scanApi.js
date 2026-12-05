// All calls to the server live here, so components never call fetch() directly.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function scanImage(file) {
  const formData = new FormData();
  formData.append("image", file);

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
