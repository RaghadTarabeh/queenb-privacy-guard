import sharp from "sharp";
import { iou } from "./geometry.js";
import { detectPeople } from "./peopleService.js";
import { ocrAnalyze } from "./ocrService.js";
import { barcodeAnalyze } from "./barcodeService.js";
import { visionAnalyze } from "./visionService.js";

// AI & Image Processing team works here.
//
// analyzeImage() must return a list of findings in THIS shape (see docs/API.md):
// [
//   {
//     type: "phone" | "id_card" | "license_plate" | "address" | "school" | "screen" | "face" | "other",
//     box: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 },  // relative to image size (0..1)
//     confidence: 0.92,                                    // 0..1
//     text: "054-1234567"                                  // optional: the text that was read
//   }
// ]
//
// Boxes are RELATIVE (0..1) so they work for any image size on the screen.

const PROVIDER = process.env.AI_PROVIDER || "mock";
let activeScans = 0;

// Only the real scan provider runs Vision. Demo scans never send a request.
export function providerSupportsVision() {
  return PROVIDER === "tesseract";
}

export async function analyzeImage(buffer, mimeType, allowExternalAI = false, coverage = {}) {
  switch (PROVIDER) {
    case "mock":
      // Real detectors decode their own input. Demo findings otherwise bypass decoding.
      await sharp(buffer).resize(1, 1).raw().toBuffer();
      if (allowExternalAI === true) coverage.vision = "skipped";
      return mockAnalyze();
    case "tesseract": {
      // People detection always stays local, independent of Vision consent.
      //   ocrAnalyze     -> text in the photo (phones, addresses, schools...)      our server
      //   barcodeAnalyze -> barcodes and QR codes (boarding passes, links...)      our server
      //   visionAnalyze  -> objects (passport, ID card, house number, uniform...)  OpenAI,
      //                     requires server opt-in and consent for this scan
      if (activeScans >= 2) {
        throw Object.assign(new Error("Scanner busy. Please retry."), { status: 503 });
      }
      activeScans++;
      try {
        // Keep the slot until all siblings settle, including on a failed scan.
        const results = await Promise.allSettled([
          ocrAnalyze(buffer),
          barcodeAnalyze(buffer),
          visionAnalyze(buffer, allowExternalAI, coverage),
          detectPeople(buffer).catch(() => ({ findings: [], coverage: { face: "failed", person: "failed" } })),
        ]);
        const failure = results.find(r => r.status === "rejected");
        if (failure) throw failure.reason;
        const [textFindings, codeFindings, objectFindings, people] = results.map(r => r.value);
        Object.assign(coverage, people.coverage);
        const screens = people.screens ?? [];
        const screenText = screens.length ? await readScreenText(buffer, screens) : [];
        const found = mergeFindings([
          ...codeFindings, ...textFindings,
          ...screenText.filter(s => !textFindings.some(f => f.type === s.type && iou(f.box, s.box) > 0.3)),
          ...people.findings,
        ], objectFindings);
        return [...found, ...suggestScreens(screens, objectFindings)];
      } finally {
        activeScans--;
      }
    }
    default:
      throw new Error(`Unknown AI_PROVIDER: ${PROVIDER}`);
  }
}

// An extra look, loaded only for a photo with a screen. A failure must not lose other findings.
async function readScreenText(buffer, screens) {
  try {
    const { readScreens } = await import("./screenService.js");
    return await readScreens(buffer, screens);
  } catch {
    return [];
  }
}

// A device was recognized, but nobody read it. The user decides whether to cover it.
// The online check may already have reported the same screen as a real finding.
export function suggestScreens(screens, objects = []) {
  return screens.filter(s => !objects.some(o => o.type === "screen" && iou(o.box, s.box) > 0.3))
    .map(({ box, confidence }) => ({ type: "screen", box, confidence, suggested: true }));
}

// Fake results so the Frontend team can build the UI before the real AI is ready.
function mockAnalyze() {
  return [
    {
      type: "license_plate",
      box: { x: 0.35, y: 0.7, width: 0.3, height: 0.08 },
      confidence: 0.9,
      text: "12-345-67",
      demo: true,
    },
    {
      type: "address",
      box: { x: 0.08, y: 0.12, width: 0.25, height: 0.06 },
      confidence: 0.75,
      text: "Rehov Herzl 15",
      demo: true,
    },
  ];
}

// Prefer readable text only for comparable regions. Preserve broader evidence.
export function mergeFindings(exact, objects) {
  const merged = [...exact];
  for (const object of objects) {
    const index = merged.findIndex(f => {
      if (!f.box || !object.box || f.source === "barcode") return false;
      const equivalent = f.type === object.type ||
        (f.type === "address" && object.type === "street_sign") ||
        (f.type === "street_sign" && object.type === "address");
      return equivalent && iou(f.box, object.box) >= 0.65;
    });
    if (index < 0) merged.push(object);
    else if (object.type === "address" && merged[index].type === "street_sign") {
      // Keep the stronger classification with its own confidence and the text region.
      merged[index] = { ...object, box: merged[index].box };
    }
  }
  return merged;
}
