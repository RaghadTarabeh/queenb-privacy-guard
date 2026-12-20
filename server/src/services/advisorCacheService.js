/**
 * Privacy Advisor Cache Service
 *
 * Stores and retrieves reusable privacy recommendations
 * by finding type and language.
 *
 * Only approved or AI-verified translations are returned.
 * Database failures do not prevent the advisor from
 * providing fallback recommendations.
 */
import mongoose from "mongoose";
import AdvisorTip from "../models/AdvisorTip.js";

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export async function getCachedAdvice(types, language) {
  if (!isDatabaseConnected() || types.length === 0) {
    return [];
  }

  if (!["en", "he", "ar"].includes(language)) {
    return [];
  }

  try {
    const documents = await AdvisorTip.find({
      type: { $in: types },
    }).maxTimeMS(2000).lean();

    return documents.flatMap((doc) => {
      const translation = doc.translations?.[language];

      if (
        !translation ||
        !["approved", "ai_verified"].includes(
          translation.status
        )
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
// Insert new advice without overwriting existing records.
// This preserves previously stored translations.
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

    return await AdvisorTip.findOneAndUpdate(
      { type },
      {
        $setOnInsert: {
          type,
          translations: document.toObject().translations,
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

  } catch {
    console.warn("Advisor cache save failed");
    return null;
  }
}