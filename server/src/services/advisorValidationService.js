import {
  buildValidationPrompt,
} from "./advisorValidationPrompt.js";
// Translations remain pending until an AI validation provider
// is implemented and successfully verifies their content.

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