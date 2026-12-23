import { historyText, typeLabel } from "./historyTranslations.js";

// The words of the main screen, the upload box and the scan report.
// To add a language, add its block here and its sentences to `messages` below; the tests list
// everything that is missing. An unknown language uses the English words.
// findingCount holds plural forms for countText(). A language lists only the forms it needs.
export const appTranslations = {
  en: {
    subtitle: "Check your photo before you post it",
    choosePhoto: "Choose a photo to check",
    uploadPrivacy: "Our server checks your photo in memory. It may save a summary without the photo.",
    onlineCheck: "Deeper check with online AI",
    onlineConsent: "Send only the next photo to OpenAI to check for things like IDs and tickets. OpenAI may keep a copy.",
    checking: "Checking your photo…",
    lookingFor: "Looking for sensitive information.",
    resultsTitle: "Privacy scan results",
    incompleteTitle: "Scan incomplete",
    levels: { high: "High", medium: "Medium", low: "Low" },
    overall: { high: "High risk", medium: "Medium risk", low: "Low risk" },
    unrated: "Unrated",
    findingCount: { one: "1 finding to review", other: "{count} findings to review" },
    nothingDetected: "No sensitive information detected.",
    noFindings: "No findings to show.",
    canMiss: "Automated checks can miss details. Review your photo before sharing.",
    demoNotice: "Demo results include examples that may not match your photo.",
    demo: "Demo",
    fileMetadata: "File metadata",
    unknownFinding: "Potentially sensitive information",
    unknownAdvice: "Take a second look at this area before sharing.",
    peopleIncomplete: "We couldn’t finish checking for faces or people. Check who’s visible before you share.",
    onlineUnavailable: "The online AI check wasn’t available.",
    onlineFailed: "The online AI check didn’t finish.",
    onlineUnconfirmed: "We couldn’t confirm that the online AI check finished.",
    peopleAlsoIncomplete: "Some checks for faces or people also didn’t finish.",
    localChecksRan: "Local checks ran.",
    reviewCarefully: "Review your photo carefully before sharing.",
    hidden: {
      address: "Address hidden",
      school: "School details hidden",
      license_plate: "Plate number hidden",
      gps: "Coordinates hidden",
      device: "Device details hidden",
      street_sign: "Street name hidden",
      house_number: "Number hidden",
      boarding_pass: "Travel details hidden",
      qr_code: "Code contents hidden",
      barcode: "Code contents hidden",
      package_label: "Shipping details hidden",
    },
  },

  he: {
    subtitle: "בדקי את התמונה לפני השיתוף",
    choosePhoto: "בחרי תמונה לבדיקה",
    uploadPrivacy: "השרת שלנו בודק את התמונה בזיכרון בלבד. ייתכן שיישמר סיכום, בלי התמונה.",
    onlineCheck: "בדיקה מעמיקה עם AI מקוון",
    onlineConsent: "רק התמונה הבאה תישלח ל-OpenAI, כדי לחפש דברים כמו תעודות וכרטיסים. ייתכן ש-OpenAI תשמור עותק.",
    checking: "בודקים את התמונה…",
    lookingFor: "מחפשים מידע רגיש.",
    resultsTitle: "תוצאות סריקת הפרטיות",
    incompleteTitle: "סריקה חלקית",
    levels: { high: "גבוה", medium: "בינוני", low: "נמוך" },
    overall: { high: "סיכון גבוה", medium: "סיכון בינוני", low: "סיכון נמוך" },
    unrated: "לא דורג",
    findingCount: { one: "ממצא אחד לבדיקה", other: "{count} ממצאים לבדיקה" },
    nothingDetected: "לא זוהה מידע רגיש.",
    noFindings: "אין ממצאים להצגה.",
    canMiss: "בדיקה אוטומטית עלולה לפספס פרטים. בדקי את התמונה בעצמך לפני השיתוף.",
    demoNotice: "תוצאות ההדגמה כוללות דוגמאות שאולי לא מתאימות לתמונה שלך.",
    demo: "הדגמה",
    fileMetadata: "מידע נסתר בקובץ",
    unknownFinding: "מידע שעשוי להיות רגיש",
    unknownAdvice: "הסתכלי שוב על האזור הזה לפני השיתוף.",
    peopleIncomplete: "לא הצלחנו להשלים את הבדיקה של פנים ואנשים. בדקי מי מופיע בתמונה לפני השיתוף.",
    onlineUnavailable: "הבדיקה המקוונת עם AI לא הייתה זמינה.",
    onlineFailed: "הבדיקה המקוונת עם AI לא הושלמה.",
    onlineUnconfirmed: "לא הצלחנו לוודא שהבדיקה המקוונת עם AI הושלמה.",
    peopleAlsoIncomplete: "גם חלק מהבדיקות של פנים ואנשים לא הושלמו.",
    localChecksRan: "הבדיקות המקומיות בוצעו.",
    reviewCarefully: "בדקי היטב את התמונה לפני השיתוף.",
    hidden: {
      address: "הכתובת מוסתרת",
      school: "פרטי בית הספר מוסתרים",
      license_plate: "מספר הרכב מוסתר",
      gps: "הקואורדינטות מוסתרות",
      device: "פרטי המכשיר מוסתרים",
      street_sign: "שם הרחוב מוסתר",
      house_number: "המספר מוסתר",
      boarding_pass: "פרטי הנסיעה מוסתרים",
      qr_code: "תוכן הקוד מוסתר",
      barcode: "תוכן הקוד מוסתר",
      package_label: "פרטי המשלוח מוסתרים",
    },
  },

  ar: {
    subtitle: "افحصي صورتك قبل مشاركتها",
    choosePhoto: "اختاري صورة للفحص",
    uploadPrivacy: "يفحص خادمنا صورتك في الذاكرة. قد يحفظ ملخصًا بدون الصورة.",
    onlineCheck: "فحص أعمق بالذكاء الاصطناعي عبر الإنترنت",
    onlineConsent: "ستُرسل الصورة التالية فقط إلى OpenAI للبحث عن أشياء مثل الهويات والتذاكر. قد تحتفظ OpenAI بنسخة منها.",
    checking: "جارٍ فحص صورتك…",
    lookingFor: "نبحث عن معلومات حساسة.",
    resultsTitle: "نتائج فحص الخصوصية",
    incompleteTitle: "فحص غير مكتمل",
    levels: { high: "مرتفعة", medium: "متوسطة", low: "منخفضة" },
    overall: { high: "خطورة مرتفعة", medium: "خطورة متوسطة", low: "خطورة منخفضة" },
    unrated: "غير مصنفة",
    findingCount: {
      zero: "لم يتم اكتشاف أي عناصر",
      one: "عنصر واحد للمراجعة",
      two: "عنصران للمراجعة",
      few: "{count} عناصر للمراجعة",
      many: "{count} عنصرًا للمراجعة",
      other: "{count} عنصر للمراجعة",
    },
    nothingDetected: "لم نكتشف معلومات حساسة.",
    noFindings: "لا توجد نتائج لعرضها.",
    canMiss: "قد يفوّت الفحص التلقائي بعض التفاصيل. راجعي صورتك قبل مشاركتها.",
    demoNotice: "تتضمن النتائج التجريبية أمثلة قد لا تطابق صورتك.",
    demo: "تجريبي",
    fileMetadata: "بيانات محفوظة في ملف الصورة",
    unknownFinding: "معلومات قد تكون حساسة",
    unknownAdvice: "راجعي هذه المنطقة مرة أخرى قبل المشاركة.",
    peopleIncomplete: "لم نتمكن من إكمال البحث عن الوجوه والأشخاص. تحققي ممن يظهر في الصورة قبل مشاركتها.",
    onlineUnavailable: "لم يكن الفحص بالذكاء الاصطناعي عبر الإنترنت متاحًا.",
    onlineFailed: "لم يكتمل الفحص بالذكاء الاصطناعي عبر الإنترنت.",
    onlineUnconfirmed: "لم نتمكن من التأكد من اكتمال الفحص بالذكاء الاصطناعي عبر الإنترنت.",
    peopleAlsoIncomplete: "كما لم يكتمل جزء من البحث عن الوجوه والأشخاص.",
    localChecksRan: "تم إجراء الفحص المحلي.",
    reviewCarefully: "راجعي صورتك بعناية قبل مشاركتها.",
    hidden: {
      address: "العنوان مخفي",
      school: "تفاصيل المدرسة مخفية",
      license_plate: "رقم اللوحة مخفي",
      gps: "الإحداثيات مخفية",
      device: "تفاصيل الجهاز مخفية",
      street_sign: "اسم الشارع مخفي",
      house_number: "الرقم مخفي",
      boarding_pass: "تفاصيل السفر مخفية",
      qr_code: "محتوى الرمز مخفي",
      barcode: "محتوى الرمز مخفي",
      package_label: "تفاصيل الشحن مخفية",
    },
  },
};

