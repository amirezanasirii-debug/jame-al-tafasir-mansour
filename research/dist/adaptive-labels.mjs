/** Pure presentation policies: no storage, normalized Quran text or synthetic citations. */
export const LOCALES = Object.freeze(['fa-IR', 'ar', 'en']);
export const ROUTES = Object.freeze(['home','read','investigate','compose','more']);
export const DESTINATIONS = Object.freeze(['library','tafsir','lexicon','search','notebook']);
export const TABS = Object.freeze(['tafsir','evidence','notes']);

export const MESSAGES = Object.freeze({
 'fa-IR': {
  dismiss:'بستن',verseNumber:'آیهٔ',markVerse:'نشان',copyVerse:'کپی با ترجمه',
  app:'جامع التفاسیر منصور', home:'خانه',read:'مطالعه',investigate:'کاوش',compose:'تدوین',more:'بیشتر',
  currentStudy:'مطالعهٔ جاری',continueReading:'ادامهٔ مطالعه',startReading:'شروع مطالعه',
  library:'کتابخانه',tafsir:'تفاسیر',lexicon:'واژه‌نامه',search:'جست‌وجو',notebook:'دفتر پژوهش',
  recentNotes:'یادداشت‌های اخیر',emptyNotes:'هنوز یادداشتی ثبت نشده است.',
  readingProgress:'پیشرفت مطالعه',selectVerse:'انتخاب سوره و آیه',quranText:'متن آیه',translation:'ترجمه',
  evidence:'شواهد',notes:'یادداشت‌ها',reference:'نشانی آیه',addCitation:'افزودن به فیش',
  noVerse:'متن معتبر این آیه در بستهٔ نصب‌شده در دسترس نیست.',
  noTranslation:'ترجمهٔ انتخاب‌شده در دسترس نیست.',
  noEvidence:'در این آیه شاهدِ قابل‌نمایشی وجود ندارد.',
  notReady:'این بخش هنوز به داده یا قابلیت واقعی متصل نشده است.',
  openCommands:'بازکردن فرمان‌های سریع',closeCommands:'بستن فرمان‌های سریع',
  openReading:'رفتن به مطالعه',openResearch:'رفتن به کاوش',openNotes:'رفتن به دفتر',
  accessibilityTitle:'دسترسی‌های سریع',readSettings:'تنظیمات مطالعه',
  openSearch:'جست‌وجو',noSession:'برای آغاز مطالعه، یک سوره و آیه انتخاب کنید.',
  sessionRef:'آیهٔ جاری',sourceUnavailable:'منبع در دسترس نیست',
  missingSource:'استناد به این منبع تا تکمیل شناسنامه غیرفعال است.',
  openEvidence:'بازکردن شواهد',confirmed:'تأیید شده',
 },
 ar: {
  dismiss:'إغلاق',verseNumber:'الآية',markVerse:'علامة',copyVerse:'نسخ مع الترجمة',
  app:'جامع التفاسير منصور',home:'الرئيسية',read:'المصحف',investigate:'البحث',compose:'الكتابة',more:'المزيد',
  currentStudy:'الدراسة الحالية',continueReading:'متابعة القراءة',startReading:'بدء القراءة',
  library:'المكتبة',tafsir:'التفاسير',lexicon:'المعجم',search:'البحث',notebook:'دفتر البحث',
  recentNotes:'الملاحظات الأخيرة',emptyNotes:'لا توجد ملاحظات بعد.',
  readingProgress:'تقدم الدراسة',selectVerse:'اختيار السورة والآية',quranText:'نص الآية',translation:'الترجمة',
  evidence:'الشواهد',notes:'الملاحظات',reference:'مرجع الآية',addCitation:'إضافة إلى البحث',
  noVerse:'نص الآية الموثق غير متاح في الحزمة المثبتة.',
  noTranslation:'الترجمة المختارة غير متاحة.',
  noEvidence:'لا توجد شواهد متاحة لهذه الآية.',notReady:'لم يتم ربط هذا القسم ببيانات فعلية بعد.',
  openCommands:'فتح الأوامر السريعة',closeCommands:'إغلاق الأوامر السريعة',
  openReading:'الذهاب إلى المصحف',openResearch:'الذهاب إلى البحث',openNotes:'الذهاب إلى الدفتر',
  accessibilityTitle:'إجراءات سريعة',readSettings:'إعدادات القراءة',openSearch:'البحث',
  noSession:'اختر سورة وآية لبدء القراءة.',sessionRef:'الآية الحالية',
  sourceUnavailable:'المصدر غير متاح',missingSource:'الإحالة غير متاحة حتى اكتمال معلومات المصدر.',
  openEvidence:'فتح الشواهد',confirmed:'موثق',
 },
 en: {
  dismiss:'Close',verseNumber:'Verse',markVerse:'Bookmark',copyVerse:'Copy with translation',
  app:'Mansour Comprehensive Tafsir',home:'Home',read:'Read',investigate:'Research',compose:'Write',more:'More',
  currentStudy:'Current session',continueReading:'Continue reading',startReading:'Start reading',
  library:'Library',tafsir:'Commentary',lexicon:'Lexicon',search:'Search',notebook:'Research notes',
  recentNotes:'Recent notes',emptyNotes:'No notes have been saved yet.',
  readingProgress:'Reading progress',selectVerse:'Select surah and verse',quranText:'Verse text',translation:'Translation',
  evidence:'Evidence',notes:'Notes',reference:'Verse reference',addCitation:'Add to note',
  noVerse:'Verified verse text is unavailable in the installed package.',
  noTranslation:'The selected translation is unavailable.',
  noEvidence:'No evidence is available for this verse.',notReady:'This destination is not yet connected to real data.',
  openCommands:'Open quick actions',closeCommands:'Close quick actions',
  openReading:'Go to reading',openResearch:'Go to research',openNotes:'Go to notes',
  accessibilityTitle:'Quick actions',readSettings:'Reading settings',openSearch:'Search',
  noSession:'Choose a surah and verse to start reading.',sessionRef:'Current verse',
  sourceUnavailable:'Source unavailable',missingSource:'Citation disabled until bibliographic metadata is complete.',
  openEvidence:'Open evidence',confirmed:'Verified',
 }
});
export function supportedLocale(locale) { return LOCALES.includes(locale) ? locale : 'fa-IR'; }
export function localeDirection(locale) { return supportedLocale(locale) === 'en' ? 'ltr' : 'rtl'; }
export function messages(locale) { return MESSAGES[supportedLocale(locale)]; }
