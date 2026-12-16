const IMAGE_ROOT = '/annual-results-2026/assets/';
const images = Array.from({ length: 40 }, (_, index) => `${IMAGE_ROOT}result-${String(index + 1).padStart(2, '0')}.webp`);
const rotatingImages = [36, 37, 38, 39];

const signs = [
  { id:'aries', name:'الحمل', symbol:'♈', accent:'#ee687d', glow:'radial-gradient(circle,#ee687d,transparent 70%)', caption:'الطاقة في أعلى صوت', fixed:[0,1,2], title:'بطارية شغالة بلا شاحن', text:'بدأت 2026 داخلًا كل خناقة كأنها نهائي كأس العالم، وخرجت منها تسأل: هو أنا كنت متعصب ليه؟', laugh:'هههه… حتى الهدوء عندك محتاج مدرب', note:'كل إنجازاتك اتعملت بسرعة، وبعضها اتراجع بسرعة أكبر.' },
  { id:'taurus', name:'الثور', symbol:'♉', accent:'#c9a451', glow:'radial-gradient(circle,#c9a451,transparent 70%)', caption:'الميزانية عندها رأي', fixed:[3,4,5], title:'الرصيد أخذ إجازة مفتوحة', text:'نجحت في تحويل كل مناسبة عائلية إلى بوفيه، وكل راتب إلى ذكرى جميلة لا يمكن استرجاعها.', laugh:'هههه… الفلوس راحت وهي مبسوطة', note:'ثباتك على الأكل كان أقوى من ثباتك على أي خطة مالية.' },
  { id:'gemini', name:'الجوزاء', symbol:'♊', accent:'#b783e7', glow:'radial-gradient(circle,#b783e7,transparent 70%)', caption:'قراران في نفس اللحظة', fixed:[6,7,8], title:'اجتماع طارئ بين شخصيتين', text:'أنجزت نصف المطلوب، وشرحت النصف الآخر بثقة جعلت الجميع ينسى ما كان مطلوبًا أصلًا.', laugh:'هههه… حتى نفسك محتاجة تعمل لك متابعة', note:'التغيير عندك لم يكن مفاجئًا؛ كان له جدول أسبوعي.' },
  { id:'cancer', name:'السرطان', symbol:'♋', accent:'#72cfe2', glow:'radial-gradient(circle,#72cfe2,transparent 70%)', caption:'المشاعر في وضع السينما', fixed:[9,10,11], title:'قلبك كسب… والمنطق استأنف', text:'قدمت الدعم للجميع، ثم احتجت أنت إلى دعم لأنك دعمت الجميع أكثر من اللازم.', laugh:'هههه… حنيتك تحتاج تصريح رسمي', note:'أكبر مشروع في السنة كان محاولة إرضاء كل الناس.' },
  { id:'leo', name:'الأسد', symbol:'♌', accent:'#ffb84d', glow:'radial-gradient(circle,#ffb84d,transparent 70%)', caption:'الكاميرا بتحبك', fixed:[12,13,14], title:'المدير العام للهيبة', text:'دخلت كل مكان وكأن الافتتاح باسمك، وخرجت منه منتظرًا التصفيق حتى لو كنت ذاهبًا لشراء شاحن.', laugh:'هههه… الجمهور واقف بس مش عارف يصفق ليه', note:'الثقة بالنفس عندك لم تكن عالية؛ كانت لها طابق إضافي.' },
  { id:'virgo', name:'العذراء', symbol:'♍', accent:'#8dcc81', glow:'radial-gradient(circle,#8dcc81,transparent 70%)', caption:'الملاحظات لا تنتهي', fixed:[15,16,17], title:'مراجع جودة بدوام كامل', text:'اكتشفت خطأ في خطة لم تبدأ بعد، وأصلحت شيئًا لم يطلب أحد إصلاحه، ثم قلقت من النتيجة.', laugh:'هههه… حتى الضحكة عندك لها نسخة نهائية', note:'أدق إنجازاتك كان اكتشاف أن الآخرين لا يقرأون تعليماتك.' },
  { id:'libra', name:'الميزان', symbol:'♎', accent:'#e9a5d1', glow:'radial-gradient(circle,#e9a5d1,transparent 70%)', caption:'قرار بعد الفاصل', fixed:[18,19,20], title:'مفاوضات مع زر التأجيل', text:'قارنت بين كل الخيارات، ثم اخترت أول خيار لأن الوقت خلص والكل بدأ يبص لك.', laugh:'هههه… القرار وصل بعد انتهاء السنة', note:'التوازن كان ممتازًا، ما عدا بين رغباتك ووقت التنفيذ.' },
  { id:'scorpio', name:'العقرب', symbol:'♏', accent:'#c66099', glow:'radial-gradient(circle,#c66099,transparent 70%)', caption:'الذاكرة لا تنسى', fixed:[21,22,23], title:'ملف سري تحت المخدة', text:'سامحت الجميع نظريًا، لكنك احتفظت بالتفاصيل والتاريخ والساعة تحسبًا لأي موسم جديد.', laugh:'هههه… الانتقام عندك مؤجل بس مش ملغي', note:'ذاكرتك أقوى من أي أرشيف، خصوصًا في المواقف المحرجة.' },
  { id:'sagittarius', name:'القوس', symbol:'♐', accent:'#ef8063', glow:'radial-gradient(circle,#ef8063,transparent 70%)', caption:'الخطة: نشوف', fixed:[24,25,26], title:'رحلة بلا حجز عودة', text:'بدأت السنة بخطة كبيرة، وانتهيتها بحكاية أكبر، وبين الاثنين ضاعت ثلاث محافظ وشاحن.', laugh:'هههه… المهم إنك رجعت بصورة حلوة', note:'الإنجاز الحقيقي أنك جعلت الارتجال يبدو كأنه استراتيجية.' },
  { id:'capricorn', name:'الجدي', symbol:'♑', accent:'#9ba2c9', glow:'radial-gradient(circle,#9ba2c9,transparent 70%)', caption:'العمل أولًا… غالبًا', fixed:[27,28,29], title:'ترقية إلى منصب الإرهاق', text:'أنجزت كثيرًا، واحتفلت قليلًا، وقلت جملة “بعد ما أخلص” حتى انتهت السنة.', laugh:'هههه… الإجازة عندك ملف مؤجل', note:'المثابرة عندك حقيقية، لكنها تحتاج أن تتعلم موعد الانصراف.' },
  { id:'aquarius', name:'الدلو', symbol:'♒', accent:'#66b9e8', glow:'radial-gradient(circle,#66b9e8,transparent 70%)', caption:'فكرة خارج التغطية', fixed:[30,31,32], title:'اختراع حل لمشكلة غير موجودة', text:'جربت طريقة جديدة لكل شيء، حتى فتح الثلاجة، وكنت مقتنعًا أن النسخة القادمة ستكون أفضل.', laugh:'هههه… الابتكار أحيانًا يحتاج زر رجوع', note:'أغرب أفكارك كانت غالبًا أذكى من الأفكار العادية.' },
  { id:'pisces', name:'الحوت', symbol:'♓', accent:'#887ad5', glow:'radial-gradient(circle,#887ad5,transparent 70%)', caption:'الخيال أخذ القيادة', fixed:[33,34,35], title:'بطل فيلم لم يُنتج بعد', text:'عشت لحظات كبيرة في خيالك، ثم اكتشفت أن الواقع يريد منك فقط الرد على الرسالة.', laugh:'هههه… المشهد كان مؤثرًا بس مين طلبه؟', note:'خيالك أنقذك من الملل، وأحيانًا أنقذ الملل منك.' }
];