// Fixed English sentences from the server (riskService.js) and from scanApi.js.
// The English sentence is the identifier, so the server's answer stays as it is.
export const messages = {
  he: {
    // Finding names
    "Location saved inside the photo": "מיקום ששמור בתוך קובץ התמונה",
    "ID card or document": "תעודת זהות או מסמך",
    "Phone number": "מספר טלפון",
    "ID number": "מספר זהות",
    "Credit card number": "מספר כרטיס אשראי",
    "Email address": "כתובת אימייל",
    "Username on social media": "שם משתמש ברשת חברתית",
    "Boarding pass barcode": "ברקוד של כרטיס עלייה למטוס",
    "QR code with a link": "קוד QR עם קישור",
    "Barcode": "ברקוד",
    "Passport": "דרכון",
    "Official paper or letter": "מסמך רשמי או מכתב",
    "Building number": "מספר בניין",
    "Street sign": "שלט רחוב",
    "Package or envelope label": "תווית על חבילה או מעטפה",
    "Place that can be recognized": "מקום שאפשר לזהות",
    "Potential location information": "מידע שעשוי לחשוף מיקום",
    "Car license plate": "לוחית רישוי של רכב",
    "School name or uniform logo": "שם בית ספר או סמל על תלבושת",
    "Information on a screen": "מידע על מסך",
    "Possible screen": "אולי מסך",
    "Visible face": "פנים גלויות",
    "Visible person": "אדם שנראה בתמונה",
    "Phone model saved in the photo": "דגם הטלפון ששמור בקובץ התמונה",
    "Something that may be personal": "משהו שעשוי להיות אישי",
    "Incomplete scan": "סריקה חלקית",

    // Advice
    "This file includes GPS coordinates. Remove location data before sharing.": "הקובץ כולל קואורדינטות GPS. הסירי את נתוני המיקום לפני השיתוף.",
    "Never post IDs or documents, even partly covered.": "אל תפרסמי תעודות או מסמכים, גם אם הם מוסתרים חלקית.",
    "A phone number may allow direct contact. Hide it if it should stay private.": "מספר טלפון עלול לאפשר ליצור קשר ישיר. הסתירי אותו אם הוא צריך להישאר פרטי.",
    "An ID number is private. Cover the whole number before sharing.": "מספר זהות הוא מידע פרטי. הסתירי את כל המספר לפני השיתוף.",
    "Cover the entire payment card, including any numbers or codes.": "הסתירי את כל כרטיס התשלום, כולל כל המספרים והקודים.",
    "An email address may allow direct contact. Consider hiding it.": "כתובת אימייל עלולה לאפשר ליצור קשר ישיר. כדאי לשקול להסתיר אותה.",
    "A username may link to a profile. Check whether you want to share it.": "שם משתמש עשוי להוביל לפרופיל. בדקי אם את רוצה לשתף אותו.",
    "Travel codes may reveal booking details. Cover the ticket and barcode.": "קודי נסיעה עלולים לחשוף את פרטי ההזמנה. הסתירי את הכרטיס ואת הברקוד.",
    "This QR code may contain a private link. Consider hiding it before sharing.": "קוד ה-QR הזה עשוי להכיל קישור פרטי. כדאי לשקול להסתיר אותו לפני השיתוף.",
    "Barcodes can hold personal details. Hide it if you are not sure what is inside.": "ברקוד יכול להכיל פרטים אישיים. הסתירי אותו אם את לא בטוחה מה יש בו.",
    "A passport may reveal identity details. Consider removing it from the photo.": "דרכון עלול לחשוף פרטי זהות. כדאי לשקול להוציא אותו מהתמונה.",
    "Letters and papers often show your name, address or other private details.": "במכתבים ובמסמכים מופיעים לעיתים קרובות השם, הכתובת או פרטים פרטיים אחרים שלך.",
    "This number may identify a building. Consider hiding it alongside nearby location clues.": "המספר הזה עשוי לזהות בניין. כדאי לשקול להסתיר אותו יחד עם רמזים אחרים למיקום שנמצאים לידו.",
    "A visible street name may reveal your location.": "שם רחוב גלוי עלול לחשוף את המיקום שלך.",
    "A package label may contain personal information or an address.": "תווית משלוח עשויה להכיל מידע אישי או כתובת.",
    "A recognizable public landmark may reveal where this photo was taken.": "מקום ציבורי מוכר עלול לחשוף איפה התמונה צולמה.",
    "This text may reveal a location. Consider hiding it.": "הטקסט הזה עלול לחשוף מיקום. כדאי לשקול להסתיר אותו.",
    "A plate may identify a vehicle. Consider covering the number.": "לוחית רישוי עשויה לזהות רכב. כדאי לשקול להסתיר את המספר.",
    "A visible name or logo may identify a school. Consider hiding it.": "שם או סמל גלויים עשויים לזהות בית ספר. כדאי לשקול להסתיר אותם.",
    "Screens often show names, chats or accounts. Check before posting.": "במסכים מופיעים לעיתים קרובות שמות, שיחות או חשבונות. בדקי לפני הפרסום.",
    "This area may contain conversations or personal details. Cover it if it should stay private.": "ייתכן שבאזור הזה יש שיחות או פרטים אישיים. הסתירי אותו אם הוא צריך להישאר פרטי.",
    "A face may be visible, including in artwork. If someone is pictured, check that they are comfortable sharing.": "ייתכן שרואים פנים, גם אם באיור. אם מישהו מופיע בתמונה, ודאי שנוח לו שתשתפי אותה.",
    "This area may show a person or a printed figure. Check before sharing.": "ייתכן שבאזור הזה מופיע אדם או דמות מודפסת. בדקי לפני השיתוף.",
    "Not dangerous alone, but it is removed in the safe copy.": "לא מסוכן בפני עצמו, אבל המידע הזה מוסר מהעותק המוגן.",
    "Take a second look at this area.": "הסתכלי שוב על האזור הזה.",
    "You can also hide this larger area.": "אפשר להסתיר גם את האזור הגדול יותר הזה.",
    "People may be visible. Check permission before sharing or consider blurring faces.": "ייתכן שרואים אנשים. ודאי שיש לך רשות לשתף, או שקלי לטשטש את הפנים.",

    // Scan errors
    "We couldn't check this photo. Choose it again to retry.": "לא הצלחנו לבדוק את התמונה. בחרי אותה שוב כדי לנסות מחדש.",
    "The photo check took too long. Try again.": "בדיקת התמונה נמשכה יותר מדי זמן. נסי שוב.",
    "Can't reach the scanner. Check your connection and try again.": "אין חיבור לשרת הבדיקה. בדקי את החיבור ונסי שוב.",
    "Choose a photo smaller than 10 MB.": "בחרי תמונה קטנה מ-10 MB.",
    "The scanner is busy. Try again shortly.": "שרת הבדיקה עמוס. נסי שוב בעוד רגע.",
    "The connection was interrupted. Try again.": "החיבור נקטע. נסי שוב.",
    "This image could not be opened. Choose another photo.": "לא ניתן לפתוח את התמונה. בחרי תמונה אחרת.",
    "HEIC photos can't be checked yet. Save it as JPEG or PNG and try again.": "עדיין אי אפשר לבדוק תמונות HEIC. שמרי את התמונה כ-JPEG או PNG ונסי שוב.",
    "This photo is too large to check. Choose a smaller photo.": "התמונה גדולה מדי לבדיקה. בחרי תמונה קטנה יותר.",
    "The server couldn't finish the check. Try again later.": "השרת לא הצליח להשלים את הבדיקה. נסי שוב מאוחר יותר.",
  },

  ar: {
    // Finding names
    "Location saved inside the photo": "موقع جغرافي محفوظ داخل ملف الصورة",
    "ID card or document": "بطاقة هوية أو مستند",
    "Phone number": "رقم الهاتف",
    "ID number": "رقم الهوية",
    "Credit card number": "رقم بطاقة ائتمان",
    "Email address": "عنوان البريد الإلكتروني",
    "Username on social media": "اسم مستخدم على وسائل التواصل الاجتماعي",
    "Boarding pass barcode": "باركود بطاقة صعود الطائرة",
    "QR code with a link": "رمز QR يحتوي على رابط",
    "Barcode": "باركود",
    "Passport": "جواز سفر",
    "Official paper or letter": "ورقة رسمية أو رسالة",
    "Building number": "رقم مبنى",
    "Street sign": "لافتة شارع",
    "Package or envelope label": "ملصق طرد أو ظرف",
    "Place that can be recognized": "مكان يمكن التعرّف عليه",
    "Potential location information": "معلومات قد تكشف الموقع",
    "Car license plate": "لوحة مركبة",
    "School name or uniform logo": "اسم مدرسة أو شعار على الزي المدرسي",
    "Information on a screen": "معلومات على شاشة",
    "Possible screen": "شاشة محتملة",
    "Visible face": "وجه ظاهر",
    "Visible person": "شخص ظاهر",
    "Phone model saved in the photo": "معلومات الجهاز المحفوظة في الصورة",
    "Something that may be personal": "شيء قد يكون شخصيًا",
    "Incomplete scan": "فحص غير مكتمل",

    // Advice
    "This file includes GPS coordinates. Remove location data before sharing.": "يحتوي الملف على إحداثيات GPS. أزيلي بيانات الموقع الجغرافي قبل المشاركة.",
    "Never post IDs or documents, even partly covered.": "لا تنشري الهويات أو المستندات أبدًا، حتى لو كانت مغطاة جزئيًا.",
    "A phone number may allow direct contact. Hide it if it should stay private.": "قد يتيح رقم الهاتف التواصل المباشر. أخفيه إذا كان يجب أن يبقى خاصًا.",
    "An ID number is private. Cover the whole number before sharing.": "رقم الهوية معلومة خاصة. غطّي الرقم كاملًا قبل المشاركة.",
    "Cover the entire payment card, including any numbers or codes.": "غطّي بطاقة الدفع كاملة، بما في ذلك جميع الأرقام والرموز.",
    "An email address may allow direct contact. Consider hiding it.": "قد يتيح عنوان البريد الإلكتروني التواصل المباشر. من الأفضل إخفاؤه.",
    "A username may link to a profile. Check whether you want to share it.": "قد يقود اسم المستخدم إلى حساب شخصي. فكّري إن كنتِ تريدين مشاركته.",
    "Travel codes may reveal booking details. Cover the ticket and barcode.": "قد تكشف رموز السفر تفاصيل الحجز. غطّي التذكرة والباركود.",
    "This QR code may contain a private link. Consider hiding it before sharing.": "قد يحتوي رمز QR هذا على رابط خاص. من الأفضل إخفاؤه قبل المشاركة.",
    "Barcodes can hold personal details. Hide it if you are not sure what is inside.": "قد يحتوي الباركود على تفاصيل شخصية. أخفيه إذا لم تكوني متأكدة من محتواه.",
    "A passport may reveal identity details. Consider removing it from the photo.": "قد يكشف جواز السفر تفاصيل الهوية. من الأفضل إزالته من الصورة.",
    "Letters and papers often show your name, address or other private details.": "غالبًا ما تُظهر الرسائل والأوراق اسمك أو عنوانك أو تفاصيل خاصة أخرى.",
    "This number may identify a building. Consider hiding it alongside nearby location clues.": "قد يدل هذا الرقم على مبنى معيّن. من الأفضل إخفاؤه مع أي دلائل قريبة على الموقع.",
    "A visible street name may reveal your location.": "قد يكشف اسم الشارع الظاهر موقعك.",
    "A package label may contain personal information or an address.": "قد يحتوي ملصق الطرد على معلومات شخصية أو عنوان.",
    "A recognizable public landmark may reveal where this photo was taken.": "قد يكشف معلم عام معروف مكان التقاط الصورة.",
    "This text may reveal a location. Consider hiding it.": "قد يكشف هذا النص موقعًا. من الأفضل إخفاؤه.",
    "A plate may identify a vehicle. Consider covering the number.": "قد تدل اللوحة على مركبة معيّنة. من الأفضل تغطية الرقم.",
    "A visible name or logo may identify a school. Consider hiding it.": "قد يدل الاسم أو الشعار الظاهر على مدرسة معيّنة. من الأفضل إخفاؤه.",
    "Screens often show names, chats or accounts. Check before posting.": "غالبًا ما تُظهر الشاشات أسماء أو محادثات أو حسابات. تحققي منها قبل النشر.",
    "This area may contain conversations or personal details. Cover it if it should stay private.": "قد تحتوي هذه المنطقة على محادثات أو تفاصيل شخصية. غطّيها إذا كان يجب أن تبقى خاصة.",
    "A face may be visible, including in artwork. If someone is pictured, check that they are comfortable sharing.": "قد يظهر وجه في الصورة، حتى لو كان في رسم. إذا كان في الصورة شخص ما، فتأكدي أنه لا يمانع مشاركتها.",
    "This area may show a person or a printed figure. Check before sharing.": "قد يظهر في هذه المنطقة شخص أو رسم مطبوع لشخص. تحققي قبل المشاركة.",
    "Not dangerous alone, but it is removed in the safe copy.": "ليست خطيرة وحدها، لكنها تُزال من النسخة المحمية.",
    "Take a second look at this area.": "راجعي هذه المنطقة مرة أخرى.",
    "You can also hide this larger area.": "يمكنك أيضًا إخفاء هذه المنطقة الأكبر.",
    "People may be visible. Check permission before sharing or consider blurring faces.": "قد يظهر أشخاص في الصورة. تأكدي من موافقتهم قبل المشاركة، أو فكّري في تمويه الوجوه.",

    // Scan errors
    "We couldn't check this photo. Choose it again to retry.": "لم نتمكن من فحص هذه الصورة. اختاريها مرة أخرى لإعادة المحاولة.",
    "The photo check took too long. Try again.": "استغرق فحص الصورة وقتًا طويلًا. حاولي مرة أخرى.",
    "Can't reach the scanner. Check your connection and try again.": "تعذر الوصول إلى خادم الفحص. تحققي من الاتصال وحاولي مرة أخرى.",
    "Choose a photo smaller than 10 MB.": "اختاري صورة أصغر من 10 ميغابايت.",
    "The scanner is busy. Try again shortly.": "خادم الفحص مشغول. حاولي مرة أخرى بعد قليل.",
    "The connection was interrupted. Try again.": "انقطع الاتصال. حاولي مرة أخرى.",
    "This image could not be opened. Choose another photo.": "تعذر فتح هذه الصورة. اختاري صورة أخرى.",
    "HEIC photos can't be checked yet. Save it as JPEG or PNG and try again.": "لا يمكن فحص صور HEIC حتى الآن. احفظيها بصيغة JPEG أو PNG وحاولي مرة أخرى.",
    "This photo is too large to check. Choose a smaller photo.": "هذه الصورة أكبر من أن نتمكن من فحصها. اختاري صورة أصغر.",
    "The server couldn't finish the check. Try again later.": "لم يتمكن الخادم من إكمال الفحص. حاولي مرة أخرى لاحقًا.",
  },
};

