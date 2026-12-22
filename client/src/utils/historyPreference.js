// Is history ON? OFF by default (privacy first).
// Kept only in this browser and separate from the settings, so saving settings never turns history on.

const SAVE_HISTORY_KEY = "save-history";
let current; // used when storage is blocked

export function getSaveHistory() {
  try {
    const saved = globalThis.localStorage?.getItem(SAVE_HISTORY_KEY);
    if (saved != null) return saved === "true";
  } catch {
    // Storage is blocked: use the choice from this visit.
  }
  return current === true;
}

export function setSaveHistory(on) {
  current = on === true;
  try {
    globalThis.localStorage?.setItem(SAVE_HISTORY_KEY, String(current));
  } catch {
    // The choice still works until the page closes.
  }
}
