/**
 * Privacy Advisor Controller
 *
 * Retrieves, generates, repairs, validates and stores
 * reusable multilingual privacy recommendations.
 */

import { getAdvice } from "../services/advisorService.js";

import {
  generateAiAdvice,
  repairAiTranslations,
} from "../services/advisorAiService.js";

import {
  getAllowedFindingTypes,
} from "../services/riskService.js";

import {
  getCachedAdvice,
  getStoredAdvice,
  saveAdvice,
} from "../services/advisorCacheService.js";

import {
  validateAdviceBatch,
} from "../services/advisorValidationService.js";

import {
  tryStartAdvice,
  finishAdvice,
} from "../services/advisorRetryService.js";

const allowedTypes = new Set(getAllowedFindingTypes());

const languages = ["en", "he", "ar"];

const fields = [
  "title",
  "explanation",
  "recommendation",
  "prevention",
];

const MAX_AI_BATCH_SIZE = 5;
const MAX_FIELD_LENGTH = 2000;

const VERIFIED_STATUSES = [
  "approved",
  "ai_verified",
];

function isVerified(translation) {
  return VERIFIED_STATUSES.includes(
    translation?.status
  );
}

function isValidTranslation(translation) {
  return Boolean(
    translation &&
    fields.every(
      (field) =>
        typeof translation[field] === "string" &&
        translation[field].trim().length > 0 &&
        translation[field].trim().length <= MAX_FIELD_LENGTH
    )
  );
}

function isUsableTranslation(translation) {
  return (
    isVerified(translation) &&
    isValidTranslation(translation)
  );
}

function normalizeTranslation(translation) {
  return Object.fromEntries(
    fields.map((field) => [
      field,
      translation[field].trim(),
    ])
  );
}

function normalizeAdvice(item) {
  if (
    !item ||
    !allowedTypes.has(item.type) ||
    !isValidTranslation(item.translations?.en)
  ) {
    return null;
  }

  const translations = {};

  for (const lang of languages) {
    const translation = item.translations?.[lang];

    if (isValidTranslation(translation)) {
      translations[lang] =
        normalizeTranslation(translation);
    }
  }

  return {
    type: item.type,
    translations,
  };
}

function hasVerifiedContent(item) {
  return languages.some(
    (lang) => isVerified(item.translations?.[lang])
  );
}

function hasCompleteVerifiedAdvice(item) {
  return languages.every(
    (lang) =>
      isUsableTranslation(item?.translations?.[lang])
  );
}

// Retrieve a verified recommendation for display.
function getVerifiedAdvice(item, language) {
  const english = item?.translations?.en;
  const selected = item?.translations?.[language];

  if (
    !isUsableTranslation(english) ||
    !isUsableTranslation(selected)
  ) {
    return null;
  }

  return {
    type: item.type,
    ...normalizeTranslation(selected),
  };
}

// Build a lookup of verification results.
// Duplicate results are rejected.
function buildVerificationMap(validation, advice) {
  const map = new Map();
  const seen = new Set();

  if (!Array.isArray(validation?.results)) {
    return map;
  }

  const expected = new Set(
    advice.flatMap((item) =>
      Object.keys(item.translations).map(
        (lang) => `${item.type}:${lang}`
      )
    )
  );

  for (const result of validation.results) {
    if (!result) {
      continue;
    }

    const key = `${result.type}:${result.language}`;

    if (!expected.has(key)) {
      continue;
    }

    if (seen.has(key)) {
      map.delete(key);
      continue;
    }

    seen.add(key);

    if (
      typeof result.isValid !== "boolean" ||
      !Array.isArray(result.issues) ||
      !result.issues.every(
        (issue) => typeof issue === "string"
      )
    ) {
      continue;
    }

    map.set(key, result);
  }

  return map;
}

