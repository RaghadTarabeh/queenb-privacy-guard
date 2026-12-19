/**
 * Privacy Advisor AI Service
 *
 * Provides an extensible entry point for future
 * AI provider integration.
 *
 * Prompts are built from finding categories.
 * No external AI provider is currently implemented.
 * The controller uses static advice when AI is unavailable.
 */
import { buildAdvisorPrompt } from "./advisorPrompt.js";

export async function generateAiAdvice(types) {
  const provider =
    process.env.ADVISOR_AI_PROVIDER || "none";

  if (provider === "none" || types.length === 0) {
    return null;
  }

  const prompt = buildAdvisorPrompt(types);

  switch (provider) {
    // Future AI provider integration

    default:
      console.warn(
        `Unsupported advisor AI provider: ${provider}`
      );

      return null;
  }
}