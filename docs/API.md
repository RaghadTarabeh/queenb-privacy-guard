# Scan API

The development server defaults to `http://localhost:5000`. Responses below are JSON. A successful HTTP request can still contain an incomplete scan. Check [detector coverage](#detector-coverage) before showing a success message.

## `GET /api/health`

**200 OK** returns the server status and whether the UI should offer the online check.

```json
{
  "status": "ok",
  "visionAvailable": false
}
```

`visionAvailable` is configuration readiness. It is true only when `AI_PROVIDER=tesseract`, `VISION_ENABLED=true` and `OPENAI_API_KEY` is not blank. A blank `OPENAI_MODEL` uses the default model. With `AI_PROVIDER=mock` it is false, because demo scans never send a Vision request. The health check makes no external request, so `true` does not prove provider connectivity, a valid key, model access or billing. It says nothing about the database or the Privacy Advisor, and it does not grant consent.

### Service diagnostics

The server console prints one fixed code when a service is unavailable. Database codes print once at startup. Vision codes print only when `VISION_DIAGNOSTICS=true`, because a line per scan would show when someone used the online check; leave it off outside troubleshooting. Codes never include the provider or driver message, keys, URIs, hosts, IP addresses, file names, images or recognized text. They are not returned in API responses. A code names what failed, not why: for example, `db_timeout` can come from a blocked port, an IP access list or a slow network.

| Console line | Code | Meaning |
|---|---|---|
| `Vision check failed: <code>` | `vision_auth` | The provider rejected the key (401). |
| | `vision_permission` | The key cannot use this resource (403). |
| | `vision_model_unavailable` | The model was not found or is not available to this key (404). |
| | `vision_rate_limited` | Too many requests (429). |
| | `vision_quota` | The account has no remaining quota (429 `insufficient_quota`). |
| | `vision_network` | The provider could not be reached. |
| | `vision_timeout` | The provider did not answer within 30 seconds. |
| | `vision_preprocessing` | The photo could not be prepared. Nothing was sent. |
| | `vision_incomplete_response` | The answer was not completed or had no text. |
| | `vision_invalid_json` | The answer was not valid JSON. |
| | `vision_invalid_output` | The JSON did not match the expected shape, or some items were invalid. |
| | `vision_unknown` | Any other failure. |
| `Database unavailable (<code>)...` | `db_invalid_uri` | `MONGO_URI` could not be parsed. |
| | `db_dns` | The database host name could not be resolved. |
| | `db_auth` | The database rejected the user name or password. |
| | `db_tls` | The secure connection failed. |
| | `db_timeout` | Every database server stopped answering. |
| | `db_server_selection` | No database server could be selected, without a more specific reason. |
| | `db_unknown` | Any other failure. |
| `MONGO_URI is empty... [db_not_configured]` | `db_not_configured` | No database is configured. |

A Vision failure marks only `metadata.coverage.vision` as `failed`. Local OCR, barcode, people and metadata findings are still returned. There is no automatic retry. Without a database the server still scans, stores nothing and the Advisor uses static advice.

**Troubleshooting:** `vision_auth`, `vision_permission` or `vision_model_unavailable`: check the key and `OPENAI_MODEL` in `.env`. `vision_quota`: check billing. `db_dns`, `db_timeout` or `db_server_selection`: try another network, then check the cluster's network access settings in Atlas. `db_auth`: check the database user in Atlas.

## `GET /api/settings`
Returns the caller's privacy preferences.

Include `X-Anonymous-Client-ID` in the request. The value is a random
anonymous identifier created by the client and stored in browser storage.
Missing or malformed identifiers return `400`.

**Response 200**
```json
{
  "defaultLevel": "solid",
  "skipTypes": []
}
```

## `PUT /api/settings`
Saves the caller's privacy preferences.

Include `X-Anonymous-Client-ID` in the request headers.

**Request**
```json
{
  "defaultLevel": "light",
  "skipTypes": ["face", "license_plate"]
}
```

| field | type | notes |
|---|---|---|
| `defaultLevel` | `"light" \| "strong" \| "solid"` | Initial blur level for detected and manual regions |
| `skipTypes` | `string[]` | Finding types that should be marked but not blurred |

**Response 200**
```json
{
  "defaultLevel": "light",
  "skipTypes": ["face", "license_plate"]
}
```

**Field validation**
- `defaultLevel` must be `"light"`, `"strong"`, or `"solid"`.
- Every `skipTypes` value must match a supported finding category: `gps`, `device`, `id_card`, `phone`, `id_number`, `credit_card`, `email`, `social_handle`, `boarding_pass`, `qr_code`, `barcode`, `passport`, `document`, `house_number`, `street_sign`, `package_label`, `landmark`, `address`, `license_plate`, `school`, `screen`, `face`, `person` or `other`.
- Invalid preferences return `400` with the existing error shape.

Only preferences are stored. Images, finding boxes, recognized text, metadata values, and other scan contents are never stored by these endpoints.

When no saved preferences exist, `GET` returns:

```json
{
  "defaultLevel": "solid",
  "skipTypes": []
}
```

**Settings errors**

| status | exact `error` | Condition |
|---|---|---|
| 400 | `Missing or malformed X-Anonymous-Client-ID` | The header is missing, empty, too long, or contains unsupported characters. |
| 400 | `Invalid settings` | The PUT body has an invalid level or skip types. |
| 503 | `Settings storage unavailable` | MongoDB is unavailable or a settings database operation fails. |

---

## `POST /api/scans`

### Request

Send one `multipart/form-data` request per image. Let the HTTP client generate the multipart boundary.

| Field | Required | Format and behavior |
| --- | --- | --- |
| `image` | Yes | One file with a declared MIME type starting with `image/`. The file limit is 10 MiB (10,485,760 bytes), inclusive. The upload stays in server memory. A matching MIME type does not guarantee the image can be decoded. |
| `allowExternalAI` | No | Text field. Send exactly one lowercase string `true` to request the online check for this image. Omit it for local-only processing. |

The controller compares the parsed field to the exact string `"true"`. It does not trim or coerce values. Missing, empty, `false`, `TRUE`, `1`, whitespace-padded and repeated values (even two `true` fields) do not authorize an external request. Ask again for each image, including a retry after failure.

**Local-only example** using a synthetic PNG in the current directory, with no external consent:

```sh
curl -F "image=@synthetic-card.png;type=image/png" http://localhost:5000/api/scans
```

Only after the user opts in for that image, add `-F "allowExternalAI=true"` to the command.

### Processing and privacy

- The server reads file metadata in both modes. With `AI_PROVIDER=tesseract`, English, Hebrew and Arabic OCR, barcode/QR decoding and face/person detection run locally on the server. A phone number can be detected without Vision.
- With explicit consent and server-side Vision enabled and configured, the real pipeline can send an oriented, resized JPEG to OpenAI. The image can still show a readable code or other private information. The local barcode decoder does not send its decoded payload to Vision. The request sets `store: false`. Do not promise that external processing has no retention.
- With `AI_PROVIDER=mock` (also the default when unset or empty), the server decodes the upload before returning two fixed demo findings. Real file metadata can still add findings. Mock mode does not run the local image detectors or call Vision. A requested online check is marked `skipped`.

### Response

**200 OK** returns a report. This synthetic example shows a locally detected phone number when the requested online check failed. The phone remains available for blur.

```json
{
  "riskLevel": "high",
  "findings": [
    {
      "type": "phone",
      "source": "image",
      "severity": "high",
      "label": "Phone number",
      "tip": "A phone number may allow direct contact. Hide it if it should stay private.",
      "text": "Phone number",
      "confidence": 0.88,
      "box": { "x": 0.12, "y": 0.36, "width": 0.28, "height": 0.08 }
    }
  ],
  "metadata": {
    "hasMetadata": false,
    "peopleDetection": { "face": "ok", "person": "ok" },
    "coverage": { "vision": "failed" }
  }
}
```

| Field | Meaning |
| --- | --- |
| `riskLevel` | Highest finding severity (`low`, `medium`, `high`), or `safe` for no findings. It does not certify that every check succeeded. |
| `findings` | Array of findings, possibly empty. Separate regions may have the same type. |
| `metadata` | File metadata and conditional detector statuses described below. |
| `scanId` | Optional string ID when the server receives confirmation of a saved summary within the wait period. Absence does not prove that a write failed. |

### Findings and public sources

The only public `source` values produced by `riskService.buildReport` are **`metadata`** and **`image`**.

| Origin | Public `source` | Details |
| --- | --- | --- |
| File GPS or device | `metadata` | Presence warning only, without a value or blur box. |
| Local OCR, face or person detector | `image` | Text is represented by a generic category description. |
| Local barcode/QR decoder | `image` | Internal `source: "barcode"` guides merging and field filtering before serialization. |
| Optional online Vision | `image` | Internal `source: "vision"` is normalized when building the report. Provider descriptions and raw replies are omitted. |
| Demo results or standalone people warning | `image` | Check `demo` and the warning rules below before treating these as detections. |

Do not use `source` to infer whether Vision ran. For example, a code containing personal information may produce an `email` finding with `source: "image"`. The internal detector names are not public source options.

Every finding includes `type`, `source`, `severity`, `label` and `tip`. A repeated recommendation may have an empty `tip`. Supported types are:

- `gps`, `device`, `id_card`, `phone`, `id_number`, `credit_card`, `email`, `social_handle`
- `boarding_pass`, `qr_code`, `barcode`, `passport`, `document`, `house_number`, `street_sign`, `package_label`
- `landmark`, `address`, `license_plate`, `school`, `screen`, `face`, `person`, `other`

Conditional fields:

- `box` contains normalized `x`, `y`, `width` and `height` relative to the oriented image. The origin is the top-left corner. Multiply horizontal values by the displayed image width and vertical values by its height. Create a blur area only when a box exists. A landmark or technical warning can lack a box.
- `confidence` is a detector score from 0 to 1 when available. `demo: true` marks synthetic mock findings.
- `suggested: true` appears only on a `screen` finding. A laptop, monitor or phone was recognized by its shape, and nothing private was confirmed on it. It is always `low`, labeled `Possible screen`. Show it as a suggestion and don't cover its box until the user accepts. It is omitted when the online check already reported the same screen.
- `text` is optional. Never rely on it for display or blur. The barcode worker classifies content internally. Barcode-derived findings allow only the five common fields, `box` and `confidence`. They exclude decoded or partially masked text, domains, itinerary details, previews and internal comparison keys. Visible text outside a code can be detected separately by OCR.
- Scan and History responses use `Cache-Control: no-store`. The scan response projects findings onto public fields and regenerates optional text from the category.

### File metadata

| Field | Type and meaning |
| --- | --- |
| `hasMetadata` | Boolean indicating that the parser detected metadata. A capture date alone does not create a finding. |

Clients migrating from older responses should check finding types for `gps` and `device`. The API omits `metadata.gps`, `metadata.device`, `metadata.takenAt` and finding `value`. Coordinates on either zero axis still trigger the GPS warning.

### Detector coverage

**People.** When available, `metadata.peopleDetection` contains separate `face` and `person` statuses. It is omitted in mock mode. Read both fields independently.

| Status | Meaning |
| --- | --- |
| `ok` | Detector completed, possibly with zero detections. |
| `missing` | A required local model file was not found. |
| `failed` | Detector initialization or execution failed. |
| `busy` | The local people detector was already occupied. |
| `invalid_image` | Preparing the input for people detection failed. |
| `timeout` | The people detection deadline expired. |

When this object is present and either status differs from `ok`, show an incomplete people check. The server appends a warning to the first finding's `tip`, or, if there are no findings, emits a standalone `other` finding labeled `Incomplete scan` with severity `low` and no box. Exclude that warning from detection counts and blur areas. Hide the low-risk badge if this warning is the only result.

**Vision.** The server includes `metadata.coverage.vision` only for a valid explicit request. Local-only responses omit `metadata.coverage`.

| Status | Meaning |
| --- | --- |
| `ok` | A completed, valid response, including an empty list. |
| `skipped` | Vision was disabled, had no usable key, or the server was in mock mode. No online call was made. |
| `failed` | Preparation, execution or validation failed. Examples include a timeout, rejection or unusable response. A partially invalid list may still contribute valid findings. |

**Frontend handling.** Remember whether the current upload requested Vision. If requested, treat any value other than `ok`, including absent coverage from an older server, as unconfirmed. Absence is normal without consent. If Vision failed or was skipped and the report would otherwise be empty, the API returns a low-severity `other` warning labeled `Incomplete scan` without a box, the same label used for incomplete people checks. Clients can hide it as a card and show only the incomplete banner. Its summary is `low` with category `other`. Existing detections retain their severity and boxes. Coverage remains the authoritative signal for completeness.

Show one **Scan incomplete** warning naming the affected checks. Suppress the green success message while incomplete. Keep genuine findings, their risk badge and their blur regions. Never interpret a missing people status object as proof of successful detection or show demo results as a clean scan.

### Errors

The scan controller and error middleware return JSON with a single `error` string. For example, a **503** response is:

```json
{ "error": "Scanner busy. Please retry." }
```

| HTTP | Exact `error` | Condition |
| --- | --- | --- |
| 400 | `No image was sent. Use the field name 'image'.` | The controller received no file. |
| 400 | `Only image files are allowed` | The declared file MIME type did not start with `image/`. |
| 400 | `The image could not be decoded.` | The upload cannot be decoded in either mode, including unsupported content, corrupt headers, empty files and truncated images. After an unrecognized detector error, the server decodes the upload once in memory to decide between 400 and 500. |
| 400 | `The image is too large to check.` | The image header describes more than 120,000,000 pixels (for example 12000x10001). Checked from the header before any detector runs, so a small file with a huge canvas is refused at once. |
| 400 | `HEIC photos are not supported.` | The upload cannot be decoded and its `ftyp` box names an HEVC brand (`heic`, `heix`, `heim`, `heis`, `hevc`, `hevx`, `hevm`, `hevs`). The bundled image library has no HEVC decoder. |
| 400 | `Invalid request` | Unexpected file field, multiple files, missing multipart boundary, malformed multipart header, premature end of form or malformed JSON. |
| 404 | `Not found` | Unknown path under `/api`, for example `GET /api/scans/123`. |
| 413 | `File too large` | File exceeds 10 MiB or the request parser returns 413. |
| 415 | `Something went wrong on the server` | For example, an unsupported JSON charset rejected by Express before the scan route. |
| 500 | `Something went wrong on the server` | Unclassified errors when the upload itself decodes, including a failed OCR or barcode worker or an unknown `AI_PROVIDER` value. |
| 503 | `Scanner busy. Please retry.` | Scan capacity or a local worker queue is full. Retry later. |
| 504 | `Detector timed out` | A local detector worker deadline reached the error handler. |

HEIC and AVIF files whose box chain is broken (a box of size 0, smaller than its header, or past the end of the file) skip the EXIF read and report no metadata. exifr 7.1.3 can loop forever on such files and freeze the server.

The browser client stops waiting after 90 seconds (`SCAN_TIMEOUT_MS`) and shows a timeout message. The server's own detector deadline is 60 seconds, so its 504 normally arrives first.

Other middleware statuses without a specific message use `Something went wrong on the server`. Do not infer a 503 or 504 from a people or Vision status alone. Those checks can return incomplete coverage in a 200 report.

## Storage and `GET /api/scans`

When MongoDB is connected, the server attempts an anonymous write of `riskLevel` and distinct allowlisted `findingTypes` only. An empty findings list produces `[]`. The model adds its own ID, timestamps and version. The write excludes photos, boxes, metadata values, OCR text, decoded codes, Vision responses and technical coverage details. The category `gps` indicates presence only. A standalone people warning can contribute `other`.

The active report remains available when storage is offline or fails. The server waits up to 2.5 seconds for the write. A late write may succeed without a returned `scanId`. A stored summary cannot establish whether all detectors completed.

If the server observes a client disconnect during detection, it lets the running checks settle and skips the summary write. Disconnecting cannot undo a write that already started.

**200 OK** on this branch, which has no authentication middleware supplying a trusted owner:

```json
[]
```

The endpoint never lists anonymous summaries. Query parameters, headers and request bodies cannot supply the owner. With a trusted server-side `req.user._id` and an active database connection, the query selects up to 20 newest records for that owner, returning only `_id`, `riskLevel`, distinct approved `findingTypes` and `createdAt`. Invalid risk levels or missing category arrays are filtered out. Missing or invalid ownership, unavailable storage and query errors all return `[]`.

---

## Scan history: `/api/history`

Results only, never images. Every request needs `X-Anonymous-Client-ID` (8 to 64 letters, numbers or `-`). Missing or invalid gives `400`.
The ID is created in the browser and shared with the settings feature through the `anonymous-client-id` key in `localStorage`.

A scan joins the history only when `POST /api/scans` also has `X-Save-History: true` and a valid `X-Anonymous-Client-ID`. History is **off by default**.

| Request | Response |
| --- | --- |
| `GET /api/history` | `{ scans, page, limit, total, totalPages, dbConnected }`, newest first |
| `GET /api/history/stats` | `{ total, byRisk, byType, thisWeek, lastWeek, insight, insightKey, dbConnected }` |
| `DELETE /api/history/:id` | `{ "deleted": 1 }`, or `404` if the scan is not hers |
| `DELETE /api/history` | `{ "deleted": 23 }`, deletes all her history |

Filters for `GET /api/history`: `riskLevel` (`high,medium`), `type` (`phone`), `from` / `to` (ISO dates, `to` includes the whole day), `page`, `limit` (max 50).

Each scan has only `_id`, `riskLevel`, `findingTypes` and `createdAt`. In the statistics, `risky` means medium or high, and `byType` counts photos, not findings. `insightKey` names the friendly sentence (`fewer_risky`, `tip_<type>` or `keep_going`, or `null` with no scans) so the app can show it in English, Hebrew or Arabic. `insight` is the same sentence in English.

Every answer, errors included, has `Cache-Control: no-store`. Without a database the `GET` requests return empty results with `dbConnected: false`. Other storage problems give `503`.

---

## `POST /api/advisor/explain`

Returns privacy recommendations for detected finding types
in the requested language.

**Request:** `application/json`

```json
{
  "types": ["phone"],
  "language": "en"
}
```

| field | type | notes |
|---|---|---|
| `types` | string[] | Up to 50 finding types |
| `language` | string | `en`, `he` or `ar`. Default: `en` |

**Response 200** (illustrative example)

```json
{
  "language": "en",
  "source": "static",
  "advice": [
    {
      "type": "phone",
      "title": "Phone number",
      "explanation": "A phone number may expose contact information.",
      "recommendation": "Blur the number before sharing.",
      "prevention": "Check images for visible contact details."
    }
  ],
  "unsupportedTypes": []
}
```


### Field notes

- `source`: `"cache" | "ai" | "static" | "mixed"`.
- `unsupportedTypes`: requested categories without available advice, including unsupported categories.
- Duplicate finding types are removed.
- Each finding type must be a non-empty string of up to 50 characters.
- Only approved or AI-verified cached translations with valid content are returned.
- The original English recommendation must also be verified.
- External advisor AI integration supports recommendation generation, validation and translation repair.
- AI generation is disabled by default and requires server configuration, an API key, a supported model and an available database.
- AI processing is limited to five finding types per request.
- Static fallback currently supports `phone`, `address` and `gps`.
- The frontend can display basic scan recommendations when extended advice is unavailable.
- The request contains no images or raw personal information.
- External AI receives generic finding categories and reusable advice content for generation, translation and validation.
- Live AI integration testing is still pending.


**Errors**

| status | when |
|---|---|
| 400 | Invalid finding types or unsupported language |
| 500 | Unexpected server error |

See [ADVISOR.md](ADVISOR.md) for architecture and implementation details.
