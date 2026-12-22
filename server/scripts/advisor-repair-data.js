
import { getAdvice } from "../src/services/advisorService.js";

const LANGUAGES = ["en", "he", "ar"];

const CONTENT_FIELDS = [
  "title",
  "explanation",
  "recommendation",
  "prevention",
];

function contentOnly(translation) {
  return Object.fromEntries(
    CONTENT_FIELDS.map(field => [
      field,
      translation[field],
    ])
  );
}

export const landmarkTranslations = Object.fromEntries(
  LANGUAGES.map(language => [
    language,
    contentOnly(getAdvice("landmark", language)),
  ])
);

export const otherArabic = {
  title: "تفصيل قد يمسّ الخصوصية",
  explanation:
    "قد يكشف أحد التفاصيل في الصورة أكثر مما كنت تقصد مشاركته، حتى لو بدا عاديًا.",
  recommendation:
    "راجع الصورة وقصّ أو موّه أي تفصيل تفضّل عدم مشاركته.",
  prevention:
    "قبل النشر، تحقق من الصورة بالكامل، بما في ذلك الخلفية، بحثًا عن تفاصيل خاصة.",
};

export const deviceTranslations = {
  en: {
    title: "Device model in photo metadata",
    explanation:
      "The photo file may contain information about the model of the device used to take it. This information alone generally poses a low privacy risk.",
    recommendation:
      "Consider sharing a copy of the photo with its metadata removed.",
    prevention:
      "Before sharing photos, check what additional information is stored in the file.",
  },

  he: {
    title: "דגם המכשיר במטא־דאטה",
    explanation:
      "קובץ התמונה עשוי להכיל מידע על דגם המכשיר שבו צולמה. מידע זה לבדו מהווה בדרך כלל סיכון נמוך לפרטיות.",
    recommendation:
      "כדאי לשתף עותק של התמונה שממנו הוסרו נתוני המטא־דאטה.",
    prevention:
      "לפני שיתוף תמונות, כדאי לבדוק אילו נתונים נוספים נשמרים בקובץ.",
  },

  ar: {
    title: "طراز الجهاز في البيانات الوصفية للصورة",
    explanation:
      "قد يحتوي ملف الصورة على معلومات عن طراز الجهاز المستخدم لالتقاطها. تشكل هذه المعلومات وحدها عادةً خطرًا منخفضًا على الخصوصية.",
    recommendation:
      "فكّر في مشاركة نسخة من الصورة بعد إزالة بياناتها الوصفية.",
    prevention:
      "قبل مشاركة الصور، تحقق من المعلومات الإضافية المخزنة في الملف.",
  },
};

export function buildRepairCandidates(otherDocument) {
  if (
    !otherDocument?.translations?.en ||
    !otherDocument?.translations?.he
  ) {
    throw new Error(
      "Existing other translations are required"
    );
  }

  return [
    {
      type: "landmark",
      translations: landmarkTranslations,
    },
    {
      type: "other",
      translations: {
        en: contentOnly(otherDocument.translations.en),
        he: contentOnly(otherDocument.translations.he),
        ar: otherArabic,
      },
    },
    {
      type: "device",
      translations: deviceTranslations,
    },
  ];
}

