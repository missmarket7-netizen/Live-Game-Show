import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('../public/annual-results-2026/', import.meta.url);
const assetsDir = new URL('./assets/', root);
const assetNames = (await readdir(assetsDir)).sort();
const webp = assetNames.filter((name) => name.endsWith('.webp'));

assert.equal(webp.length, 40, 'يجب أن تحتوي صفحة نتائج 2026 على 40 صورة WebP');
assert.deepEqual(webp, Array.from({ length: 40 }, (_, index) => `result-${String(index + 1).padStart(2, '0')}.webp`), 'أسماء صور النتائج غير مكتملة أو غير مرتبة');

const js = await readFile(new URL('./annual-results.js', root), 'utf8');
const html = await readFile(new URL('./index.html', root), 'utf8');
const css = await readFile(new URL('./annual-results.css', root), 'utf8');
const fixedGroups = [...js.matchAll(/fixed:\[([^\]]+)\]/g)].map((match) => match[1].split(',').map(Number));
const rotating = js.match(/const rotatingImages = \[([^\]]+)\]/)?.[1].split(',').map(Number);

assert.equal(fixedGroups.length, 12, 'يجب ربط 12 برجًا');
assert.ok(fixedGroups.every((group) => group.length === 3 && new Set(group).size === 3), 'كل برج يجب أن يملك 3 صور ثابتة مختلفة');
assert.deepEqual(fixedGroups.flat().sort((a, b) => a - b), Array.from({ length: 36 }, (_, index) => index), 'الصور الثابتة يجب أن تغطي أول 36 صورة دون تكرار');
assert.deepEqual(rotating, [36, 37, 38, 39], 'صور التدوير العامة يجب أن تكون آخر 4 صور');
assert.match(html, /نتيجة أعمال السنة الرسمية 😂/, 'عنوان النتيجة الرسمية غير موجود');
assert.match(html, /<strong class="result-year">2026<\/strong>/, 'سنة النتيجة غير موجودة');
assert.doesNotMatch(html, /CHOOSE YOUR FILE|ANNUAL VERDICT|الملف اتفتح|النتيجة الرسمية غير الرسمية/, 'ما زال هناك نص قديم في صفحة النتيجة');
assert.match(html, /annual-results\.css\?v=3/, 'نسخة CSS الجديدة غير مربوطة في الصفحة');
assert.match(html, /annual-results\.js\?v=3/, 'نسخة JavaScript الجديدة غير مربوطة في الصفحة');
assert.match(js, /const ASSET_VERSION = 'v=3'/, 'صور الكروت تحتاج إلى كسر كاش جديد');
assert.match(js, /result-\$\{String\(index \+ 1\)\.padStart\(2, '0'\)\}\.webp\?\$\{ASSET_VERSION\}/, 'روابط صور الكروت لا تستخدم نسخة الكاش الجديدة');
assert.match(css, /\.result-art-wrap img\{[^}]*object-fit:contain;object-position:center;/, 'صورة الكارت يجب أن تظهر كاملة دون قص');

console.log('Annual results 2026 assets: OK (40 WebP, 3 fixed per sign, 4 rotating)');
