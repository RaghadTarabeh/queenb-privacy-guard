export const WHATSAPP_ORIGIN = "https://web.whatsapp.com";

// Accepts the one photo sent by content.js. Everything else is ignored.
// The message must come from WhatsApp Web and from the page that holds the panel: another
// tab or frame can have the same origin.
export function readPhotoRequest(event, expectedParent) {
  if (!expectedParent || event.source !== expectedParent) return null;
  if (event.origin !== WHATSAPP_ORIGIN || event.data?.type !== "privacy-guard-photo") return null;
  const { file } = event.data;
  const port = event.ports?.[0];
  if (!(file instanceof Blob) || !file.type.startsWith("image/") || !port) return null;
  return { file, port };
}

// Calls onPhoto once. A refused message changes nothing: the panel keeps waiting.
export function waitForPhoto(onPhoto, view = window) {
  view.addEventListener("message", function onMessage(event) {
    const request = readPhotoRequest(event, view.parent);
    if (!request) return;
    view.removeEventListener("message", onMessage);
    onPhoto(request);
  });
}

const AUTO_CHECK_KEY = "whatsapp-auto-check";

// Off until the user turns it on. Without storage, every photo asks first.
export function readAutoCheck(storage = globalThis.localStorage) {
  try {
    return storage.getItem(AUTO_CHECK_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveAutoCheck(on, storage = globalThis.localStorage) {
  try {
    storage.setItem(AUTO_CHECK_KEY, String(on));
  } catch {
    // The choice then lasts for this photo only.
  }
}

// A finished check without findings. It is not a promise that the photo is safe.
export function isCleanReport(report) {
  const people = report?.metadata?.peopleDetection;
  return report?.riskLevel === "safe" && report.findings.length === 0 &&
    (people == null || (people.face === "ok" && people.person === "ok"));
}

// A possible screen the user has not covered yet.
export const isPendingSuggestion = (area) => area.suggested === true && area.blurred === false;

export function coverSuggestions(areas) {
  return areas.map((area) => (isPendingSuggestion(area) ? { ...area, blurred: true } : area));
}

function sameArea(a, b) {
  if (a.findingType !== b.findingType) return false;
  const width = Math.min(a.box.x + a.box.width, b.box.x + b.box.width) - Math.max(a.box.x, b.box.x);
  const height = Math.min(a.box.y + a.box.height, b.box.y + b.box.height) - Math.max(a.box.y, b.box.y);
  if (width <= 0 || height <= 0) return false;
  const shared = width * height;
  return shared / (a.box.width * a.box.height + b.box.width * b.box.height - shared) > 0.6;
}

// After another check: every covered area stays, and only new detections are added.
export function keepUserAreas(current, detected) {
  const kept = current.filter((area) => area.blurred !== false)
    .map((area) => ({ ...area, id: `kept-${area.id}` }));
  return [...detected.filter((area) => !kept.some((other) => sameArea(area, other))), ...kept];
}

// PNG and WebP can be transparent, and JPEG would turn that black.
export function protectedFormat(type) {
  return type === "image/png" || type === "image/webp"
    ? { type: "image/png", name: "protected-photo.png" }
    : { type: "image/jpeg", name: "protected-photo.jpg" };
}

// "Use protected photo" must mean something changed: a covered area, or hidden file
// data that the new copy no longer has.
export function isProtected(areas, findings = []) {
  return areas.some((area) => area.blurred !== false) || findings.some((f) => f.source === "metadata");
}
