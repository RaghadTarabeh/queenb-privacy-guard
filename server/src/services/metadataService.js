import exifr from "exifr";

// Reads the hidden data (EXIF) stored inside a photo.
export async function readMetadata(buffer) {
  const result = { hasMetadata: false, gps: null, device: null, takenAt: null };

  // exifr 7.1.3 loops forever on some broken HEIC/AVIF headers and freezes the
  // whole server, so damaged files of that kind are not given to it.
  if (!readableIsoBoxes(buffer)) return result;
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
  } catch {
    console.warn("Could not read image metadata.");
  }

  return result;
}

// HEIC and AVIF files are a chain of boxes: 4-byte size, 4-byte kind. exifr
// follows that chain from the first box until it finds "meta". Follow it the
// same way first, and accept the file only if every step moves forward inside
// the buffer and reaches "meta". Other formats are not affected.
export function readableIsoBoxes(buffer) {
  if (buffer.length < 12 || buffer.toString("latin1", 4, 8) !== "ftyp") return true;
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    let size = buffer.readUInt32BE(offset);
    if (size === 1) {
      if (offset + 16 > buffer.length) return false;
      size = Number(buffer.readBigUInt64BE(offset + 8));
    }
    if (size < 8 || offset + size > buffer.length) return false;
    if (buffer.toString("latin1", offset + 4, offset + 8) === "meta") return true;
    offset += size;
  }
  return false;
}
