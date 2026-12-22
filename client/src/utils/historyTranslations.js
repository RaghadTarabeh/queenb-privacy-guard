// All the words of the Scan / My history tabs and the history page, in every app language.
// {name} parts are filled in by fill(). Finding types and risk levels use the server's names.

export const historyTranslations = {
  en: {
    pages: "Pages",
    scanTab: "Scan",
    historyTab: "My history",
    saveHistory: "Save my scan history",
    privacy: "We save only the result (like “phone number found”), never your photo or the number itself. Turning this off keeps old scans until you delete them.",
    notStoredOn: "Your browser couldn't save this choice. History is on for now, but it will turn off when the page reloads.",
    notStoredOff: "Your browser couldn't save this choice. History is off for now, but it may turn back on when the page reloads. To prevent that, clear this site's data in your browser.",
    noDatabase: "History isn't available because the database isn't connected.",
    errors: {
      unreachable: "Can't reach the server. Check your connection and try again.",
      unavailable: "History is unavailable right now. Try again later.",
    },
    statistics: "Statistics",
    photosChecked: "photos checked",
    highRiskPhotos: "high risk",
    mostFound: "most found: {type}",
    nothingFoundYet: "nothing found yet",
    insights: {
      fewer_risky: "This week you had fewer risky photos than last week ({thisWeek} vs {lastWeek}). Great job! 💪",
      tip_gps: "Most of what we find is the hidden location in your photos. Tip: turn off location in your camera settings.",
      tip_phone: "Phone numbers show up a lot in your photos. Check screenshots before you share them.",
      tip_address: "Addresses and street signs show up a lot. Check the background before you post.",
      tip_school: "Your school name or logo shows up a lot. Strangers can use it to find you.",
      tip_id_number: "ID numbers showed up in your photos. Never post documents, even partly covered.",
      tip_email: "Email addresses show up a lot in your screenshots. Crop them out before sharing.",
      keep_going: "Photos checked before posting: {total}. Keep it up! 👑",
    },
    filterByRisk: "Filter by risk level",
    all: "All",
    riskFilters: { high: "High", medium: "Medium", low: "Low", safe: "Safe" },
    risks: { high: "High risk", medium: "Medium risk", low: "Low risk", safe: "Safe" },
    filterByType: "Type of information",
    allTypes: "All types",
    filterByTime: "Time",
    anyTime: "Any time",
    last7Days: "Last 7 days",
    last30Days: "Last 30 days",
    loading: "Loading...",
    noMatches: "No scans match these filters.",
    noScans: "No scans yet. Scan a photo and it will show up here.",
    historyOff: "History is off. Turn it on to follow your progress.",
    scanList: "Saved scans",
    nothingPersonal: "Nothing personal found",
    deleteScan: "Delete the scan from {date}",
    showMore: "Show more",
    deleteAll: "Delete all my history",
    confirmDeleteAll: "Delete ALL your scan history? This can't be undone.",
    types: {
      gps: "Location", device: "Phone model", id_card: "ID card", id_number: "ID number",
      phone: "Phone number", email: "Email", credit_card: "Credit card", social_handle: "Username",
      boarding_pass: "Boarding pass", qr_code: "QR code", barcode: "Barcode", address: "Address",
      license_plate: "License plate", school: "School", passport: "Passport", document: "Document",
      house_number: "House number", street_sign: "Street sign", package_label: "Package label",
      landmark: "Landmark", person: "Person", screen: "Screen", face: "Face", other: "Other",
    },
  },

  he: {
    pages: "דפים",
    scanTab: "סריקה",
    historyTab: "ההיסטוריה שלי",
    saveHistory: "שמירת היסטוריית הסריקות שלי",
    privacy: "אנחנו שומרים רק את התוצאה (למשל ״נמצא מספר טלפון״), ואף פעם לא את התמונה או את המספר עצמו. כיבוי השמירה לא מוחק סריקות קודמות. הן יישארו עד שתמחקו אותן.",
    notStoredOn: "הדפדפן לא הצליח לשמור את הבחירה. ההיסטוריה פועלת כרגע, אבל היא תיכבה כשהדף ייטען מחדש.",
    notStoredOff: "הדפדפן לא הצליח לשמור את הבחירה. ההיסטוריה כבויה כרגע, אבל ייתכן שהיא תופעל שוב כשהדף ייטען מחדש. כדי למנוע זאת, מחקו את נתוני האתר בדפדפן.",
    noDatabase: "ההיסטוריה לא זמינה כי מסד הנתונים לא מחובר.",
    errors: {
      unreachable: "אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.",
      unavailable: "ההיסטוריה לא זמינה כרגע. נסו שוב מאוחר יותר.",
    },
    statistics: "סטטיסטיקות",
    photosChecked: "תמונות שנבדקו",
    highRiskPhotos: "בסיכון גבוה",
    mostFound: "הכי נפוץ: {type}",
    nothingFoundYet: "עדיין לא נמצא כלום",
    insights: {
      fewer_risky: "השבוע היו לכם פחות תמונות מסוכנות מאשר בשבוע שעבר ({thisWeek} לעומת {lastWeek}). כל הכבוד! 💪",
      tip_gps: "הממצא הנפוץ ביותר הוא המיקום שמוסתר בתמונות. טיפ: כבו את המיקום בהגדרות המצלמה.",
      tip_phone: "מספרי טלפון מופיעים הרבה בתמונות שלכם. בדקו צילומי מסך לפני שאתם משתפים אותם.",
      tip_address: "כתובות ושלטי רחוב מופיעים הרבה. בדקו את הרקע לפני הפרסום.",
      tip_school: "השם או הסמל של בית הספר מופיעים הרבה. אנשים זרים יכולים להשתמש בהם כדי למצוא אתכם.",
      tip_id_number: "מספרי זהות הופיעו בתמונות שלכם. לעולם אל תפרסמו מסמכים, גם אם הם מוסתרים חלקית.",
      tip_email: "כתובות אימייל מופיעות הרבה בצילומי המסך שלכם. חתכו אותן מהתמונה לפני השיתוף.",
      keep_going: "תמונות שנבדקו לפני הפרסום: {total}. המשיכו כך! 👑",
    },
    filterByRisk: "סינון לפי רמת סיכון",
    all: "הכול",
    riskFilters: { high: "גבוה", medium: "בינוני", low: "נמוך", safe: "בטוח" },
    risks: { high: "סיכון גבוה", medium: "סיכון בינוני", low: "סיכון נמוך", safe: "בטוח" },
    filterByType: "סוג המידע",
    allTypes: "כל הסוגים",
    filterByTime: "זמן",
    anyTime: "כל הזמנים",
    last7Days: "7 הימים האחרונים",
    last30Days: "30 הימים האחרונים",
    loading: "טוען...",
    noMatches: "אין סריקות שמתאימות לסינון הזה.",
    noScans: "אין עדיין סריקות. סרקו תמונה והיא תופיע כאן.",
    historyOff: "ההיסטוריה כבויה. הפעילו אותה כדי לעקוב אחרי ההתקדמות שלכם.",
    scanList: "סריקות שמורות",
    nothingPersonal: "לא נמצא מידע אישי",
    deleteScan: "מחיקת הסריקה מתאריך {date}",
    showMore: "הצגת עוד",
    deleteAll: "מחיקת כל ההיסטוריה שלי",
    confirmDeleteAll: "למחוק את כל היסטוריית הסריקות? אי אפשר לבטל את הפעולה.",
    types: {
      gps: "מיקום", device: "דגם הטלפון", id_card: "תעודת זהות", id_number: "מספר זהות",
      phone: "מספר טלפון", email: "אימייל", credit_card: "כרטיס אשראי", social_handle: "שם משתמש",
      boarding_pass: "כרטיס עלייה למטוס", qr_code: "קוד QR", barcode: "ברקוד", address: "כתובת",
      license_plate: "לוחית רישוי", school: "בית ספר", passport: "דרכון", document: "מסמך",
      house_number: "מספר בית", street_sign: "שלט רחוב", package_label: "תווית משלוח",
      landmark: "אתר מוכר", person: "אדם", screen: "מסך", face: "פנים", other: "אחר",
    },
  },

  ar: {
    pages: "الصفحات",
    scanTab: "فحص",
    historyTab: "سجلّي",
    saveHistory: "حفظ سجل عمليات الفحص",
    privacy: "نحفظ النتيجة فقط (مثل «تم العثور على رقم هاتف»)، ولا نحفظ أبدًا صورتك أو الرقم نفسه. إيقاف الحفظ لا يحذف عمليات الفحص السابقة، بل تبقى حتى تحذفها.",
    notStoredOn: "لم يتمكن المتصفح من حفظ هذا الاختيار. السجل مفعّل الآن، لكنه سيتوقف عند إعادة تحميل الصفحة.",
    notStoredOff: "لم يتمكن المتصفح من حفظ هذا الاختيار. السجل متوقف الآن، لكنه قد يعمل من جديد عند إعادة تحميل الصفحة. لمنع ذلك، امسح بيانات هذا الموقع من المتصفح.",
    noDatabase: "السجل غير متاح لأن قاعدة البيانات غير متصلة.",
    errors: {
      unreachable: "تعذر الوصول إلى الخادم. تحقق من الاتصال وحاول مرة أخرى.",
      unavailable: "السجل غير متاح الآن. حاول مرة أخرى لاحقًا.",
    },
    statistics: "الإحصائيات",
    photosChecked: "صور تم فحصها",
    highRiskPhotos: "عالية الخطورة",
    mostFound: "الأكثر ظهورًا: {type}",
    nothingFoundYet: "لم يتم العثور على شيء بعد",
    insights: {
      fewer_risky: "كانت صورك الخطرة هذا الأسبوع أقل من الأسبوع الماضي ({thisWeek} مقابل {lastWeek}). أحسنت! 💪",
      tip_gps: "أكثر ما نعثر عليه هو الموقع المخفي في صورك. نصيحة: أوقف الموقع في إعدادات الكاميرا.",
      tip_phone: "تظهر أرقام الهواتف كثيرًا في صورك. تحقق من لقطات الشاشة قبل مشاركتها.",
      tip_address: "تظهر العناوين ولافتات الشوارع كثيرًا. تحقق من الخلفية قبل النشر.",
      tip_school: "يظهر اسم مدرستك أو شعارها كثيرًا. قد يستخدمه الغرباء للعثور عليك.",
      tip_id_number: "ظهرت أرقام هوية في صورك. لا تنشر المستندات أبدًا، حتى لو كانت مغطاة جزئيًا.",
      tip_email: "تظهر عناوين البريد الإلكتروني كثيرًا في لقطات الشاشة. اقتصّها من الصورة قبل المشاركة.",
      keep_going: "عدد الصور التي تم فحصها قبل النشر: {total}. واصل هكذا! 👑",
    },
    filterByRisk: "التصفية حسب مستوى الخطورة",
    all: "الكل",
    riskFilters: { high: "مرتفع", medium: "متوسط", low: "منخفض", safe: "آمن" },
    risks: { high: "خطورة مرتفعة", medium: "خطورة متوسطة", low: "خطورة منخفضة", safe: "آمن" },
    filterByType: "نوع المعلومات",
    allTypes: "كل الأنواع",
    filterByTime: "الوقت",
    anyTime: "أي وقت",
    last7Days: "آخر 7 أيام",
    last30Days: "آخر 30 يومًا",
    loading: "جارٍ التحميل...",
    noMatches: "لا توجد عمليات فحص تطابق هذه التصفية.",
    noScans: "لا توجد عمليات فحص بعد. افحص صورة وستظهر هنا.",
    historyOff: "السجل متوقف. فعّله لمتابعة تقدمك.",
    scanList: "عمليات الفحص المحفوظة",
    nothingPersonal: "لم يتم العثور على معلومات شخصية",
    deleteScan: "حذف الفحص بتاريخ {date}",
    showMore: "عرض المزيد",
    deleteAll: "حذف كل السجل",
    confirmDeleteAll: "هل تريد حذف كل سجل الفحص؟ لا يمكن التراجع عن ذلك.",
    types: {
      gps: "الموقع", device: "طراز الهاتف", id_card: "بطاقة هوية", id_number: "رقم هوية",
      phone: "رقم هاتف", email: "بريد إلكتروني", credit_card: "بطاقة ائتمان", social_handle: "اسم مستخدم",
      boarding_pass: "بطاقة صعود الطائرة", qr_code: "رمز QR", barcode: "باركود", address: "عنوان",
      license_plate: "لوحة مركبة", school: "مدرسة", passport: "جواز سفر", document: "مستند",
      house_number: "رقم منزل", street_sign: "لافتة شارع", package_label: "ملصق طرد",
      landmark: "معلم معروف", person: "شخص", screen: "شاشة", face: "وجه", other: "أخرى",
    },
  },
};

export function historyText(language) {
  return historyTranslations[language] || historyTranslations.en;
}

// fill("{a} vs {b}", { a: 1, b: 2 }) -> "1 vs 2"
export function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(values, name) ? String(values[name]) : match));
}

export function typeLabel(text, type) {
  return Object.hasOwn(text.types, type) ? text.types[type] : text.types.other;
}

// The server sends only a key and numbers, so the sentence follows the app language.
export function insightText(text, stats) {
  if (!stats?.insightKey) return "";
  const sentence = Object.hasOwn(text.insights, stats.insightKey)
    ? text.insights[stats.insightKey]
    : text.insights.keep_going;
  return fill(sentence, {
    total: stats.total,
    thisWeek: stats.thisWeek?.risky ?? 0,
    lastWeek: stats.lastWeek?.risky ?? 0,
  });
}

const LOCALES = { en: "en-GB", he: "he-IL", ar: "ar-u-nu-latn" };

export function formatDate(value, language) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(LOCALES[language] || LOCALES.en, { dateStyle: "medium", timeStyle: "short" }).format(date);
}
