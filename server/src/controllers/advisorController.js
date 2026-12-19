
/**
 * Privacy Advisor Controller
 *
 * Orchestrates multilingual privacy recommendations.
 * Validates requests, filters unsupported finding types,
 * retrieves cached advice, and attempts AI generation
 * for missing recommendations.
 *
 * Static advice is used when verified AI advice
 * is unavailable.
 */
import { getAdvice } from "../services/advisorService.js";
import { generateAiAdvice } from "../services/advisorAiService.js";
import { getAllowedFindingTypes } from "../services/riskService.js";

import {
  getCachedAdvice,
  saveAdvice,
} from "../services/advisorCacheService.js";

import {
  validateTranslation,
} from "../services/advisorValidationService.js";

const allowedTypes = new Set(getAllowedFindingTypes());

const languages = ["en", "he", "ar"];

const fields = [
  "title",
  "explanation",
  "recommendation",
  "prevention",
];
// Checks that all required advice fields contain
// non-empty strings before further verification.
function isValidTranslation(translation) {
  return (
    translation &&
    fields.every(
      (field) =>
        typeof translation[field] === "string" &&
        translation[field].trim().length > 0
    )
  );
}

export async function explainFindings(req, res, next) {
  try {
    const { types, language = "en" } = req.body || {};

    // 1. Validate request
    if (
      !Array.isArray(types) ||
      types.length > 50 ||
      !types.every(
        (type) =>
          typeof type === "string" &&
          type.length > 0 &&
          type.length <= 50
      )
    ) {
      return res.status(400).json({
        error: "Invalid finding types",
      });
    }

    if (!languages.includes(language)) {
      return res.status(400).json({
        error: "Unsupported language",
      });
    }

    const requestedTypes = [...new Set(types)];

    const uniqueTypes = requestedTypes.filter(
      (type) => allowedTypes.has(type)
    );

    const results = new Map();
    const sources = new Set();

    // 2. Search MongoDB
    const cachedAdvice = await getCachedAdvice(
      uniqueTypes,
      language
    );

    for (const item of cachedAdvice) {
      results.set(item.type, item);
      sources.add("cache");
    }

    // 3. Find missing advice
    const missingTypes = uniqueTypes.filter(
      (type) => !results.has(type)
    );

    // 4. Generate missing advice using AI
    if (missingTypes.length > 0) {
      try {
        const aiResult = await generateAiAdvice(
          missingTypes
        );

        if (Array.isArray(aiResult?.advice)) {
          for (const item of aiResult.advice) {
            if (
              !item ||
              !missingTypes.includes(item.type) ||
              results.has(item.type) ||
              !isValidTranslation(item.translations?.en)
            ) {
              continue;
            }

            const translations = {};

            // 5. Validate each language
            for (const lang of languages) {
              const translation =
                item.translations?.[lang];

              if (!isValidTranslation(translation)) {
                continue;
              }

              const content = Object.fromEntries(
                fields.map((field) => [
                  field,
                  translation[field].trim(),
                ])
              );

              const verification =
                await validateTranslation(
                  item.type,
                  item.translations.en,
                  content,
                  lang
                );

              translations[lang] = {
                ...content,
                status:
                  verification.status === "ai_verified"
                    ? "ai_verified"
                    : verification.status === "rejected"
                      ? "rejected"
                      : "pending",
                verifiedAt: verification.verifiedAt,
                verificationNotes:
                  verification.verificationNotes,
              };
            }

            // 6. Save advice to MongoDB
            await saveAdvice(
              item.type,
              translations,
              "ai"
            );

            const selected = translations[language];

            if (selected?.status === "ai_verified") {
              results.set(item.type, {
                type: item.type,
                title: selected.title,
                explanation: selected.explanation,
                recommendation: selected.recommendation,
                prevention: selected.prevention,
              });

              sources.add("ai");
            }
          }
        }
      } catch {
        console.warn(
          "Advisor AI failed. Using static advice."
        );
      }
    }

    // 7. Static fallback
    for (const type of uniqueTypes) {
      if (!results.has(type)) {
        const fallback = getAdvice(type, language);

        if (fallback) {
          results.set(type, fallback);
          sources.add("static");
        }
      }
    }

    // 8. Return response
    const advice = uniqueTypes
      .map((type) => results.get(type))
      .filter(Boolean);

    const source =
      sources.size > 1
        ? "mixed"
        : [...sources][0] || "static";

    return res.json({
      language,
      source,
      advice,
      unsupportedTypes: requestedTypes.filter(
        (type) => !results.has(type)
      ),
    });

  } catch (error) {
    next(error);
  }
}