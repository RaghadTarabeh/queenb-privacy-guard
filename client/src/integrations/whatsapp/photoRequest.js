export const WHATSAPP_ORIGIN = "https://web.whatsapp.com";

// Accepts the one photo sent by content.js. Everything else is ignored.
export function readPhotoRequest(event) {
  if (event.origin !== WHATSAPP_ORIGIN || event.data?.type !== "privacy-guard-photo") return null;
  const { file } = event.data;
  const port = event.ports?.[0];
  if (!(file instanceof Blob) || !file.type.startsWith("image/") || !port) return null;
  return { file, port };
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
