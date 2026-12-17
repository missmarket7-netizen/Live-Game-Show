import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bank = JSON.parse(await readFile(new URL('../public/zodiac/predictions.json', import.meta.url), 'utf8'));
const zodiacJs = await readFile(new URL('../public/zodiac/zodiac.js', import.meta.url), 'utf8');
const zodiacHtml = await readFile(new URL('../public/zodiac/index.html', import.meta.url), 'utf8');
const serviceWorker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
assert.equal(bank.title, 'هبد الفلك');
assert.equal(bank.signs.length, 12, 'يجب أن يحتوي البنك على 12 برجًا');
assert.equal(bank.signs.reduce((total, sign) => total + sign.cards.length, 0), 60, 'يجب أن يحتوي البنك على 60 بطاقة');

const signIds = new Set();
const cardIds = new Set();
for (const sign of bank.signs) {
  assert.ok(sign.id && sign.name && sign.symbol, 'بيانات البرج ناقصة');
  assert.ok(sign.tag, `tagline ناقص في برج ${sign.name}`);
  assert.equal(sign.cards.length, 5, `البرج ${sign.name} يجب أن يملك 5 بطاقات`);
  assert.ok(!signIds.has(sign.id), `معرف برج مكرر: ${sign.id}`);
  signIds.add(sign.id);
  for (const card of sign.cards) {
    assert.ok(card.id && card.text, `بطاقة ناقصة في برج ${sign.name}`);
    assert.ok(!cardIds.has(card.id), `معرف بطاقة مكرر: ${card.id}`);
    cardIds.add(card.id);
  }
}

assert.match(zodiacJs, /function targetRotationForCard\(targetIndex\)/, 'محاذاة توقف العجلة غير موجودة');
assert.doesNotMatch(zodiacJs, /window\.scrollTo\(/, 'صفحة الأبراج لا يجب أن تتحرك تلقائيًا');
assert.match(zodiacHtml, /id="resetPageButton"/, 'زر إعادة الضبط الشامل غير موجود');
assert.match(zodiacJs, /function resetPage\(\)/, 'وظيفة إعادة الضبط الشامل غير موجودة');
assert.match(zodiacHtml, /zodiac\.css\?v=5/, 'نسخة CSS لم تُحدّث');
assert.match(zodiacHtml, /zodiac\.js\?v=5/, 'نسخة JavaScript لم تُحدّث');
assert.match(zodiacJs, /predictions\.json\?v=5&fresh=/, 'نسخة بنك التوقعات لم تُحدّث');
assert.match(serviceWorker, /ZODIAC_PREFIX/, 'مسار zodiac يجب أن يتجاوز Service Worker');

console.log(`Zodiac quality: OK (${signIds.size} signs, ${cardIds.size} unique cards)`);
