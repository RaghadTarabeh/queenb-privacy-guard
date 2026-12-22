import { providerSupportsVision } from "./aiService.js";
import { isVisionEnabled } from "./visionService.js";

// Configuration readiness for GET /api/health. True only when a consenting
// scan would prepare a Vision request. It never contacts the provider, so it
// does not prove that the key, model, billing or network work.
export function visionReady() {
  return providerSupportsVision() && isVisionEnabled();
}
