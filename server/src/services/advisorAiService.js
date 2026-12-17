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