export const SCAN_FAILED = "We couldn't check this photo. Choose it again to retry.";

export function appText(language) {
  return Object.hasOwn(appTranslations, language) ? appTranslations[language] : appTranslations.en;
}

function translated(language, message) {
  const sentences = Object.hasOwn(messages, language) ? messages[language] : null;
  return sentences && Object.hasOwn(sentences, message) ? sentences[message] : null;
}

const isTranslated = (language) => Object.hasOwn(messages, language);

// The name of a finding. An unknown name falls back to the name of its type.
export function findingLabel(language, { type, label }) {
  const name = typeof label === "string" ? label.trim() : "";
  if (!isTranslated(language)) return name || appText(language).unknownFinding;
  const types = historyText(language);
  return translated(language, name) ??
    (type !== "other" && Object.hasOwn(types.types, type) ? typeLabel(types, type) : appText(language).unknownFinding);
}

// Advice keeps its own meaning: an unknown sentence becomes a general reminder,
// never the advice of another finding.
export function findingAdvice(language, advice) {
  if (!advice || !isTranslated(language)) return advice;
  return translated(language, advice) ?? appText(language).unknownAdvice;
}

export function errorText(language, message) {
  if (!isTranslated(language)) return message;
  return translated(language, message) ?? translated(language, SCAN_FAILED);
}
