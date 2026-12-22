// Is history ON? OFF by default (privacy first).
// Kept only in this browser and separate from the settings, so saving settings never turns history on.

const SAVE_HISTORY_KEY = "save-history";

let choice;          // what she chose during this visit; undefined until she touches the switch
let stored = true;   // was that choice really saved in the browser?

// Returns the saved text, null when nothing is saved, or undefined when storage can't be read.
function readStored() {
  try {
    return globalThis.localStorage?.getItem(SAVE_HISTORY_KEY);
  } catch {
    return undefined;
  }
}

export function getSaveHistory() {
  // "Off" always wins during this visit, even if an old "on" couldn't be erased.
  if (choice === false) return false;

  const saved = readStored();
  if (choice === true) {
    // Saved as "on", but now cleared or turned off in another tab: respect that.
    if (stored && saved !== undefined && saved !== "true") return false;
    return true;
  }
  return saved === "true";
}

// Changes the choice at once. Returns false if it will be forgotten when the page reloads.
export function setSaveHistory(on) {
  choice = on === true;
  stored = store(choice);
  return stored;
}

// False only when she made a choice that the browser could not save.
export function isSaveHistoryStored() {
  return stored;
}

function store(on) {
  try {
    globalThis.localStorage?.setItem(SAVE_HISTORY_KEY, String(on));
  } catch {
    // Can't write (storage full or blocked). Checked below.
  }
  if (readStored() === String(on)) return true;
  if (on) return false;

  // "Off" could not be written, so try to erase an old "on". Nothing saved also means off.
  try {
    globalThis.localStorage?.removeItem(SAVE_HISTORY_KEY);
  } catch {
    // Still there. She stays off for this visit, and the page tells her.
  }
  return readStored() === null;
}
