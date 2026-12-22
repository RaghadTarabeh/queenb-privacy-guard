// The one anonymous ID of this browser, shared by the settings and the scan history.
// It is random and never holds a name or email.

const ANONYMOUS_CLIENT_ID_KEY = "anonymous-client-id";
let anonymousClientId;

export function getAnonymousClientId() {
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
