# 🛡️ Privacy Guard

An AI tool that checks photos **before they are posted** and warns about personal information:
home address, license plates, phone numbers, IDs, school names, screens, and the hidden location (GPS) inside the file.
It lets the user blur those areas and download a safe copy.

Built for girls aged 10-18, as part of the QueenB hackathon.

## Stack (MERN)
| Part | Tech | Folder |
|---|---|---|
| Frontend | React + Vite (also works as a Chrome extension) | `client/` |
| Backend | Node.js + Express | `server/` |
| Database | MongoDB + Mongoose | `server/src/models/` |
| AI | Local OCR, barcode and people detection, optional online Vision, or demo mode | `server/src/services/aiService.js` |

## How it works
```
React (client)  ──POST /api/scans (image)──▶  Express (server)
                                               ├─ metadataService  → GPS, device, date
                                               ├─ aiService        → what is SEEN in the photo
                                               ├─ riskService      → risk level + tips
                                               └─ MongoDB (optional) → anonymous risk and category summary
React  ◀──── report (JSON) ───────────────────┘
       → shows warnings, marks areas, blurs, downloads a safe copy
```

Full details: [`docs/API.md`](docs/API.md) · Privacy: [`docs/PRIVACY.md`](docs/PRIVACY.md) · Tasks: [`docs/TASKS.md`](docs/TASKS.md)

## Privacy Advisor

Multilingual privacy recommendations and prevention tips.
See [Advisor Documentation](docs/ADVISOR.md).



## Run it locally

### Quick way (recommended)
Use Node.js 26 (tested with 26.14.0, including the experimental module mocks in the tests).
From the repository root on a fresh checkout, run these commands in PowerShell.

```powershell
npm.cmd ci
npm.cmd ci --prefix server
npm.cmd ci --prefix client
npm.cmd run models:setup --prefix server
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
npm.cmd test
npm.cmd run dev
```

On macOS or Linux use `npm` and `cp`. Skip the copy commands for existing configuration.
For local scanning set `AI_PROVIDER=tesseract`, leave `MONGO_URI` and `OPENAI_API_KEY` empty
and set `VISION_ENABLED=false` in server/.env. Without a provider the server returns demo results.
The model command downloads and verifies the two local ONNX models. Missing models
give incomplete people coverage. English, Hebrew and Arabic OCR data come from npm
and are prepared in server/.tesseract-data on first use.

Open http://localhost:5173 and check http://localhost:5000/api/health.
Development restarts the backend on JavaScript edits under server/src.
Restart manually after configuration or dependency changes.

> Windows PowerShell error "running scripts is disabled"? Use `npm.cmd` instead of `npm`.

### Manual way
Use [Node.js](https://nodejs.org) 26 as above. Open **two terminals** in VS Code.

**Terminal 1: server**
```bash
cd server
npm install
npm run models:setup
cp .env.example .env      # Windows: copy .env.example .env
npm run dev
```
Check: http://localhost:5000/api/health → `{"status":"ok","visionAvailable":false}`

**Terminal 2: client**
```bash
cd client
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm run dev
```
Open http://localhost:5173

With `AI_PROVIDER=tesseract`, the server runs local image checks. The optional online check requires both server configuration and consent for each image. Check [detector coverage](docs/API.md#detector-coverage) before treating a scan as complete. With `AI_PROVIDER=mock` or no provider set, image analysis returns two demo findings. File metadata is still read in either mode.

### Possible screens
Screen checks are shared: a regular upload and a photo from WhatsApp Web go through the same local scan.
- A laptop, monitor or phone in the photo is listed as **Possible screen** with low risk. It is a suggestion, not confirmed private information, and it is not covered until you choose to cover it.
- The scan also reads the text on up to two of these screens. A phone number, email, ID number or payment card found there is a normal finding.
- All of this runs on our server. The online AI check still needs its own consent for every photo.

More details: [Local detection](server/LOCAL-DETECTION.md#possible-screens)

## Use it as a Chrome extension
```bash
cd client
npm run build
```
Then `chrome://extensions` → **Developer mode** → **Load unpacked** → choose `client/dist`.
(The server must be running.)

### WhatsApp Web (experimental)
On `https://web.whatsapp.com`, the extension holds one photo chosen with the attachment button and opens a review panel. You can cover areas, use the original or cancel, and you press Send yourself. The panel also opens when nothing was found, because checks can miss things. Automatic checks are off until you turn them on in the panel. If a check or the panel fails, WhatsApp gets the photo only after you choose to attach it. If attaching fails, nothing is attached and the next photo you choose is reviewed again.

- A laptop, monitor or phone in the photo is suggested as a possible private screen. Nothing is covered until you accept. Regular uploads get the same suggestions, see [Possible screens](#possible-screens).
- The online AI check appears only when the server offers it, and needs your consent for every photo.
- Drag and drop, paste and several photos at once are **not** checked.
- Protection is not guaranteed: WhatsApp can change its page at any time.
- The page scripts are in `client/public/whatsapp/`, and the panel is in `client/src/integrations/whatsapp/`.

## Team workflow
- Never work directly on `main`.
- `git checkout -b feature/<name>` → commit → push → Pull Request → a teammate reviews → merge.
- **Never commit** `.env`, API keys, or photos with real personal information.

## Team
- miral1612
- tov-debug