// Convert verification results into database records.
function buildVerifiedTranslations(
  item,
  verificationMap
) {
  const translations = {};

  const englishVerification = verificationMap.get(
    `${item.type}:en`
  );

  const englishValid =
    englishVerification?.isValid === true &&
    englishVerification.issues.length === 0;

  for (const lang of languages) {
    const content = item.translations[lang];

    if (!content) {
      continue;
    }

    const verification = verificationMap.get(
      `${item.type}:${lang}`
    );

    let status = "pending";
    let verificationNotes = "Verification unavailable";

    if (
      verification?.isValid === false ||
      englishVerification?.isValid === false
    ) {
      status = "rejected";

      verificationNotes =
        verification?.issues.join("; ") ||
        "Advice did not pass validation";

    } else if (
      englishValid &&
      verification?.isValid === true &&
      verification.issues.length === 0
    ) {
      status = "ai_verified";
      verificationNotes = "AI validation passed";
    }

    translations[lang] = {
      ...content,
      status,
      verifiedAt:
        status === "pending" ? null : new Date(),
      verificationNotes:
        verificationNotes.slice(0, 2000),
    };
  }

  return translations;
}

/**
 * Prepare existing advice for validation and repair.
 */
function prepareExistingAdvice(
  existing,
  candidates,
  repairItems,
  typesToGenerate
) {
  const english = existing.translations?.en;

  if (
    !isValidTranslation(english) ||
    english?.status === "rejected"
  ) {
    if (!hasVerifiedContent(existing)) {
      typesToGenerate.push(existing.type);
    }

    return;
  }

  const candidate = {
    type: existing.type,
    translations: {
      en: normalizeTranslation(english),
    },
  };

  const languagesToRepair = [];

  for (const lang of ["he", "ar"]) {
    const translation = existing.translations?.[lang];

    if (
      !isValidTranslation(translation) ||
      translation?.status === "rejected"
    ) {
      // Malformed verified records require manual review.
      if (!isVerified(translation)) {
        languagesToRepair.push(lang);
      }

      continue;
    }

    candidate.translations[lang] =
      normalizeTranslation(translation);
  }

  candidates.set(existing.type, candidate);

  if (languagesToRepair.length > 0) {
    repairItems.push({
      type: existing.type,
      english: normalizeTranslation(english),
      languages: languagesToRepair,
    });
  }
}

/**
 * Add newly generated recommendations.
 */
function addGeneratedAdvice(
  response,
  requestedTypes,
  candidates
) {
  if (!Array.isArray(response?.advice)) {
    return;
  }

  const seen = new Set();

  for (const item of response.advice) {
    if (
      !item ||
      !requestedTypes.includes(item.type)
    ) {
      continue;
    }

    if (seen.has(item.type)) {
      candidates.delete(item.type);
      continue;
    }

    seen.add(item.type);

    const candidate = normalizeAdvice(item);

    if (
      candidate &&
      languages.every(
        (lang) => candidate.translations[lang]
      )
    ) {
      candidates.set(item.type, candidate);
    }
  }
}

/**
 * Add repaired translations to their original advice.
 */
function addRepairedTranslations(
  response,
  repairItems,
  candidates
) {
  if (!Array.isArray(response?.repairs)) {
    return;
  }

  const expected = new Set(
    repairItems.flatMap((item) =>
      item.languages.map(
        (lang) => `${item.type}:${lang}`
      )
    )
  );

  const seen = new Set();

  for (const item of response.repairs) {
    if (!item) {
      continue;
    }

    const key = `${item.type}:${item.language}`;

    if (!expected.has(key)) {
      continue;
    }

    const candidate = candidates.get(item.type);

    if (!candidate) {
      continue;
    }

    if (seen.has(key)) {
      delete candidate.translations[item.language];
      continue;
    }

    seen.add(key);

    if (!isValidTranslation(item.translation)) {
      continue;
    }

    candidate.translations[item.language] =
      normalizeTranslation(item.translation);
  }
}

/**
 * Process missing recommendations using AI.
 */
