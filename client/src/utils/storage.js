// Small values the extension remembers on this computer:
// - clientId:    her anonymous ID (created once, never shows her name or email)
// - saveHistory: is history ON? OFF by default (privacy first)
//
// Inside the Chrome extension we use chrome.storage.local.
// On the website (npm run dev, http://localhost:5173) we fall back to localStorage.

const hasChromeStorage = typeof chrome !== "undefined" && chrome.storage?.local;

async function getValue(key) {
  if (hasChromeStorage) {
    const result = await chrome.storage.local.get(key);
    return result[key];
  }
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

async function setValue(key, value) {
  if (hasChromeStorage) return chrome.storage.local.set({ [key]: value });
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage blocked: nothing we can do, the app still works without history
  }
}

export async function getClientId() {
  let id = await getValue("clientId");
  if (!id) {
    id = crypto.randomUUID(); // e.g. "3f2b8c1e-9a4d-4e1b-8c2f-0a1b2c3d4e5f"
    await setValue("clientId", id);
  }
  return id;
}

export async function getSaveHistory() {
  return (await getValue("saveHistory")) === true;
}

export async function setSaveHistory(on) {
  await setValue("saveHistory", Boolean(on));
}
