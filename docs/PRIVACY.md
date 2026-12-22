# Privacy and data protection

This page describes how a photo moves through Privacy Guard and what the app keeps. It reflects the code on `raghad/text-detection`. Field details are in [API.md](API.md).

## Photo lifecycle

| Step | What happens to the photo |
| --- | --- |
| Choosing a photo | The browser shows a local preview from an object URL. Choosing another photo releases the previous URL and clears the previous report, blur areas and undo history. |
| Upload | One `multipart/form-data` request to the app's own server. Choosing another photo cancels the older request, and a late reply from it is ignored. |
| Server upload handling | Multer keeps the file in memory (`memoryStorage`), with a 10 MiB limit. The server code does not write uploads to disk. |
| Local detectors | File metadata, OCR, barcode/QR decoding and face/person detection run on the server. Worker threads receive pixel copies per job. A failed or timed-out worker is replaced before it receives another image. |
| Optional online check | Only with server configuration and the user's consent for that photo. See [Online AI check](#online-ai-check). |
| Report | Returned to the browser and used for the warnings and blur areas. |
| Storage | When MongoDB is connected, only an anonymous summary is written. See [Storage and history](#storage-and-history). |
| Download | The browser draws the oriented photo and the blur areas on a canvas and exports a new JPEG. |

Memory is released by the JavaScript runtime. The app does not keep references to finished uploads, but it cannot guarantee when memory is overwritten.

## What the report contains

- Text and barcode findings contain a category, label, tip, confidence and box. They do not contain the recognized text, the decoded code contents, partial masks or link hostnames.
- Barcode and QR contents are decoded inside a worker thread to classify the code. The contents are not returned, logged or stored. The category itself can reveal what kind of information the code holds, for example `email` or `boarding_pass`.
- The scanner uses EXIF locally. The API returns a metadata presence flag and category warnings. It omits coordinates, device details, capture time and raw finding values. Only the four numeric region fields pass through each box.
- Scan and History routes request `no-store` from HTTP caches. The active page still holds the report in memory.
- Error responses contain one fixed message. Stack traces, file paths and provider errors are not returned.

## Online AI check

- It runs only when `AI_PROVIDER=tesseract`, `VISION_ENABLED=true`, an `OPENAI_API_KEY` is set and the request contains exactly one `allowExternalAI=true` field. Consent is not reused for the next photo, and the checkbox resets after each photo.
- The server sends an oriented, resized JPEG re-encoded without the original EXIF metadata. Visible information in the pixels, including readable codes, is still sent. Decoded barcode contents are not sent separately.
- The request uses `store: false`. This does not mean the provider keeps nothing. See the provider's own data policy.
- If a requested check is unavailable or fails, the report marks it incomplete. An otherwise empty report gets a low-severity warning so the summary cannot indicate a safe scan. Provider errors are not returned by the app.
- With `VISION_DIAGNOSTICS=true`, a failure prints one fixed diagnostic code on the server console, such as `vision_auth`. It is off by default, so the console does not show when someone used the online check. The provider's message, the key, the request and the photo are never logged. See [service diagnostics](API.md#service-diagnostics).
- This check is separate from the Privacy Advisor. The Advisor never receives the photo and does not use this consent.

## Privacy Advisor

The Privacy Advisor provides reusable educational recommendations for detected privacy risks.

### Data sent to the advisor

- Generic finding categories, such as `phone`, `address` or `gps`.
- The requested interface language.
- No uploaded images, image pixels, bounding boxes or detected personal values are included in advisor API requests.

### External advisor AI

- Advisor AI is disabled by default.
- It requires separate server configuration, a valid API key, a supported model and an available MongoDB database.
- When enabled, generic finding categories and reusable recommendation content may be sent to OpenAI for advice generation, translation, validation and translation repair.
- Finding categories are derived from scan results and may reveal the types of information detected.
- Actual phone numbers, addresses, GPS coordinates, recognized text and uploaded images are not sent by the advisor.
- Advisor AI requests use `store: false`. This does not guarantee zero provider retention.
- The advisor operates independently of the optional external image analysis feature.
- The per-photo consent setting for external image analysis does not control advisor AI.
- The project's user-facing privacy disclosures must explain this separate processing before advisor AI is enabled.

### Advisor recommendation storage

MongoDB may store reusable AI-generated privacy recommendations, including:

- Generic finding categories.
- English, Hebrew and Arabic advice.
- Translation verification statuses.
- Verification dates and notes.
- Recommendation source, version and timestamps.

These records are shared recommendation content, not individual scan histories.

The advisor cache does not intentionally store uploaded images or detected personal values.

Only verified recommendations with valid content are eligible for retrieval from the cache.

AI verification is automated and does not guarantee complete accuracy.

### Advisor reliability

- Cached recommendations reduce repeated external AI requests.
- Request limits, timeouts and cooldowns reduce unnecessary AI usage.
- Static recommendations are available for phone numbers, addresses and GPS locations.
- Basic scan recommendations may be displayed when extended advice is unavailable.
- Live external advisor AI integration testing is still pending.

See [ADVISOR.md](ADVISOR.md) for architecture, configuration and implementation details.



## Storage and history

- Without `MONGO_URI` the server runs without a database and stores nothing.
- If the database cannot be reached, scans continue without storage. The console prints only a fixed code, such as `db_timeout`, never the URI, host, IP address or credentials.

- When MongoDB is connected, preferences are stored on the server and keyed by a random anonymous `clientId` generated in the browser. The ID is kept in that device's browser storage when available (otherwise only in memory for the page session), is not linked to a person, and preferences do not sync across devices.
- Application preference data is limited to `clientId`, `defaultLevel`, `skipTypes`, and creation/update timestamps. Preference records never contain images, recognized text, or scan findings.

- With a database, each scan stores only `riskLevel` and the list of finding categories, plus generated ID and timestamps. No photos, boxes, recognized text, coordinates, device names, decoded codes or raw image-analysis provider replies are stored in scan summaries.
- The separate advisor cache stores reusable recommendation content as described in the Privacy Advisor section above.

- **Scan history is off by default.** When the user turns on "Save my scan history", new scan summaries also store a random anonymous ID created in her browser. It is not linked to a name, email or account. The history page uses it to show and delete only her own scans.
- **History and settings share this ID.** Someone with access to the database could therefore link a user's saved settings to her scan history. Neither contains her name or email. Turning on history is a separate choice: saving settings never turns it on, and that choice is kept only in the browser.
- If the browser cannot save her choice, turning history off still works at once, and the page tells her that the choice may be forgotten after a reload.
- History answers are sent with `Cache-Control: no-store`, so browsers and proxies do not keep a copy.
- The ID is not a login and does not give the security of an account. It works like a key: anyone who has it can read or delete that history. It stays in the browser's `localStorage`, so clearing browser data makes the old history unreachable from the app.
- Turning history off stops saving the ID with new scans. Older scans stay until she deletes them on the history page.
- `GET /api/scans` returns `[]` until a trusted signed-in user exists. It never lists anonymous summaries.
- Categories and timestamps can still be sensitive. This route has no automatic summary expiry. A disconnected client can prevent a new write, but cannot undo a write or provider request already in progress.

## Browser state and verification scope

The settings helper persists the blur level and skipped categories under `settings` in extension local storage when available, otherwise in localStorage. No scan image or report is written there by the app. The reviewed scan path has no sessionStorage or IndexedDB writes. Clear all removes blur areas and allows undo. The photo and report remain available, and downloading at that point can expose all visible information. A failed upload can retain its preview URL until replacement or page disposal.

The Windows review used synthetic uploads, an isolated Chrome profile and mocked provider and database calls. Run `node --experimental-test-module-mocks --test test/scan-storage.test.js test/visionCoverage.test.js test/vision-privacy.test.js` from `server` to repeat the API checks. These tests do not establish provider retention, deployed proxy logging, database backups, browser memory erasure or what a user does with a downloaded copy.

## Downloaded photo

Checked in Chrome on Windows with a synthetic photo containing GPS, camera make and model, capture date and a rotated orientation:

- The exported JPEG has no EXIF block, so GPS, device, date and the embedded thumbnail are removed.
- The export has the displayed orientation and size, and the blur areas match the detected boxes.

## Limits of blur

Blur hides information from a casual viewer. It is not a guaranteed redaction:

- In a local check with a synthetic phone number, our own OCR could still read the number after the **Low** blur level. After **Medium** and **High** it could not. Automatically detected areas use **High** by default.
- Information can remain readable from context outside the box, for example a name next to a blurred number.
- A box can miss part of the information. For example, a barcode box covers the bars and may not cover the digits printed under them.
- For information that must never be recovered, cover it with a solid shape or crop it out before sharing.

## Known limitations

- Detection is not complete. A clean report does not prove that a photo contains no personal information.
- The local people models are not in Git. Without them, people checks report `missing` and the scan is shown as incomplete.
- Development logs contain only the HTTP status of failed requests, fixed messages and fixed diagnostic codes. Library warnings, such as OCR resolution warnings, can appear in the console without image content.
