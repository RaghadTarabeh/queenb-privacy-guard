# Tasks

Initial split. We can change it any time.
Each task is a branch: `feature/<short-name>` → Pull Request → review by a teammate → merge.

Legend: ✅ skeleton exists in the repo · ⬜ to do

---

## Frontend (React) · `client/`
| | Task | Where |
|---|---|---|
| ✅ | Upload a photo + preview | `components/ImageUploader.jsx` |
| ✅ | Show results and warnings | `components/RiskReport.jsx` |
| ✅ | Mark sensitive areas on the photo | `components/ImagePreview.jsx` |
| ✅ | Blur + download the fixed photo | `utils/blur.js` |
| ⬜ | Final design (colors, fonts, logo) | `App.css` |
| ⬜ | Languages: Hebrew / Arabic / English + RTL | new `i18n/` folder |
| ⬜ | Friendly explanations for ages 10-18 ("why is this risky?") | `RiskReport.jsx` |
| ⬜ | Run the build as a Chrome extension and test it | `public/manifest.json` |

## Backend (Express) · `server/`
| | Task | Where |
|---|---|---|
| ✅ | Server + `/api/health` | `src/index.js` |
| ✅ | Receive images from the client | `routes/scanRoutes.js`, `middleware/upload.js` |
| ✅ | Risk level + tips | `services/riskService.js` |
| ✅ | Error handling | `middleware/errorHandler.js` |
| ⬜ | Connect the real AI service | `services/aiService.js` |
| ⬜ | Rate limit (stop abuse of the AI key) | middleware |
| ⬜ | Deploy (Render / Railway) | |

## AI & Image Processing
| | Task | Where |
|---|---|---|
| ✅ | Metadata check (GPS, device, date) | `services/metadataService.js` |
| ⬜ | Choose an AI service (compare 2-3, see below) | `docs/` |
| ⬜ | Detect personal info + its location (box) in the photo | `services/aiService.js` |
| ⬜ | Text rules: phone, ID number, plates, addresses (HE/AR/EN) | new `services/textRules.js` |
| ⬜ | Collect test photos **without real personal info** | `test-images/` (not uploaded to GitHub) |

Options to compare:
- **Google Cloud Vision**: OCR + text positions; has a free monthly quota.
- **OpenAI / Claude vision**: understands context ("this is a school uniform") but boxes are less exact.
- **Tesseract.js**: free OCR, runs locally, no key; text only.
- A common mix: OCR for text + positions, a vision model for context.

## Database (MongoDB) · `server/src/models/`
| | Task | Where |
|---|---|---|
| ✅ | Models: `Scan`, `User` | `models/` |
| ✅ | Connect to server (optional) | `config/db.js` |
| ⬜ | Create a MongoDB Atlas cluster and share the URI (privately!) | `.env` |
| ⬜ | Sign up / user preferences | `models/User.js` + new routes |
| ⬜ | Scan history page | client + `GET /api/scans` |

> 🔒 Privacy rule: **we never save photos**, only results. History is off by default.

---

## Suggested order
1. **Week 1:** everyone runs the project locally. Frontend works with the mock AI. AI chooses a service.
2. **Week 2:** real AI connected. Text rules. Design.
3. **Week 3:** database + history, languages, Chrome extension build.
4. **Week 4:** testing with real users (QueenB girls?), bug fixes, presentation.
