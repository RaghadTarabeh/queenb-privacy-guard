import {
  buildValidationPrompt,
} from "./advisorValidationPrompt.js";

export async function validateTranslation(
  type,
  original,
  translation,
  language
) {
  const provider =
    process.env.ADVISOR_AI_PROVIDER || "none";

  if (provider === "none") {
    return {
      status: "pending",
      verifiedAt: null,
      verificationNotes: "AI provider is not connected",
    };
  }

  const prompt = buildValidationPrompt(
    type,
    original,
    translation,
    language
  );

  switch (provider) {
    // Future AI provider integration

    default:
      return {
        status: "pending",
        verifiedAt: null,
        verificationNotes: "Unsupported AI provider",
      };
  }
}