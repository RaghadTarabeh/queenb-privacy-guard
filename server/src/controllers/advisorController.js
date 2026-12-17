import { getAdvice } from "../services/advisorService.js";
import { generateAiAdvice } from "../services/advisorAiService.js";
import { getAllowedFindingTypes } from "../services/riskService.js";

const allowedTypes = new Set(getAllowedFindingTypes());

export async function explainFindings(req, res, next) {
  try {
    const { types, language = "en" } = req.body || {};

    if (
      !Array.isArray(types) ||
      types.length > 50 ||
      !types.every(
  (type) =>
    typeof type === "string" &&
    type.length <= 50
)
    ) {
      return res.status(400).json({
        error: "Invalid finding types",
      });
    }

    if (!["en", "he", "ar"].includes(language)) {
      return res.status(400).json({
        error: "Unsupported language",
      });
    }

    const requestedTypes = [...new Set(types)];

const uniqueTypes = requestedTypes.filter(
  (type) => allowedTypes.has(type)
);

    let aiAdvice = [];

    try {
      const aiResult = uniqueTypes.length
        ? await generateAiAdvice(uniqueTypes, language)
        : null;

      if (Array.isArray(aiResult?.advice)) {
        aiAdvice = aiResult.advice.filter(
          (item) =>
            item &&
            uniqueTypes.includes(item.type) &&
            ["title", "explanation", "recommendation", "prevention"]
              .every(
                (field) =>
                  typeof item[field] === "string" &&
                  item[field].trim().length > 0
              )
        );
      }
    } catch {
      console.warn("Advisor AI failed. Using static advice.");
    }

    let aiCount = 0;

    const advice = uniqueTypes.map((type) => {
      const aiItem = aiAdvice.find(
        (item) => item.type === type
      );

      if (aiItem) {
        aiCount++;

        return {
          type,
          title: aiItem.title,
          explanation: aiItem.explanation,
          recommendation: aiItem.recommendation,
          prevention: aiItem.prevention,
        };
      }

      return getAdvice(type, language);
    }).filter(Boolean);

    const source =
      aiCount === 0
        ? "static"
        : aiCount === advice.length
          ? "ai"
          : "mixed";

    return res.json({
      language,
      source,
      advice,
      unsupportedTypes: requestedTypes.filter(
  (type) => !advice.some((item) => item.type === type)
),
    });

  } catch (error) {
    next(error);
  }
}