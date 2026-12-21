const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function getAdvisorAdvice(types, language, signal) {
  const res = await fetch(`${API_URL}/api/advisor/explain`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      types,
      language,
    }),
    signal,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(
      data.error || "Failed to load privacy advice"
    );
  }

  return data;
}