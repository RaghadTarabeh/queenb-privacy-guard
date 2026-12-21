/**
 * Privacy Advisor Cache Service
 *
 * Stores and retrieves reusable privacy recommendations.
 * Preserves verified content and supports safe repairs.
 */

import mongoose from "mongoose";
import AdvisorTip from "../models/AdvisorTip.js";

const LANGUAGES = ["en", "he", "ar"];

const VERIFIED_STATUSES = [
  "approved",
  "ai_verified",
];

const CONTENT_FIELDS = [
  "title",
  "explanation",
  "recommendation",
  "prevention",
];

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

function isVerified(translation) {
  return VERIFIED_STATUSES.includes(
    translation?.status
  );
}

function hasValidContent(translation) {
  return Boolean(
    translation &&
    CONTENT_FIELDS.every(
      (field) =>
        typeof translation[field] === "string" &&
        translation[field].trim().length > 0 &&
        translation[field].trim().length <= 2000
    )
  );
}

function hasSameContent(first, second) {
  if (!first || !second) {
    return false;
  }

  return CONTENT_FIELDS.every(
    (field) => first[field] === second[field]
  );
}

function hasVerifiedTranslations(translations) {
  return LANGUAGES.some(
    (language) => isVerified(translations?.[language])
  );
}

/**
 * Retrieve verified recommendations for display.
 */
export async function getCachedAdvice(types, language) {
  if (
    !isDatabaseConnected() ||
    !Array.isArray(types) ||
    types.length === 0 ||
    !LANGUAGES.includes(language)
  ) {
    return [];
  }

  try {
    const documents = await AdvisorTip.find({
      type: { $in: types },
    }).maxTimeMS(2000).lean();

    return documents.flatMap((doc) => {
      const english = doc.translations?.en;
      const translation = doc.translations?.[language];

      if (
        !isVerified(english) ||
        !hasValidContent(english) ||
        !isVerified(translation) ||
        !hasValidContent(translation)
      ) {
        return [];
      }

      return [{
        type: doc.type,
        title: translation.title,
        explanation: translation.explanation,
        recommendation: translation.recommendation,
        prevention: translation.prevention,
      }];
    });

  } catch {
    console.warn("Advisor cache read failed");
    return [];
  }
}

/**
 * Retrieve complete recommendation documents.
 *
 * Returns null when the database is unavailable.
 * Returns an empty array when no records exist.
 */
export async function getStoredAdvice(types) {
  if (!isDatabaseConnected()) {
    return null;
  }

  if (
    !Array.isArray(types) ||
    types.length === 0
  ) {
    return [];
  }

  try {
    return await AdvisorTip.find({
      type: { $in: types },
    }).maxTimeMS(2000).lean();

  } catch {
    console.warn("Advisor stored advice read failed");
    return null;
  }
}

/**
 * Save new recommendations or repair existing content.
 * Previously verified translations are preserved.
 */
export async function saveAdvice(
  type,
  translations,
  source = "ai"
) {
  if (!isDatabaseConnected()) {
    return null;
  }

  try {
    const document = new AdvisorTip({
      type,
      translations,
      source,
    });

    await document.validate();

    const incoming = document.toObject().translations;

    // Verified translations require a verified English source.
    if (
      hasVerifiedTranslations(incoming) &&
      !isVerified(incoming.en)
    ) {
      return null;
    }

    const existing = await AdvisorTip.findOne({
      type,
    }).maxTimeMS(2000).lean();

    // Insert a new recommendation.
    if (!existing) {
      return await AdvisorTip.findOneAndUpdate(
        { type },
        {
          $setOnInsert: {
            type,
            translations: incoming,
            source,
            version: 1,
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
          maxTimeMS: 2000,
        }
      );
    }

    const updateFilter = {
      _id: existing._id,
      version: existing.version,
      updatedAt: existing.updatedAt,
    };

    const updateOptions = {
      new: true,
      runValidators: true,
      maxTimeMS: 2000,
    };

    const sameEnglish = hasSameContent(
      existing.translations?.en,
      incoming.en
    );

    // Replace an invalid English source only when
    // no verified content would be lost.
    if (!sameEnglish) {
      const currentEnglish =
        existing.translations?.en;

      const canReplaceEnglish =
        !hasValidContent(currentEnglish) ||
        currentEnglish?.status === "rejected";

      if (
        !canReplaceEnglish ||
        hasVerifiedTranslations(existing.translations) ||
        !isVerified(incoming.en) ||
        !hasValidContent(incoming.en)
      ) {
        return existing;
      }

      return await AdvisorTip.findOneAndUpdate(
        updateFilter,
        {
          $set: {
            translations: incoming,
            source,
          },
          $inc: { version: 1 },
        },
        updateOptions
      );
    }

    const updates = {};

    for (const language of LANGUAGES) {
      const current =
        existing.translations?.[language];

      const next = incoming[language];

      // Never overwrite verified content.
      if (isVerified(current)) {
        continue;
      }

      if (!hasValidContent(next)) {
        continue;
      }

      // Accept verified replacements.
      if (isVerified(next)) {
        updates[`translations.${language}`] = next;
        continue;
      }

      // Store missing, unverified translations.
      if (!current) {
        updates[`translations.${language}`] = next;
        continue;
      }

      // Record a failed validation without replacing
      // the original content with unrelated advice.
      if (
        next.status === "rejected" &&
        hasSameContent(current, next)
      ) {
        updates[`translations.${language}`] = next;
      }
    }

    if (Object.keys(updates).length === 0) {
      return existing;
    }

    // Protect against concurrent database updates.
    return await AdvisorTip.findOneAndUpdate(
      updateFilter,
      {
        $set: updates,
        $inc: { version: 1 },
      },
      updateOptions
    );

  } catch {
    console.warn("Advisor cache save failed");
    return null;
  }
}