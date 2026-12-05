# 👑 QueenB Privacy Guard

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
| AI | pluggable (mock for now) | `server/src/services/aiService.js` |

## How it works
```
React (client)  ──POST /api/scans (image)──▶  Express (server)
                                               ├─ metadataService  → GPS, device, date
                                               ├─ aiService        → what is SEEN in the photo
                                               ├─ riskService      → risk level + tips
                                               └─ MongoDB          → saves results only (never the photo)
React  ◀──── report (JSON) ───────────────────┘
       → shows warnings, marks areas, blurs, downloads a safe copy
```
Full details: [`docs/API.md`](docs/API.md) · Tasks: [`docs/TASKS.md`](docs/TASKS.md)

## Run it locally

### Quick way (recommended)
First time only:
```bash
npm install
npm run setup
copy server\.env.example server\.env
copy client\.env.example client\.env
```
Every time:
```bash
npm run dev
```
This starts the server and the client together in one terminal.

> Windows PowerShell error "running scripts is disabled"? Use `npm.cmd` instead of `npm`.

### Manual way
You need [Node.js](https://nodejs.org) (LTS). Open **two terminals** in VS Code.

**Terminal 1: server**
```bash
cd server
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm run dev
```
Check: http://localhost:5000/api/health → `{"status":"ok"}`

**Terminal 2: client**
```bash
cd client
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm run dev
```
Open http://localhost:5173

The AI is in **mock** mode: it always returns 2 fake findings (marked "demo"), so the UI can be built before the real AI is ready.

## Use it as a Chrome extension
```bash
cd client
npm run build
```
Then `chrome://extensions` → **Developer mode** → **Load unpacked** → choose `client/dist`.
(The server must be running.)

## Team workflow
- Never work directly on `main`.
- `git checkout -b feature/<name>` → commit → push → Pull Request → a teammate reviews → merge.
- **Never commit** `.env`, API keys, or photos with real personal information.

## Team
- miral1612
- tov-debug
