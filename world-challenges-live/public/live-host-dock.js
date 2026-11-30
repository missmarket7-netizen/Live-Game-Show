/* ═══ LIVE_HOST_DOCK_V3 — الشريط ملك الطبقة: صفوف الإعجاب/المشاركة/المتابعين + أزرار المضيف والمؤثرات ═══ */
(function () {
'use strict';
if (window.LIVE_HOST_DOCK_V3) return;
window.LIVE_HOST_DOCK_V3 = true;
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]; }); }
function st() { return window.state || null; }
var META = { topLikes: [], topShares: [], follows: [] };
var controlsEl = null;

function injectStyle() {
if (document.getElementById('hostDockStyleV3')) return;
var stl = document.createElement('style');
stl.id = 'hostDockStyleV3';
stl.textContent =
'#liveBridgeToggle{display:none!important}' +
'body #liveStatsChip{flex-wrap:nowrap!important;justify-content:flex-start!important;gap:8px!important;max-height:46px!important;overflow:hidden!important;padding-inline:10px!important;align-items:center!important;pointer-events:auto!important}' +
'body #liveStatsChip .ls-row{flex:0 1 auto;min-width:0;max-width:30vw!important;cursor:pointer}' +
'body #liveStatsChip .ls-row strong{max-width:16vw!important}' +
'#liveDockControls{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto}' +
'#liveHostDockBtn{pointer-events:auto!important;display:inline-flex;align-items:center;gap:4px;min-height:26px;padding:3px 10px 3px 8px;border:0;border-radius:8px;background:linear-gradient(135deg,#ffd36e,#ff8a3d 55%,#ff4f9a);color:#141238;font-size:9px;font-weight:900;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%);box-shadow:0 0 14px rgba(255,211,110,.45);cursor:pointer}' +
'#liveHostDockBtn .ic{font-size:12px;line-height:1}' +
'#liveHostDockBtn.is-open{background:linear-gradient(135deg,#c8ff51,#64ecad);box-shadow:0 0 16px rgba(200,255,81,.5)}' +
'#liveDockSoundBtn{pointer-events:auto!important;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;border:1px solid rgba(53,230,247,.55);background:rgba(53,230,247,.16);color:#9ef2ff;font-size:14px;line-height:1;cursor:pointer;box-shadow:0 0 12px rgba(53,230,247,.3)}' +
'#floatingSoundBtn{display:none!important}' +
'#floatingSoundBoard{left:50%!important;right:auto!important;transform:translateX(-50%)!important;bottom:calc(70px + env(safe-area-inset-bottom))!important}' +
'#liveBridgePanel{bottom:calc(96px + env(safe-area-inset-bottom))!important;left:10px!important;z-index:1262!important}' +
'@media (max-width:430px){body #liveStatsChip .ls-row{max-width:26vw!important}body #liveStatsChip .ls-row strong{max-width:13vw!important}#liveHostDockBtn{min-height:24px;padding:2px 8px 2px 6px;font-size:8px}#liveDockSoundBtn{width:26px;height:26px;font-size:12px}}';
document.head.appendChild(stl);
}
function top3(list) {
if (!list || !list.length) return '—';
return list.slice(0, 3).map(function (p, i) { return (i + 1) + ') ' + esc(p.name) + ' (' + (p.count || 1) + ')'; }).join(' · ');
}
function rowsHTML() {
var s = st();
var aud = (s && s.audience) || { girls: 0, boys: 0 };
var lastFollow = META.follows[0];
return '<div class="ls-row" data-metric="likes"><span class="ls-ico">👍</span><span>أكثر 3 إعجابًا:</span><strong>' + top3(META.topLikes) + '</strong></div>' +
'<div class="ls-row" data-metric="shares"><span class="ls-ico">📤</span><span>أكثر 3 مشاركة:</span><strong>' + top3(META.topShares) + '</strong></div>' +
'<div class="ls-row" data-metric="follows"><span class="ls-ico">💖</span><span>متابعون جدد:</span><strong>' + META.follows.length + (lastFollow ? ' — آخر: ' + esc(lastFollow.name) : '') + '</strong></div>' +
'<div class="ls-row" data-metric="none"><span class="ls-ico">👥</span><span>سباق الجمهور:</span><strong>بنات ' + (aud.girls || 0) + ' · شباب ' + (aud.boys || 0) + '</strong></div>';
}
function makeControls() {
var wrap = document.createElement('div');
wrap.id = 'liveDockControls';
var host = document.createElement('button');
host.type = 'button'; host.id = 'liveHostDockBtn'; host.setAttribute('aria-label', 'لوحة المضيف');
host.innerHTML = '<span class="ic">🎛️</span><span>المضيف</span>';
host.addEventListener('click', function (e) {
e.stopPropagation();
var p = document.getElementById('liveBridgePanel');
if (p) { p.classList.toggle('open'); host.classList.toggle('is-open', p.classList.contains('open')); }
else if (window.showToast) window.showToast('لوحة المضيف غير محملة بعد — حدّث الصفحة', 'HOST');
});
var snd = document.createElement('button');
snd.type = 'button'; snd.id = 'liveDockSoundBtn'; snd.setAttribute('aria-label', 'المؤثرات الصوتية'); snd.title = 'المؤثرات الصوتية';
snd.textContent = '🔊';
snd.addEventListener('click', function (e) {
e.stopPropagation();
var p = document.getElementById('floatingSoundBoard');
if (p) p.classList.toggle('hidden');
});
wrap.appendChild(host); wrap.appendChild(snd);
return wrap;
}
function paint() {
var chip = document.getElementById('liveStatsChip');
if (!chip) { chip = document.createElement('div'); chip.id = 'liveStatsChip'; document.body.appendChild(chip); }
chip.classList.remove('hidden');
if (!controlsEl || !document.getElementById('liveDockControls')) controlsEl = makeControls();
chip.innerHTML = rowsHTML();
chip.insertBefore(controlsEl, chip.firstChild);
}
function refreshLeaderboard() {
fetch('/live/leaderboard').then(function (r) { return r.json(); }).then(function (d) {
if (!d) return;
if (Array.isArray(d.likes)) META.topLikes = d.likes;
if (Array.isArray(d.shares)) META.topShares = d.shares;
paint();
}).catch(function () {});
}
function refreshFollows() {
fetch('/live/recent-follows').then(function (r) { return r.json(); }).then(function (d) {
(d && d.follows || []).forEach(function (p) {
var key = p.uniqueId || p.name;
META.follows = META.follows.filter(function (x) { return (x.uniqueId || x.name) !== key; });
META.follows.unshift(p);
});
META.follows = META.follows.slice(0, 12);
paint();
}).catch(function () {});
}
function connectSSE() {
if (!window.EventSource) return;
var es = new EventSource('/live/events');
es.onmessage = function (ev) {
var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
var p = m.payload || {};
if (m.type === 'leaderboard-update') { if (Array.isArray(p.likes)) META.topLikes = p.likes; if (Array.isArray(p.shares)) META.topShares = p.shares; paint(); }
else if (m.type === 'follow') { var k = p.uniqueId || p.name; META.follows = META.follows.filter(function (x) { return (x.uniqueId || x.name) !== k; }); META.follows.unshift(p); META.follows = META.follows.slice(0, 12); paint(); }
};
es.onerror = function () { es.close(); setTimeout(connectSSE, 6000); };
}
function ensure() {
var chip = document.getElementById('liveStatsChip');
if (!chip) { paint(); return; }
if (!chip.querySelector('#liveDockControls') || !chip.querySelector('.ls-row')) paint();
var old = document.getElementById('liveBridgeToggle');
if (old) old.style.display = 'none';
}
injectStyle();
paint();
refreshLeaderboard();
refreshFollows();
connectSSE();
setInterval(refreshLeaderboard, 15000);
if (window.MutationObserver) {
var mo = new MutationObserver(function () { ensure(); });
mo.observe(document.body, { childList: true, subtree: true });
} else setInterval(ensure, 900);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensure);
})();
