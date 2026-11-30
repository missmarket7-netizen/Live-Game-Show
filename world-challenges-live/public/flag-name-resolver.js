/* ═══ FLAG_NAME_RESOLVER_V1 — تحويل "علم [اسم]" إلى مسار + فحص صحة السؤال ═══ */
(function () {
'use strict';
if (window.FLAG_NAME_RESOLVER_V1) return;
window.FLAG_NAME_RESOLVER_V1 = true;

/* خريطة أسماء الدول العربية → أكواد ISO */
var COUNTRY_MAP = {
'مصر': 'eg', 'السعودية': 'sa', 'الكويت': 'kw', 'الإمارات': 'ae', 'قطر': 'qa',
'البحرين': 'bh', 'عُمان': 'om', 'الأردن': 'jo', 'لبنان': 'lb', 'سوريا': 'sy',
'العراق': 'iq', 'فلسطين': 'ps', 'اليمن': 'ye', 'ليبيا': 'ly', 'تونس': 'tn',
'الجزائر': 'dz', 'المغرب': 'ma', 'السودان': 'sd', 'الصومال': 'so', 'جيبوتي': 'dj',
'موريتانيا': 'mr', 'جزر القمر': 'km', 'تركيا': 'tr', 'إيران': 'ir', 'أفغانستان': 'af',
'باكستان': 'pk', 'الهند': 'in', 'الصين': 'cn', 'اليابان': 'jp', 'كوريا الجنوبية': 'kr',
'كوريا الشمالية': 'kp', 'روسيا': 'ru', 'ألمانيا': 'de', 'فرنسا': 'fr', 'بريطانيا': 'gb',
'المملكة المتحدة': 'gb', 'إيطاليا': 'it', 'إسبانيا': 'es', 'البرتغال': 'pt', 'هولندا': 'nl',
'بلجيكا': 'be', 'سويسرا': 'ch', 'النمسا': 'at', 'اليونان': 'gr', 'السويد': 'se',
'النرويج': 'no', 'الدنمارك': 'dk', 'فنلندا': 'fi', 'بولندا': 'pl', 'التشيك': 'cz',
'المجر': 'hu', 'رومانيا': 'ro', 'بلغاريا': 'bg', 'أوكرانيا': 'ua', 'بيلاروسيا': 'by',
'البرازيل': 'br', 'الأرجنتين': 'ar', 'تشيلي': 'cl', 'بيرو': 'pe', 'كولومبيا': 'co',
'فنزويلا': 've', 'الإكوادور': 'ec', 'بوليفيا': 'bo', 'باراغواي': 'py', 'أوروغواي': 'uy',
'المكسيك': 'mx', 'كندا': 'ca', 'الولايات المتحدة': 'us', 'أمريكا': 'us', 'أستراليا': 'au',
'نيوزيلندا': 'nz', 'جنوب أفريقيا': 'za', 'نيجيريا': 'ng', 'كينيا': 'ke', 'إثيوبيا': 'et',
'غانا': 'gh', 'السنغال': 'sn', 'الكاميرون': 'cm', 'ساحل العاج': 'ci', 'مالي': 'ml',
'بوركينا فاسو': 'bf', 'النيجر': 'ne', 'تشاد': 'td', 'إريتريا': 'er',
'الولايات المتحدة الأمريكية': 'us', 'روسيا الاتحادية': 'ru', 'المملكة العربية السعودية': 'sa',
'الإمارات العربية المتحدة': 'ae', 'المملكة المتحدة': 'gb', 'جمهورية مصر العربية': 'eg',
'الجمهورية العربية السورية': 'sy', 'الجمهورية العراقية': 'iq', 'الجمهورية اللبنانية': 'lb',
'الجمهورية التونسية': 'tn', 'الجمهورية الجزائرية': 'dz', 'المملكة المغربية': 'ma',
'دولة الكويت': 'kw', 'مملكة البحرين': 'bh', 'سلطنة عُمان': 'om', 'دولة قطر': 'qa',
'المملكة الأردنية الهاشمية': 'jo', 'الجمهورية اليمنية': 'ye', 'دولة ليبيا': 'ly',
'الجمهورية السودانية': 'sd', 'جمهورية الصومال': 'so', 'جمهورية جيبوتي': 'dj',
'الجمهورية الإسلامية الموريتانية': 'mr', 'الاتحاد الروسي': 'ru', 'الجمهورية الفرنسية': 'fr',
'الجمهورية الإيطالية': 'it', 'المملكة الإسبانية': 'es', 'الجمهورية الألمانية': 'de',
'المملكة الهولندية': 'nl', 'المملكة البلجيكية': 'be', 'الاتحاد السويسري': 'ch',
'جمهورية النمسا': 'at', 'الجمهورية اليونانية': 'gr', 'مملكة السويد': 'se',
'مملكة النرويج': 'no', 'مملكة الدنمارك': 'dk', 'جمهورية فنلندا': 'fi',
'جمهورية بولندا': 'pl', 'الجمهورية التشيكية': 'cz', 'جمهورية المجر': 'hu',
'جمهورية البرازيل': 'br', 'جمهورية الأرجنتين': 'ar', 'جمهورية تشيلي': 'cl',
'جمهورية بيرو': 'pe', 'جمهورية كولومبيا': 'co', 'جمهورية فنزويلا': 've',
'جمهورية الإكوادور': 'ec', 'دولة بوليفيا': 'bo', 'جمهورية باراغواي': 'py',
'جمهورية أوروغواي': 'uy', 'الولايات المتحدة المكسيكية': 'mx',
'جمهورية كوريا': 'kr', 'جمهورية كوريا الشعبية الديمقراطية': 'kp',
'جمهورية الصين الشعبية': 'cn', 'إسرائيل': 'il'
};

/* تحويل "علم [اسم]" إلى "/flags/xx.svg" */
function resolveFlagName(text) {
if (!text || typeof text !== 'string') return null;
var m = text.match(/^علم\s+(.+)$/i);
if (!m) return null;
var country = m[1].trim();
var code = COUNTRY_MAP[country];
if (!code) {
/* بحث جزئي */
for (var key in COUNTRY_MAP) {
if (country.indexOf(key) !== -1 || key.indexOf(country) !== -1) {
code = COUNTRY_MAP[key];
break;
}
}
}
if (!code) return null;
return '/flags/' + code + '.svg';
}

/* فحص صحة السؤال قبل العرض */
function validateQuestion(q) {
if (!q || !q.question) return false;
/* إذا كان السؤال بصيغة "علم [اسم]"، حوّله */
var flagPath = resolveFlagName(q.question);
if (flagPath) {
q.image = flagPath;
return true;
}
/* إذا كان يحتوي على مسار وسائط */
if (typeof q.question === 'string' && /(^|\/)(public\/)?(flags|guess|name|landmarks|tourism|images)\//i.test(q.question)) {
return true;
}
/* سؤال نصي عادي */
return true;
}

/* تغليف renderQuestion */
var origRender = window.renderQuestion;
window.renderQuestion = function () {
var q = window.state && window.state.questions && window.state.questions[window.state.currentIndex];
if (q) {
validateQuestion(q);
/* فحص: إذا كان سؤال وسائط، تأكد من وجود الصورة */
if (q.image && typeof q.image === 'string') {
var img = new Image();
img.onload = function () {
if (typeof origRender === 'function') origRender.apply(this, arguments);
};
img.onerror = function () {
/* الصورة غير موجودة → انتقل للسؤال التالي */
console.warn('⚠️ صورة السؤال غير موجودة:', q.image, '→ تخطي');
if (window.nextQuestion) window.nextQuestion();
};
img.src = q.image;
return;
}
}
if (typeof origRender === 'function') origRender.apply(this, arguments);
};

console.log('✅ FLAG_NAME_RESOLVER_V1: تحويل أسماء الأعلام + فحص صحة الأسئلة');
})();
