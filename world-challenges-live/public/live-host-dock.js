/* ═══ LIVE_HOST_DOCK_V4 — شريط مستقل #liveDockBar: صفوف + أزرار بملكية منفصلة ═══ */
(function () {
'use strict';
if (window.LIVE_HOST_DOCK_V4) return;
window.LIVE_HOST_DOCK_V4 = true;
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]; }); }
function safeImageUrl(raw) {
try {
var url = new URL(String(raw || '').trim(), window.location.origin);
return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
} catch (e) { return ''; }
}
function st() { return window.state || null; }
var META = { topLikes: [], topShares: [], follows: [] };
function injectStyle() {
if (document.getElementById('dockBarStyleV4')) return;
var s = document.createElement('style'); s.id = 'dockBarStyleV4';
s.textContent =
'body:has(#liveDockBar) #liveStatsChip{display:none!important}' +
'#liveDockBar{position:fixed;left:0;right:0;bottom:0;z-index:96;display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:6px 10px;padding:6px 10px calc(6px + env(safe-area-inset-bottom));background:rgba(5,8,24,.92);border-top:1px solid rgba(255,211,110,.18);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-size:10px;font-weight:800;color:#aeb4d8}' +
'#liveDockBar .ls-row{display:inline-flex;align-items:center;gap:5px;min-width:0;cursor:pointer}' +
'#liveDockBar .ls-ico{font-size:12px;line-height:1}' +
'#liveDockBar .ls-row span{color:#8f96bd;font-size:9px;font-weight:700;white-space:nowrap}' +
'#liveDockBar .ls-row strong{color:#ffd36e;font-size:10px;font-weight:900;max-width:34vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
'#liveDockControls{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto}' +
'#liveHostDockBtn{display:inline-flex;align-items:center;gap:4px;min-height:26px;padding:3px 10px 3px 8px;border:0;border-radius:8px;background:linear-gradient(135deg,#ffd36e,#ff8a3d 55%,#ff4f9a);color:#141238;font-size:9px;font-weight:900;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%);box-shadow:0 0 14px rgba(255,211,110,.45);cursor:pointer}' +
'#liveHostDockBtn .ic{font-size:12px;line-height:1}' +
'#liveHostDockBtn.is-open{background:linear-gradient(135deg,#c8ff51,#64ecad)}' +
'#liveDockSoundBtn{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;border:1px solid rgba(53,230,247,.55);background:rgba(53,230,247,.16);color:#9ef2ff;font-size:14px;line-height:1;cursor:pointer;box-shadow:0 0 12px rgba(53,230,247,.3)}' +
'#liveBridgeToggle{display:none!important}' +
'#floatingSoundBtn{display:none!important}' +
'#floatingSoundBoard{left:50%!important;right:auto!important;transform:translateX(-50%)!important;bottom:calc(76px + env(safe-area-inset-bottom))!important}' +
'#liveBridgePanel{bottom:calc(102px + env(safe-area-inset-bottom))!important;left:10px!important;z-index:1262!important}' +
'#liveDockPopup{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(64px + env(safe-area-inset-bottom));z-index:1250;width:min(92vw,340px);padding:10px;border-radius:14px;border:1px solid rgba(255,211,110,.4);background:rgba(8,10,24,.96);backdrop-filter:blur(14px);box-shadow:0 18px 44px rgba(0,0,0,.5);display:none}' +
'#liveDockPopup.open{display:block}' +
'#liveDockPopup h4{margin:0 0 8px;color:#fff0a4;font-size:12px;font-weight:900;text-align:center}' +
'.ldp-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,.05);margin-bottom:5px}' +
'.ldp-row img{width:34px;height:34px;border-radius:50%;object-fit:cover;border:1px solid rgba(255,211,110,.35)}' +
'.ldp-avatar-fb{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#ff4f9a,#5de2ff);color:#05060d;font-weight:900;font-size:14px;flex:0 0 auto}' +
'.ldp-name{flex:1;color:#fff;font-size:12px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
'.ldp-count{color:#c8ff51;font-size:11px;font-weight:900}' +
'.ldp-empty{color:#8f96bd;font-size:11px;text-align:center;padding:8px}' +
'body:has(#liveDockBar) .screen,body:has(#liveDockBar) .app-shell{padding-bottom:calc(64px + env(safe-area-inset-bottom))!important}' +
'@media (max-width:430px){#liveDockBar{gap:4px 7px;font-size:9px}#liveDockBar .ls-row strong{max-width:26vw}#liveHostDockBtn{min-height:24px;padding:2px 8px 2px 6px;font-size:8px}#liveDockSoundBtn{width:26px;height:26px;font-size:12px}}';
document.head.appendChild(s);
}
function top3(list) {
if (!list || !list.length) return '—';
return list.slice(0, 3).map(function (p, i) { return (i + 1) + ') ' + esc(p.name) + ' (' + (p.count || 1) + ')'; }).join(' · ');
}
function rowsHTML() {
var s = st();
var aud = (s && s.audience) || { girls: 0, boys: 0 };
var lf = META.follows[0];
return '<div class="ls-row" data-metric="likes"><span class="ls-ico">👍</span><span>أكثر 3 إعجابًا:</span><strong>' + top3(META.topLikes) + '</strong></div>' +
'<div class="ls-row" data-metric="shares"><span class="ls-ico">📤</span><span>أكثر 3 مشاركة:</span><strong>' + top3(META.topShares) + '</strong></div>' +
'<div class="ls-row" data-metric="follows"><span class="ls-ico">💖</span><span>متابعون جدد:</span><strong>' + META.follows.length + (lf ? ' — آخر: ' + esc(lf.name) : '') + '</strong></div>' +
'<div class="ls-row" data-metric="none"><span class="ls-ico">👥</span><span>سباق الجمهور:</span><strong>بنات ' + (aud.girls || 0) + ' · شباب ' + (aud.boys || 0) + '</strong></div>';
}
function makeControls() {
var w = document.createElement('div'); w.id = 'liveDockControls';
var h = document.createElement('button'); h.type = 'button'; h.id = 'liveHostDockBtn'; h.setAttribute('aria-label', 'لوحة المضيف');
h.innerHTML = '<span class="ic">🎛️</span><span>المضيف</span>';
h.addEventListener('click', function (e) {
e.stopPropagation();
var p = document.getElementById('liveBridgePanel');
if (p) { p.classList.toggle('open'); h.classList.toggle('is-open', p.classList.contains('open')); }
else if (window.showToast) window.showToast('لوحة المضيف غير محملة بعد — حدّث الصفحة', 'HOST');
});
var snd = document.createElement('button'); snd.type = 'button'; snd.id = 'liveDockSoundBtn'; snd.setAttribute('aria-label', 'المؤثرات الصوتية'); snd.title = 'المؤثرات الصوتية';
snd.textContent = '🔊';
snd.addEventListener('click', function (e) { e.stopPropagation(); var p = document.getElementById('floatingSoundBoard'); if (p) p.classList.toggle('hidden'); });
w.appendChild(h); w.appendChild(snd);
return w;
}
var controlsEl = null;
function paint() {
var bar = document.getElementById('liveDockBar');
if (!bar) { bar = document.createElement('div'); bar.id = 'liveDockBar'; document.body.appendChild(bar); }
if (!controlsEl || !document.getElementById('liveDockControls')) controlsEl = makeControls();
bar.innerHTML = rowsHTML();
bar.insertBefore(controlsEl, bar.firstChild);
}
window.renderLiveStats = function (d) {
if (d) {
if (Array.isArray(d.likes)) META.topLikes = d.likes;
if (Array.isArray(d.shares)) META.topShares = d.shares;
}
paint();
};
function refreshLB() {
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
var k = p.uniqueId || p.name;
META.follows = META.follows.filter(function (x) { return (x.uniqueId || x.name) !== k; });
META.follows.unshift(p);
});
META.follows = META.follows.slice(0, 12);
paint();
}).catch(function () {});
}
function openPopup(metric) {
var pop = document.getElementById('liveDockPopup');
if (!pop) { pop = document.createElement('div'); pop.id = 'liveDockPopup'; document.body.appendChild(pop); }
var title, list;
if (metric === 'likes') { title = '👍 أكثر 3 إعجابًا للبث'; list = META.topLikes.slice(0, 3); }
else if (metric === 'shares') { title = '📤 أكثر 3 مشاركة للبث'; list = META.topShares.slice(0, 3); }
else { title = '💖 آخر المتابعين الجدد'; list = META.follows.slice(0, 8); }
pop.innerHTML = '<h4>' + title + '</h4>';
if (!list.length) pop.innerHTML += '<div class="ldp-empty">لا توجد بيانات بعد — بانتظار تفاعل اللايف</div>';
list.forEach(function (p) {
var row = document.createElement('div'); row.className = 'ldp-row';
var av;
if (p && safeImageUrl(p.avatar)) { av = document.createElement('img'); av.src = safeImageUrl(p.avatar); av.alt = ''; av.onerror = function () { var fb = document.createElement('span'); fb.className = 'ldp-avatar-fb'; fb.textContent = (p.name || '؟').charAt(0); if (av.parentNode) av.replaceWith(fb); }; }
else { av = document.createElement('span'); av.className = 'ldp-avatar-fb'; av.textContent = (p && p.name ? p.name : '؟').charAt(0); }
var nm = document.createElement('span'); nm.className = 'ldp-name'; nm.textContent = (p && p.name) || 'مشاهد'; if (p && p.uniqueId) nm.textContent += ' @' + p.uniqueId;
row.appendChild(av); row.appendChild(nm);
if (p && p.count) { var ct = document.createElement('span'); ct.className = 'ldp-count'; ct.textContent = '×' + p.count; row.appendChild(ct); }
pop.appendChild(row);
});
pop.classList.add('open');
clearTimeout(openPopup.t); openPopup.t = setTimeout(function () { pop.classList.remove('open'); }, 8000);
}
document.addEventListener('click', function (e) {
if (!e.target || !e.target.closest) return;
var row = e.target.closest('#liveDockBar [data-metric]');
if (row) {
var m = row.getAttribute('data-metric');
if (m === 'none') { var pop = document.getElementById('liveDockPopup'); if (pop) pop.classList.remove('open'); return; }
if (m === 'follows') { refreshFollows(); openPopup('follows'); return; }
refreshLB(); openPopup(m);
return;
}
if (!e.target.closest('#liveDockPopup')) { var p2 = document.getElementById('liveDockPopup'); if (p2) p2.classList.remove('open'); }
});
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
function boot() { injectStyle(); paint(); refreshLB(); refreshFollows(); connectSSE(); setInterval(refreshLB, 15000); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
