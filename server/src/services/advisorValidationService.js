import {
  buildValidationPrompt,
  buildBatchValidationPrompt,
} from "./advisorValidationPrompt.js";

import {
  requestAdvisorJson,
} from "./advisorOpenAiService.js";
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
const languages = ["en", "he", "ar"];

function buildValidationSchema(types) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["results"],
    properties: {
      results: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "type",
            "language",
            "isValid",
            "issues",
          ],
          properties: {
            type: {
              type: "string",
              enum: types,
            },
            language: {
              type: "string",
              enum: languages,
            },
            isValid: {
              type: "boolean",
            },
            issues: {
              type: "array",
              items: {
                type: "string",
              },
            },
          },
        },
      },
    },
  };
}

// Validate multiple recommendations in one request.
export async function validateAdviceBatch(advice) {
  if (!Array.isArray(advice) || advice.length === 0) {
    return null;
  }

  const types = [...new Set(
    advice.map((item) => item.type)
  )];

  const prompt = buildBatchValidationPrompt(advice);
  const schema = buildValidationSchema(types);

  return requestAdvisorJson(
    prompt,
    "privacy_advice_validation",
    schema
  );
}