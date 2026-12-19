import exifr from "exifr";

// Reads the hidden data (EXIF) stored inside a photo.
export async function readMetadata(buffer) {
  const result = { hasMetadata: false, gps: null, device: null, takenAt: null };

  try {
    const data = await exifr.parse(buffer, { gps: true, tiff: true, exif: true });
    if (!data) return result;

    result.hasMetadata = true;
    if (Number.isFinite(data.latitude) && Number.isFinite(data.longitude)) {
      result.gps = { lat: Number(data.latitude.toFixed(5)), lon: Number(data.longitude.toFixed(5)) };
    }
    if (data.Make || data.Model) {
      result.device = [data.Make, data.Model].filter(Boolean).join(" ");
    }
    if (data.DateTimeOriginal) {
      result.takenAt = new Date(data.DateTimeOriginal).toISOString();
    }
  } catch (err) {
    console.warn("Could not read metadata:", err.message);
  }

  return result;
}
