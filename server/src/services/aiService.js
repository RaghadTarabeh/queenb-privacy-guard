import { ocrAnalyze } from "./ocrService.js";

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

export async function analyzeImage(buffer, mimeType) {
  switch (PROVIDER) {
    case "mock":
      return mockAnalyze();
    case "tesseract":
      return ocrAnalyze(buffer); // real OCR + our text rules (see ocrService.js)
    // TODO: add a real provider, for example:
    // case "google-vision": return googleVisionAnalyze(buffer);
    // case "openai":        return openAIAnalyze(buffer, mimeType);
    default:
      throw new Error(`Unknown AI_PROVIDER: ${PROVIDER}`);
  }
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
