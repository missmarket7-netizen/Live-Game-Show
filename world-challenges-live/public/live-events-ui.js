/* ═══ LIVE_EVENTS_UI_V4 — الشريط: أكثر 3 إعجابًا/مشاركة + صف المتابعين ولوحاتهم ═══ */
(function () {
'use strict';
if (window.LIVE_EVENTS_UI_V4) return;
window.LIVE_EVENTS_UI_V4 = true;
function esc(s) {
return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
return { '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c];
});
}
function safeImageUrl(raw) {
try {
var url = new URL(String(raw || '').trim(), window.location.origin);
return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
} catch (e) { return ''; }
}
function st() { return window.state || null; }
var META = { topLikes: [], topShares: [], recentLikes: [], recentShares: [], follows: [] };
window.__LIVE_META = META;
function mergeMeta(d) {
if (!d) return;
if (Array.isArray(d.likes)) META.topLikes = d.likes;
if (Array.isArray(d.shares)) META.topShares = d.shares;
if (Array.isArray(d.recentLikes)) META.recentLikes = d.recentLikes;
if (Array.isArray(d.recentShares)) META.recentShares = d.recentShares;
}
function recordFollow(p) {
if (!p || (!p.name && !p.uniqueId)) return;
var key = p.uniqueId || p.name;
META.follows = META.follows.filter(function (x) { return (x.uniqueId || x.name) !== key; });
META.follows.unshift({ name: p.name || 'متابع', uniqueId: p.uniqueId || '', avatar: p.avatar || '' });
META.follows = META.follows.slice(0, 12);
}
function top3text(list) {
if (!list || !list.length) return '—';
return list.slice(0, 3).map(function (p, i) { return (i + 1) + ') ' + esc(p.name) + ' (' + (p.count || 1) + ')'; }).join(' · ');
}
function injectStyle() {
if (document.getElementById('liveTop3Style')) return;
var s = document.createElement('style');
s.id = 'liveTop3Style';
s.textContent = '#liveStatsChip{max-height:none!important;white-space:normal!important;flex-wrap:wrap!important;justify-content:center!important;row-gap:2px!important;padding-bottom:calc(6px + env(safe-area-inset-bottom))!important}' +
'#liveStatsChip .ls-row{max-width:100%!important;width:auto!important}' +
'#liveStatsChip strong{max-width:68vw!important}' +
'body:has(#liveStatsChip) .screen,body:has(#liveStatsChip) .app-shell{padding-bottom:calc(88px + env(safe-area-inset-bottom))!important}' +
'body:has(#liveStatsChip) .floating-sound-controls{bottom:calc(88px + env(safe-area-inset-bottom))!important}';
document.head.appendChild(s);
}
function chipHTML() {
var s = st();
var aud = (s && s.audience) || { girls: 0, boys: 0 };
var lastFollow = META.follows[0];
return '<div class="ls-row" data-metric="likes"><span class="ls-ico">👍</span><span>أكثر 3 إعجابًا:</span><strong>' + top3text(META.topLikes) + '</strong></div>' +
'<div class="ls-row" data-metric="shares"><span class="ls-ico">📤</span><span>أكثر 3 مشاركة:</span><strong>' + top3text(META.topShares) + '</strong></div>' +
'<div class="ls-row" data-metric="follows"><span class="ls-ico">💖</span><span>متابعون جدد:</span><strong>' + META.follows.length + (lastFollow ? ' — آخر: ' + esc(lastFollow.name) : '') + '</strong></div>' +
'<div class="ls-row" data-metric="none"><span class="ls-ico">👥</span><span>سباق الجمهور:</span><strong>بنات ' + (aud.girls || 0) + ' · شباب ' + (aud.boys || 0) + '</strong></div>';
}
function renderChip() {
injectStyle();
var chip = document.getElementById('liveStatsChip');
if (!chip) { chip = document.createElement('div'); chip.id = 'liveStatsChip'; document.body.appendChild(chip); }
chip.classList.remove('hidden');
chip.innerHTML = chipHTML();
}
window.renderLiveStats = function (statsJson) { mergeMeta(statsJson); renderChip(); };
function avatarNode(p) {
if (p && p.avatar) {
var av = document.createElement('img');
    var avatarUrl = safeImageUrl(p.avatar);
    if (!avatarUrl) return avatarNode({ name: p.name });
    av.src = avatarUrl; av.alt = '';
av.onerror = function () {
var fb = document.createElement('span');
fb.className = 'ltp-avatar-fb';
fb.textContent = (p.name || '؟').charAt(0);
if (av.parentNode) av.replaceWith(fb);
};
return av;
}
var sp = document.createElement('span');
sp.className = 'ltp-avatar-fb';
sp.textContent = (p && p.name ? p.name : '؟').charAt(0);
return sp;
}
function openPopup(metric) {
var pop = document.getElementById('liveTopPopup');
if (!pop) { pop = document.createElement('div'); pop.id = 'liveTopPopup'; document.body.appendChild(pop); }
var title, list;
if (metric === 'likes') { title = '👍 أكثر 3 إعجابًا للبث'; list = META.topLikes.slice(0, 3); }
else if (metric === 'shares') { title = '📤 أكثر 3 مشاركة للبث'; list = META.topShares.slice(0, 3); }
else { title = '💖 آخر المتابعين الجدد'; list = META.follows.slice(0, 8); }
pop.innerHTML = '<h4>' + title + '</h4>';
if (!list.length) pop.innerHTML += '<div class="ltp-empty">لا توجد بيانات بعد — بانتظار تفاعل اللايف</div>';
list.forEach(function (p) {
var row = document.createElement('div');
row.className = 'ltp-row';
row.appendChild(avatarNode(p));
var nm = document.createElement('span');
nm.className = 'ltp-name';
nm.textContent = (p && p.name) || 'مشاهد';
if (p && p.uniqueId) nm.textContent += ' @' + p.uniqueId;
row.appendChild(nm);
if (p && p.count) {
var ct = document.createElement('span');
ct.className = 'ltp-count';
ct.textContent = '×' + p.count;
row.appendChild(ct);
}
pop.appendChild(row);
});
pop.classList.add('open');
clearTimeout(openPopup.t);
openPopup.t = setTimeout(closePopup, 8000);
}
function closePopup() {
var pop = document.getElementById('liveTopPopup');
if (pop) pop.classList.remove('open');
}
document.addEventListener('click', function (e) {
if (!e.target || !e.target.closest) return;
var chipRow = e.target.closest('#liveStatsChip [data-metric]');
if (chipRow) {
var metric = chipRow.getAttribute('data-metric');
if (metric === 'none') { closePopup(); return; }
if (metric === 'follows') {
fetch('/live/recent-follows').then(function (r) { return r.json(); }).then(function (d) {
(d && d.follows || []).forEach(recordFollow);
renderChip(); openPopup('follows');
}).catch(function () { openPopup('follows'); });
return;
}
fetch('/live/leaderboard').then(function (r) { return r.json(); }).then(function (d) {
mergeMeta(d); renderChip(); openPopup(metric);
}).catch(function () { openPopup(metric); });
return;
}
if (!e.target.closest('#liveTopPopup')) closePopup();
});
function centerWelcome(o) {
var host = document.getElementById('liveCenterStage');
if (!host) { host = document.createElement('div'); host.id = 'liveCenterStage'; host.className = 'live-center-stage'; document.body.appendChild(host); }
var card = document.createElement('div');
card.className = 'live-center-card ' + (o.cls || '');
card.innerHTML =
'<div class="lc-emoji">' + o.emoji + '</div>' +
'<div class="lc-title">' + o.title + '</div>' +
'<div class="lc-name">' + esc(o.name) + '</div>' +
(o.sub ? '<div class="lc-sub">' + esc(o.sub) + '</div>' : '') +
'<span class="lc-ring"></span>';
host.appendChild(card);
while (host.children.length > 2) host.removeChild(host.firstChild);
setTimeout(function () { card.classList.add('out'); }, 3800);
setTimeout(function () { if (card.parentNode) card.parentNode.removeChild(card); }, 4600);
}
window.showFollowWelcome = function (name, avatar, uniqueId) {
recordFollow({ name: name, avatar: avatar, uniqueId: uniqueId });
renderChip();
centerWelcome({ emoji: '💖', title: 'انضم للعائلة', name: name, sub: uniqueId ? '@' + uniqueId : '', cls: 'ev-follow' });
};
window.communityBurst = function (name, avatar, uniqueId, gift, count) {
centerWelcome({ emoji: '💞', title: 'انضم لمجتمعك الخاص', name: name, sub: (gift || '') + (count > 1 ? ' ×' + count : ''), cls: 'ev-community' });
try { if (typeof window.confettiDirect === 'function') window.confettiDirect(); } catch (e) {}
};
function pulse(el) { el.classList.remove('ax-pulse'); void el.offsetWidth; el.classList.add('ax-pulse'); }
function addAudience(team) {
var s = st();
if (!s) return;
if (!s.audience) s.audience = { girls: 0, boys: 0 };
s.audience[team] = (s.audience[team] || 0) + 1;
['audienceGirls', 'axAudienceGirls', 'teamAudienceGirls', 'audGirls'].forEach(function (id) {
if (team !== 'girls') return;
var el = document.getElementById(id);
if (el) { el.textContent = s.audience.girls; pulse(el); }
});
['audienceBoys', 'axAudienceBoys', 'teamAudienceBoys', 'audBoys'].forEach(function (id) {
if (team !== 'boys') return;
var el = document.getElementById(id);
if (el) { el.textContent = s.audience.boys; pulse(el); }
});
renderChip();
}
window.addAudienceParticipant = window.addAudienceParticipant || addAudience;
function toast(html, cls) {
var host = document.getElementById('liveEventsStack');
if (!host) { host = document.createElement('div'); host.id = 'liveEventsStack'; host.className = 'live-ev-stack'; document.body.appendChild(host); }
var card = document.createElement('div');
card.className = 'live-ev-card' + (cls ? ' ' + cls : '');
card.innerHTML = html;
host.appendChild(card);
while (host.children.length > 4) host.removeChild(host.firstChild);
setTimeout(function () { card.classList.add('out'); }, 3200);
setTimeout(function () { if (card.parentNode) card.parentNode.removeChild(card); }, 3800);
}
function mergeRecentClient(arr, p) {
if (!p) return arr;
var key = p.uniqueId || p.name;
var out = arr.filter(function (x) { return (x.uniqueId || x.name) !== key; });
out.unshift(p);
return out.slice(0, 12);
}
function connect() {
if (!window.EventSource) return;
var es = new EventSource('/live/events');
es.onmessage = function (ev) {
var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
var p = m.payload || {};
if (m.type === 'leaderboard-update') { mergeMeta(p); renderChip(); }
else if (m.type === 'like') { META.recentLikes = mergeRecentClient(META.recentLikes, p); renderChip(); }
else if (m.type === 'share') { META.recentShares = mergeRecentClient(META.recentShares, p); renderChip(); }
else if (m.type === 'follow') { recordFollow(p); renderChip(); }
else if (m.type === 'gift') { toast('🎁 <strong>' + esc(p.name) + '</strong> أرسل <b>' + esc(p.gift) + '</b>' + (p.count > 1 ? ' ×' + p.count : ''), 'ev-gold'); }
else if (m.type === 'audience-join') { addAudience(p.team); toast((p.team === 'girls' ? '👧' : '👦') + ' <strong>' + esc(p.name) + '</strong> مع فريق ' + (p.team === 'girls' ? 'البنات' : 'الشباب'), p.team === 'girls' ? 'ev-girls' : 'ev-boys'); }
};
es.onerror = function () { es.close(); setTimeout(connect, 6000); };
}
function boot() {
injectStyle();
renderChip();
fetch('/live/leaderboard').then(function (r) { return r.json(); }).then(function (d) { mergeMeta(d); renderChip(); }).catch(function () {});
fetch('/live/recent-follows').then(function (r) { return r.json(); }).then(function (d) { (d && d.follows || []).forEach(recordFollow); renderChip(); }).catch(function () {});
connect();
}
window.LiveTop3 = { meta: META, render: renderChip, popup: openPopup };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})();
