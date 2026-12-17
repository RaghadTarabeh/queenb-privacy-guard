const adviceData = {
  phone: {
    en: {
      title: "Phone number",
      explanation: "Strangers may use your phone number to contact you without permission.",
      recommendation: "Blur the phone number before posting.",
      prevention: "Check for personal details before sharing photos."
    },
    he: {
      title: "מספר טלפון",
      explanation: "אנשים זרים עלולים להשתמש במספר הטלפון שלך כדי ליצור איתך קשר ללא רשות.",
      recommendation: "מומלץ לטשטש את מספר הטלפון לפני הפרסום.",
      prevention: "לפני שיתוף תמונה, כדאי לבדוק שאין בה פרטים אישיים."
    },
    ar: {
      title: "رقم الهاتف",
      explanation: "قد يستخدم الغرباء رقم هاتفك للتواصل معك دون إذن.",
      recommendation: "قم بإخفاء رقم الهاتف قبل النشر.",
      prevention: "تحقق من عدم وجود معلومات شخصية قبل مشاركة الصور."
    }
  },

  address: {
    en: {
      title: "Address",
      explanation: "Sharing your address may reveal where you live.",
      recommendation: "Hide the address before sharing the image.",
      prevention: "Avoid including personal addresses in photos."
    },
    he: {
      title: "כתובת",
      explanation: "פרסום הכתובת עלול לחשוף את מקום המגורים שלך.",
      recommendation: "מומלץ להסתיר את הכתובת לפני שיתוף התמונה.",
      prevention: "כדאי לבדוק שאין כתובות אישיות ברקע התמונה."
    },
    ar: {
      title: "العنوان",
      explanation: "قد تكشف مشاركة عنوانك عن مكان إقامتك.",
      recommendation: "قم بإخفاء العنوان قبل مشاركة الصورة.",
      prevention: "تجنب إظهار العناوين الشخصية في الصور."
    }
  },

  gps: {
    en: {
      title: "GPS location",
      explanation: "Location data may reveal where the photo was taken.",
      recommendation: "Remove location metadata before sharing.",
      prevention: "Disable location tagging when it is not needed."
    },
    he: {
      title: "נתוני מיקום",
      explanation: "נתוני המיקום עלולים לחשוף היכן צולמה התמונה.",
      recommendation: "מומלץ להסיר את נתוני המיקום לפני השיתוף.",
      prevention: "כדאי לכבות את שמירת המיקום במצלמה כאשר אין בה צורך."
    },
    ar: {
      title: "بيانات الموقع",
      explanation: "قد تكشف بيانات الموقع عن مكان التقاط الصورة.",
      recommendation: "احذف بيانات الموقع قبل المشاركة.",
      prevention: "عطّل حفظ الموقع عند عدم الحاجة إليه."
    }
  }
};

export function getAdvice(type, language = "en") {
  const finding = Object.hasOwn(adviceData, type)
    ? adviceData[type]
    : null;

  if (!finding) return null;

  return {
    type,
    ...(finding[language] || finding.en)
  };
}