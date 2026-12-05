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
- `riskLevel`: `"safe" | "low" | "medium" | "high"`, the highest severity found.
- `source`: `"metadata"` (hidden data in the file) or `"image"` (seen in the picture by AI).
- `box`: only for `source: "image"`. **Relative** to the image size (0 to 1), so it works at any display size.
  To get pixels: `x * imageWidth`, `y * imageHeight`, etc.
- `type` values: `gps`, `device`, `id_card`, `phone`, `address`, `license_plate`, `school`, `screen`, `face`, `other`.
- `demo: true`: fake result from the mock AI (while `AI_PROVIDER=mock`).
- `scanId`: only when a database is connected.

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
Last 20 scans (results only, never images). Returns `[]` when no database is connected.

```json
[
  { "_id": "6750f1...", "riskLevel": "high", "findingTypes": ["gps", "license_plate"], "createdAt": "..." }
]
```