async function processMissingAdvice(
  missingTypes,
  language,
  results,
  sources
) {
  const reservedTypes = [];
  const successfulTypes = new Set();

  try {
    // Reserve categories before reading stored advice.
    for (const type of missingTypes) {
      if (reservedTypes.length >= MAX_AI_BATCH_SIZE) {
        break;
      }

      if (tryStartAdvice(type)) {
        reservedTypes.push(type);
      }
    }

    if (reservedTypes.length === 0) {
      return;
    }

    const storedAdvice =
      await getStoredAdvice(reservedTypes);

    // Do not spend AI resources if MongoDB is unavailable.
    if (storedAdvice === null) {
      return;
    }

    const storedMap = new Map(
      storedAdvice.map(
        (item) => [item.type, item]
      )
    );

    const candidates = new Map();
    const typesToGenerate = [];
    const repairItems = [];

    for (const type of reservedTypes) {
      const existing = storedMap.get(type);

      if (!existing) {
        typesToGenerate.push(type);
        continue;
      }

      // Another request may have already saved the advice.
      const cached = getVerifiedAdvice(
        existing,
        language
      );

      if (cached) {
        results.set(type, cached);
        sources.add("cache");
        successfulTypes.add(type);
        continue;
      }

      // Do not repeatedly process malformed verified records.
      const hasMalformedVerifiedContent =
        languages.some((lang) => {
          const translation =
            existing.translations?.[lang];

          return (
            isVerified(translation) &&
            !isValidTranslation(translation)
          );
        });

      if (hasMalformedVerifiedContent) {
        continue;
      }

      prepareExistingAdvice(
        existing,
        candidates,
        repairItems,
        typesToGenerate
      );
    }

    // Generate new recommendations.
    if (typesToGenerate.length > 0) {
      const aiResult = await generateAiAdvice(
        typesToGenerate
      );

      addGeneratedAdvice(
        aiResult,
        typesToGenerate,
        candidates
      );
    }

    // Repair missing or rejected translations.
    if (repairItems.length > 0) {
      const repairResult =
        await repairAiTranslations(repairItems);

      addRepairedTranslations(
        repairResult,
        repairItems,
        candidates
      );
    }

    // Validate recommendations in one batch.
    const adviceToValidate = [
      ...candidates.values(),
    ];

    if (adviceToValidate.length === 0) {
      return;
    }

    const validation =
      await validateAdviceBatch(adviceToValidate);

    const verificationMap = buildVerificationMap(
      validation,
      adviceToValidate
    );

    // Save recommendations and display verified content.
    for (const item of adviceToValidate) {
      const translations =
        buildVerifiedTranslations(
          item,
          verificationMap
        );

      const saved = await saveAdvice(
        item.type,
        translations,
        "ai"
      );

      const verifiedAdvice = getVerifiedAdvice(
        saved,
        language
      );

      if (verifiedAdvice) {
        results.set(item.type, verifiedAdvice);
        sources.add("ai");
      }

      // A complete success requires all three languages.
      if (hasCompleteVerifiedAdvice(saved)) {
        successfulTypes.add(item.type);
      }
    }

  } catch {
    console.warn(
      "Advisor AI failed. Using static advice."
    );

  } finally {
    // Always release reserved categories.
    // Failed or incomplete attempts enter cooldown.
    for (const type of reservedTypes) {
      finishAdvice(
        type,
        successfulTypes.has(type)
      );
    }
  }
}

export async function explainFindings(req, res, next) {
  try {
    const {
      types,
      language = "en",
    } = req.body || {};

    // 1. Validate request.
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

    // 2. Retrieve verified recommendations.
    const cachedAdvice = await getCachedAdvice(
      uniqueTypes,
      language
    );

    for (const item of cachedAdvice) {
      results.set(item.type, item);
      sources.add("cache");
    }

    // 3. Identify missing recommendations.
    const missingTypes = uniqueTypes.filter(
      (type) => !results.has(type)
    );

    // 4. Enable AI only when configured.
    const canUseAI =
      process.env.ADVISOR_AI_PROVIDER === "openai" &&
      Boolean(process.env.OPENAI_API_KEY?.trim()) &&
      Boolean(
        process.env.ADVISOR_OPENAI_MODEL?.trim() ||
        process.env.OPENAI_MODEL?.trim()
      );

    if (canUseAI && missingTypes.length > 0) {
      await processMissingAdvice(
        missingTypes,
        language,
        results,
        sources
      );
    }

    // 5. Static fallback.
    for (const type of uniqueTypes) {
      if (!results.has(type)) {
        const fallback = getAdvice(type, language);

        if (fallback) {
          results.set(type, fallback);
          sources.add("static");
        }
      }
    }

    // 6. Return response.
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