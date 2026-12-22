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

## History (results only, never images)

Every history request must send the girl's anonymous ID in a header.
The extension creates it once (`crypto.randomUUID()`) and keeps it in `chrome.storage.local`.

| header | value | notes |
|---|---|---|
| `X-Client-Id` | e.g. `3f2b8c1e-9a4d-...` | 8 to 64 letters, numbers or `-`. Missing → `400` |
| `X-Save-History` | `"true"` / `"false"` | only on `POST /api/scans`. History is **off by default** |

`POST /api/scans` saves `{ clientId, riskLevel, findingTypes }` only when a database is connected,
`X-Client-Id` is valid **and** `X-Save-History: true`. Only the finding **types** are saved, never the text.

### `GET /api/scans`
Her scans, newest first. Optional query params:

| param | example | notes |
|---|---|---|
| `riskLevel` | `high,medium` | one or more, comma separated |
| `type` | `phone` | scans that include this finding type |
| `from` / `to` | `2026-12-01` | dates (ISO). `to` includes the whole day |
| `page` / `limit` | `1` / `10` | `limit` max 50 |

```json
{
  "scans": [
    { "_id": "6750f1...", "riskLevel": "high", "findingTypes": ["gps", "phone"], "createdAt": "..." }
  ],
  "page": 1, "limit": 10, "total": 23, "totalPages": 3, "dbConnected": true
}
```

### `GET /api/scans/stats`
```json
{
  "total": 23,
  "byRisk": { "safe": 8, "low": 4, "medium": 6, "high": 5 },
  "byType": [ { "type": "gps", "count": 9 }, { "type": "phone", "count": 3 } ],
  "thisWeek": { "total": 5, "risky": 1 },
  "lastWeek": { "total": 7, "risky": 4 },
  "insight": "This week you had fewer risky photos than last week (1 vs 4). Great job! 💪",
  "dbConnected": true
}
```
`risky` = medium or high. `insight` is `null` when there are no scans.

### `GET /api/scans/:id`
One of her scans (`404` if it doesn't exist or isn't hers).

### `DELETE /api/scans/:id`
Deletes one of her scans → `{ "deleted": 1 }` (`404` if not found or not hers).

### `DELETE /api/scans`
Deletes **all** her history → `{ "deleted": 23 }`.
