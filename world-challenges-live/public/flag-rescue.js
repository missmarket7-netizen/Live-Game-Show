/* ═══ MEDIA_RESCUE_V1 — آخر راسم للوسائط: محلي ثم CDN ثم إعادة محاولة ═══ */
(function () {
'use strict';
if (window.MEDIA_RESCUE_V1) return;
window.MEDIA_RESCUE_V1 = true;
var TOKEN = 0;
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]; }); }
function cur() { var s = window.state; return s && Array.isArray(s.questions) ? (s.questions[s.currentIndex] || null) : null; }
function isMedia(t) {
if (typeof t !== 'string') return false;
var v = t.trim(); if (!v) return false;
return /(^|\/)(public\/)?(flags|guess|name|landmarks?|tourism|tourist|images)\//i.test(v) || /\.(svg|png|jpe?g|webp)([?#]|$)/i.test(v) || /flagcdn\.com/i.test(v) || /^https?:\/\//i.test(v);
}
function srcOf(q) {
if (!q) return null;
var f = [q.image, q.imageUrl, q.media, q.asset, q.visual, q.question];
for (var i = 0; i < f.length; i++) if (isMedia(f[i])) {
var t = String(f[i]).trim().replace(/\\/g, '/').replace(/\/+$/, '');
if (t.charAt(0) !== '/' && !/^https?:\/\//i.test(t)) t = '/' + t;
return t;
}
return null;
}
function textOf(q) { var t = typeof q.question === 'string' ? q.question.trim() : ''; return (t && isMedia(t)) ? '' : t; }
function captionFor(q, src) {
var c = String((q && q.category) || '');
if (/flags\//i.test(src || '') || /خمن\s*الدولة$|أعلام/i.test(c)) return '🏳️ حدّد الدولة من شكل العلم — الإجابة عند الكشف';
if (/name\//i.test(src || '') || /خمن\s*الاسم/i.test(c)) return '🔤 خمن الاسم من الصورة';
if (/guess\//i.test(src || '') || /خمن\s*(الدولة|المدينة)/i.test(c)) return '🧩 خمن الدولة أو المدينة من الصورة';
return '🖼️ انظر الصورة جيدًا — الإجابة عند الكشف';
}
function candidates(src) {
var list = [];
function add(u) { if (u && list.indexOf(u) === -1) list.push(u); }
add(src);
var m = src.match(/(?:^|\/)flags\/([a-z]{2})\.(?:svg|png)([?#].*)?$/i);
if (m) {
var c = m[1].toLowerCase();
add('/flags/' + c + '.svg'); add('/flags/' + c + '.png');
add('https://flagcdn.com/w640/' + c + '.png');
add('https://flagcdn.com/w320/' + c + '.png');
add('https://cdn.jsdelivr.net/gh/lipis/flag-icons@main/flags/4x3/' + c + '.svg');
} else {
var m2 = src.match(/^(.*\/)([^\/?#]+)\.(svg|png|jpe?g|webp)$/i);
if (m2) { add(m2[1] + m2[2] + '.png'); add(m2[1] + m2[2] + '.jpg'); add(m2[1] + m2[2] + '.webp'); add(m2[1] + m2[2] + '.svg'); }
}
return list;
}
function injectStyle() {
if (document.getElementById('mediaRescueStyle')) return;
var s = document.createElement('style'); s.id = 'mediaRescueStyle';
s.textContent =
'.mr-text{margin:2px 0 8px;color:#fff;font-size:clamp(16px,4.6vw,22px);font-weight:900;text-align:center;line-height:1.5}' +
'.mr-frame{position:relative;display:flex;align-items:center;justify-content:center;width:100%;min-height:clamp(210px,46vh,390px);padding:12px;border:2px solid rgba(255,211,110,.22);border-radius:16px;background:rgba(255,255,255,.02);overflow:hidden}' +
'.mr-frame.is-loading::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.08) 50%,transparent 70%);animation:mrShine 1.1s linear infinite}' +
'@keyframes mrShine{from{transform:translateX(-100%)}to{transform:translateX(100%)}}' +
'.mr-img{max-width:88%;max-height:86%;width:auto;height:auto;object-fit:contain;border-radius:8px;filter:drop-shadow(0 10px 22px rgba(0,0,0,.5)) brightness(1.04)}' +
'.mr-cap{margin-top:8px;color:#b7c3dc;font-size:10px;font-weight:800;text-align:center}' +
'.mr-error{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:26px 16px;color:#ff83bd;font-size:15px;font-weight:900;text-align:center}' +
'.mr-error small{color:#8e98b8;font-size:10px;font-weight:600;word-break:break-all}' +
'.mr-retry{min-height:36px;padding:6px 18px;border:1px solid rgba(200,255,81,.5);border-radius:10px;background:rgba(200,255,81,.12);color:#c8ff51;font-size:12px;font-weight:900;cursor:pointer}';
document.head.appendChild(s);
}
function render(q) {
var host = document.getElementById('questionText');
if (!host) return;
var src = srcOf(q);
if (!src) return;
var my = ++TOKEN;
injectStyle();
host.innerHTML = '';
host.classList.add('question-media-host');
host.classList.remove('flag-emoji-question');
var text = textOf(q);
if (text) { var tl = document.createElement('div'); tl.className = 'mr-text'; tl.textContent = text; host.appendChild(tl); }
var frame = document.createElement('div'); frame.className = 'mr-frame is-loading';
var img = document.createElement('img'); img.className = 'mr-img'; img.alt = 'صورة السؤال'; img.draggable = false; img.decoding = 'async';
frame.appendChild(img); host.appendChild(frame);
var cap = document.createElement('div'); cap.className = 'mr-cap'; cap.textContent = captionFor(q, src); host.appendChild(cap);
var list = candidates(src), idx = 0, round = 0;
function dead() { return my !== TOKEN; }
function fail() {
if (dead()) return;
idx += 1;
if (idx < list.length) { load(); return; }
round += 1;
if (round <= 2) { idx = 0; setTimeout(function () { if (!dead()) load(); }, 600 * round); return; }
showError();
}
function load() {
if (dead()) return;
img.onerror = fail;
img.onload = function () { if (!dead()) frame.classList.remove('is-loading'); };
img.src = list[idx];
}
function showError() {
if (dead()) return;
frame.classList.remove('is-loading');
frame.innerHTML = '<div class="mr-error"><b>🏳️ تعذر تحميل صورة السؤال الآن</b><small>' + esc(list[0]) + '</small><button type="button" class="mr-retry">🔄 إعادة المحاولة</button></div>';
var b = frame.querySelector('.mr-retry');
if (b) b.addEventListener('click', function () { idx = 0; round = 0; frame.innerHTML = ''; frame.classList.add('is-loading'); frame.appendChild(img); load(); });
}
load();
}
var orig = window.renderQuestion;
window.renderQuestion = function () {
var r; try { r = orig.apply(this, arguments); } catch (e) { r = undefined; }
try { var q = cur(); if (q && srcOf(q)) render(q); } catch (e) {}
return r;
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { var q = cur(); if (q && srcOf(q)) render(q); });
})();