const signGrid = document.querySelector('#signGrid');
const resultStage = document.querySelector('#resultStage');
const resultCard = document.querySelector('#resultCard');
const toast = document.querySelector('#toast');
let selectedSign = null;
let history = new Map();
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function playLaugh() {
  const audio = new Audio('/sounds/laugh.mp3');
  audio.volume = 0.42;
  audio.play().catch(() => showToast('الضحكة جاهزة… ارفع صوت الجهاز لو حابب تسمعها'));
}

function buildImageQueue(sign) {
  const queue = [...sign.fixed, ...rotatingImages];
  const unique = [...new Set(queue)];
  const used = history.get(sign.id) || [];
  const fixedAvailable = sign.fixed.filter((index) => !used.includes(index));
  let available = fixedAvailable.length ? fixedAvailable : unique.filter((index) => !used.includes(index));
  if (!available.length) { history.set(sign.id, []); available = unique.slice(); }
  const index = available[Math.floor(Math.random() * available.length)];
  history.set(sign.id, [...(history.get(sign.id) || []), index]);
  return index;
}

function renderSigns() {
  signGrid.innerHTML = signs.map((sign, index) => `
    <button class="sign-button" type="button" role="listitem" data-sign="${sign.id}" style="--accent:${sign.accent};--sign-glow:${sign.glow}" aria-label="عرض نتيجة برج ${sign.name}">
      <span class="sign-number">${String(index + 1).padStart(2, '0')}</span>
      <span class="sign-symbol">${sign.symbol}</span><span class="sign-name">${sign.name}</span><span class="sign-caption">${sign.caption}</span>
    </button>`).join('');
  signGrid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sign]');
    if (!button) return;
    const sign = signs.find((item) => item.id === button.dataset.sign);
    if (sign) reveal(sign);
  });
}

function reveal(sign) {
  selectedSign = sign;
  const imageIndex = buildImageQueue(sign);
  document.documentElement.style.setProperty('--accent', sign.accent);
  document.querySelector('#resultCode').textContent = `FILE 2026 / ${String(signs.indexOf(sign) + 1).padStart(2, '0')}`;
  document.querySelector('#resultBadge').textContent = `نتيجة ${sign.name} — غير قابلة للاستئناف`;
  document.querySelector('#resultImage').src = images[imageIndex];
  document.querySelector('#resultImage').alt = `نتيجة فكاهية لبرج ${sign.name}`;
  document.querySelector('#resultSign').textContent = `${sign.symbol} ${sign.name}`;
  document.querySelector('#resultTitle').textContent = sign.title;
  document.querySelector('#resultText').textContent = sign.text;
  document.querySelector('#laughText').textContent = sign.laugh;
  document.querySelector('#noteTitle').textContent = `ملاحظة لجنة تقييم ${sign.name}`;
  document.querySelector('#noteText').textContent = sign.note;
  resultStage.hidden = false;
  resultCard.style.setProperty('--accent', sign.accent);
  resultCard.classList.remove('reveal-now');
  void resultCard.offsetWidth;
  resultCard.classList.add('reveal-now');
  setTimeout(playLaugh, 320);
  resultStage.scrollIntoView({ behavior:'smooth', block:'start' });
}

document.querySelector('#anotherButton').addEventListener('click', () => selectedSign && reveal(selectedSign));
document.querySelector('#resetButton').addEventListener('click', () => {
  selectedSign = null;
  history = new Map();
  resultStage.hidden = true;
  window.scrollTo({ top:0, behavior:'smooth' });
  showToast('تمت إعادة ضبط الصفحة — اختار برجك من البداية');
  setTimeout(() => document.querySelector('.sign-button')?.focus(), 250);
});

renderSigns();
