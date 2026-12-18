# API Contract

This file is the "agreement" between Frontend and Backend.
If you change a field here, tell the team before you change the code.

Base URL (development): `http://localhost:5000`

---

## `GET /api/health`
Checks that the server is running.

**Response 200**
```json
{ "status": "ok" }
```

---

## `POST /api/scans`
Send one image, get back the privacy report.

**Request:** `multipart/form-data` with one field:

| field | type | notes |
|---|---|---|
| `image` | file | image only, max 10 MB |

**Response 200**
```json
{
  "riskLevel": "high",
  "findings": [
    {
      "type": "gps",
      "source": "metadata",
      "severity": "high",
      "label": "Location saved inside the photo",
      "tip": "Anyone who downloads the photo can see where it was taken...",
      "value": { "lat": 32.0853, "lon": 34.78177 }
    },
    {
      "type": "license_plate",
      "source": "image",
      "severity": "medium",
      "label": "Car license plate",
      "tip": "A plate can lead someone to your family or your home.",
      "box": { "x": 0.35, "y": 0.7, "width": 0.3, "height": 0.08 },
      "confidence": 0.9,
      "text": "12-345-67"
    }
  ],
  "metadata": {
    "hasMetadata": true,
    "gps": { "lat": 32.0853, "lon": 34.78177 },
    "device": "Apple iPhone 13",
    "takenAt": "2026-11-20T15:32:10.000Z"
  },
  "scanId": "6750f1..."
}
```

### Field notes
- Only a single multipart `allowExternalAI=true` requests the online check. For these requests, `metadata.coverage.vision` is `"ok"` for a completed valid check (including zero results), `"skipped"` when unavailable, or `"failed"` for an execution or response error. A partly invalid list can still yield valid findings with `"failed"` coverage. Local-only responses omit this field. If requested, any status other than `"ok"` (including missing coverage on older servers) means the check is unconfirmed. Show an incomplete warning even if `riskLevel` is `"safe"`. Vision status adds no findings or risk points and is not stored.
- Optional online Vision receives a resized image only when enabled and approved for that scan. A visible code can still appear in those pixels. The local decoder does not send Vision its decoded payload.
- The local barcode reader classifies decoded data inside its worker. Code findings (including personal data categories such as `email`) contain only `type`, `source` (`image`), generic `label`, `severity`, `tip`, `confidence` and normalized `box`. No decoded or masked `text`, hostname, itinerary, preview or comparison key is returned. Visible OCR text is processed separately. Only category names and overall risk are eligible for the anonymous scan summary.
- `riskLevel`: `"safe" | "low" | "medium" | "high"`, the highest severity found.
- `source`: `"metadata"` (hidden data in the file) or `"image"` (seen in the picture by AI).
- `box`: only for `source: "image"`. **Relative** to the image size (0 to 1), so it works at any display size.
  To get pixels: `x * imageWidth`, `y * imageHeight`, etc.
- Supported categories are `gps`, `device`, `id_card`, `phone`, `id_number`, `credit_card`, `email`, `social_handle`, `boarding_pass`, `qr_code`, `barcode`, `passport`, `document`, `house_number`, `street_sign`, `package_label`, `landmark`, `address`, `license_plate`, `school`, `screen`, `face`, `person` and `other`.
- `demo: true`: fake result from the mock AI (while `AI_PROVIDER=mock`).
- `scanId` appears only after a successful save. The active scan report remains available if storage fails. A timeout leaves the write outcome unknown.

When connected, the server writes an anonymous summary to the existing Scan model. Only `riskLevel` and distinct allowlisted `findingTypes` are supplied to Mongoose. Empty scans use an empty list. The model supplies its own ID, timestamps and version. Coordinates, metadata values, images and finding contents stay out of the write. Repeated regions stay separate in the active report. A category such as `gps` records only the presence of that type.

**Errors** (always the same shape)
```json
{ "error": "Only image files are allowed" }
```
| status | when |
|---|---|
| 400 | no image / not an image |
| 413 | image larger than 10 MB |
| 500 | server error |

---

## `GET /api/scans`
Returns up to 20 newest summaries belonging to the authenticated owner. Returns `[]` without a trusted server-side owner or when storage is unavailable. This branch has no authentication middleware, so anonymous requests return `[]`. Anonymous summaries are never listed. User-linked history, opt-in and retention are separate integration work.

History omits records with invalid risk levels or missing category arrays and returns only distinct approved categories, including for older records. Reading history does not modify stored records.

```json
[
  { "_id": "6750f1...", "riskLevel": "high", "findingTypes": ["gps", "license_plate"], "createdAt": "..." }
]
```
