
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
  },

  landmark: {
    en: {
      title: "Recognizable place",
      explanation: "A recognizable landmark may reveal where the photo was taken.",
      recommendation: "If you want to keep the location private, consider blurring or cropping out the landmark.",
      prevention: "Check the background of photos for recognizable places before sharing."
    },
    he: {
      title: "מקום שניתן לזהות",
      explanation: "מקום מוכר בתמונה עשוי לחשוף היכן היא צולמה.",
      recommendation: "אם חשוב לך לשמור על פרטיות המיקום, כדאי לשקול לטשטש את המקום המזוהה או להסיר אותו באמצעות חיתוך התמונה.",
      prevention: "לפני שיתוף תמונות, כדאי לבדוק אם מופיעים ברקע מקומות שניתן לזהות."
    },
    ar: {
      title: "مكان يمكن التعرف عليه",
      explanation: "قد يكشف معلم معروف في الصورة عن مكان التقاطها.",
      recommendation: "إذا كنت ترغب في الحفاظ على خصوصية الموقع، ففكر في تمويه المعلم أو إزالته بقص الصورة.",
      prevention: "تحقق من خلفية الصور بحثًا عن أماكن يمكن التعرف عليها قبل مشاركتها."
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
