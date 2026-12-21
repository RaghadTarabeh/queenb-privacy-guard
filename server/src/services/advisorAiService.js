/**
 * Privacy Advisor AI Service
 *
 * Generates multilingual privacy recommendations
 * and repairs missing or rejected translations.
 *
 * Only supported risk categories and generic
 * recommendation content are sent.
 */

import {
  buildAdvisorPrompt,
  buildRepairPrompt,
} from "./advisorPrompt.js";

import {
  requestAdvisorJson,
} from "./advisorOpenAiService.js";

import {
  getAllowedFindingTypes,
} from "./riskService.js";

const allowedTypes = new Set(getAllowedFindingTypes());

const TARGET_LANGUAGES = ["he", "ar"];

const MAX_BATCH_SIZE = 5;
const MAX_FIELD_LENGTH = 2000;

const CONTENT_FIELDS = [
  "title",
  "explanation",
  "recommendation",
  "prevention",
];

// Required structure for each language.
const translationSchema = {
  type: "object",
  additionalProperties: false,
  required: CONTENT_FIELDS,
  properties: {
    title: { type: "string" },
    explanation: { type: "string" },
    recommendation: { type: "string" },
    prevention: { type: "string" },
  },
};

// Validate and extract generic recommendation content.
function normalizeContent(content) {
  if (
    !content ||
    !CONTENT_FIELDS.every(
      (field) =>
        typeof content[field] === "string" &&
        content[field].trim().length > 0 &&
        content[field].trim().length <= MAX_FIELD_LENGTH
    )
  ) {
    return null;
  }

  return Object.fromEntries(
    CONTENT_FIELDS.map((field) => [
      field,
      content[field].trim(),
    ])
  );
}

// Schema for new multilingual recommendations.
function buildAdviceSchema(types) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["advice"],
    properties: {
      advice: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["type", "translations"],
          properties: {
            type: {
              type: "string",
              enum: types,
            },
            translations: {
              type: "object",
              additionalProperties: false,
              required: ["en", "he", "ar"],
              properties: {
                en: translationSchema,
                he: translationSchema,
                ar: translationSchema,
              },
            },
          },
        },
      },
    },
  };
}

// Schema for replacement translations.
function buildRepairSchema(types) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["repairs"],
    properties: {
      repairs: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "type",
            "language",
            "translation",
          ],
          properties: {
            type: {
              type: "string",
              enum: types,
            },
            language: {
              type: "string",
              enum: TARGET_LANGUAGES,
            },
            translation: translationSchema,
          },
        },
      },
    },
  };
}

/**
 * Generate new recommendations in three languages.
 */
export async function generateAiAdvice(types) {
  if (!Array.isArray(types)) {
    return null;
  }

  const uniqueTypes = [...new Set(types)]
    .filter((type) => allowedTypes.has(type))
    .slice(0, MAX_BATCH_SIZE);

  if (uniqueTypes.length === 0) {
    return null;
  }

  const prompt = buildAdvisorPrompt(uniqueTypes);
  const schema = buildAdviceSchema(uniqueTypes);

  return requestAdvisorJson(
    prompt,
    "privacy_advice",
    schema
  );
}

/**
 * Repair translations using stored English advice.
 *
 * Expected input:
 * [
 *   {
 *     type: "phone",
 *     english: { title, explanation,
 *                recommendation, prevention },
 *     languages: ["he", "ar"]
 *   }
 * ]
 */
export async function repairAiTranslations(items) {
  if (!Array.isArray(items)) {
    return null;
  }

  const validItems = [];
  const seenTypes = new Set();

  for (const item of items) {
    if (
      !item ||
      !allowedTypes.has(item.type) ||
      seenTypes.has(item.type) ||
      !Array.isArray(item.languages)
    ) {
      continue;
    }

    const english = normalizeContent(item.english);

    if (!english) {
      continue;
    }

    const languages = [...new Set(item.languages)]
      .filter((lang) =>
        TARGET_LANGUAGES.includes(lang)
      );

    if (languages.length === 0) {
      continue;
    }

    validItems.push({
      type: item.type,
      english,
      languages,
    });

    seenTypes.add(item.type);

    if (validItems.length >= MAX_BATCH_SIZE) {
      break;
    }
  }

  if (validItems.length === 0) {
    return null;
  }

  const types = validItems.map(
    (item) => item.type
  );

  const prompt = buildRepairPrompt(validItems);
  const schema = buildRepairSchema(types);

  const response = await requestAdvisorJson(
    prompt,
    "privacy_advice_repair",
    schema
  );

  if (!Array.isArray(response?.repairs)) {
    return null;
  }

  // Accept only requested type/language combinations.
  const expected = new Set(
    validItems.flatMap((item) =>
      item.languages.map(
        (lang) => `${item.type}:${lang}`
      )
    )
  );

  const repairs = new Map();
  const seen = new Set();

  for (const item of response.repairs) {
    if (!item) {
      continue;
    }

    const key = `${item.type}:${item.language}`;

    if (!expected.has(key)) {
      continue;
    }

    // Reject duplicate results.
    if (seen.has(key)) {
      repairs.delete(key);
      continue;
    }

    seen.add(key);

    const translation = normalizeContent(
      item.translation
    );

    if (!translation) {
      continue;
    }

    repairs.set(key, {
      type: item.type,
      language: item.language,
      translation,
    });
  }

  return {
    repairs: [...repairs.values()],
  };
}