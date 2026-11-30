/* ═══ LIVE_HOST_DOCK_V1 — زر لوحة المضيف بشكل مميز داخل شريط الإحصائيات ═══ */
(function () {
'use strict';
if (window.LIVE_HOST_DOCK_V1) return;
window.LIVE_HOST_DOCK_V1 = true;

function injectStyle() {
if (document.getElementById('hostDockStyle')) return;
var st = document.createElement('style');
st.id = 'hostDockStyle';
st.textContent =
'#liveBridgeToggle{display:none!important}' +
'#liveBridgePanel{bottom:calc(104px + env(safe-area-inset-bottom))!important;left:10px!important;z-index:1262!important}' +
'#liveHostDockBtn{pointer-events:auto!important;display:inline-flex;align-items:center;gap:4px;min-height:26px;padding:3px 10px 3px 8px;margin-inline-end:3px;border:0;border-radius:8px;background:linear-gradient(135deg,#ffd36e,#ff8a3d 55%,#ff4f9a);color:#141238;font-size:9px;font-weight:900;letter-spacing:.02em;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%);box-shadow:0 0 14px rgba(255,211,110,.45);animation:hostDockPulse 2.4s ease-in-out infinite;cursor:pointer}' +
'#liveHostDockBtn .ic{font-size:12px;line-height:1}' +
'#liveHostDockBtn.is-open{background:linear-gradient(135deg,#c8ff51,#64ecad);box-shadow:0 0 16px rgba(200,255,81,.5)}' +
'@keyframes hostDockPulse{0%,100%{filter:saturate(1)}50%{filter:saturate(1.35) brightness(1.12)}}' +
'@media (max-width:430px){#liveHostDockBtn{min-height:24px;padding:2px 8px 2px 6px;font-size:8px}#liveHostDockBtn .ic{font-size:11px}}';
document.head.appendChild(st);
}

function makeButton() {
var b = document.createElement('button');
b.type = 'button';
b.id = 'liveHostDockBtn';
b.setAttribute('aria-label', 'لوحة المضيف');
b.innerHTML = '<span class="ic">🎛️</span><span>المضيف</span>';
b.addEventListener('click', function (e) {
e.stopPropagation();
var p = document.getElementById('liveBridgePanel');
if (p) {
p.classList.toggle('open');
b.classList.toggle('is-open', p.classList.contains('open'));
} else if (window.showToast) {
window.showToast('لوحة المضيف غير محملة بعد — حدّث الصفحة', 'HOST');
}
});
return b;
}

function ensure() {
var chip = document.getElementById('liveStatsChip');
if (chip && !document.getElementById('liveHostDockBtn')) {
chip.insertBefore(makeButton(), chip.firstChild);
}
var old = document.getElementById('liveBridgeToggle');
if (old) old.style.display = 'none';
}

injectStyle();
if (window.MutationObserver) {
var mo = new MutationObserver(function () { ensure(); });
mo.observe(document.body, { childList: true, subtree: true });
} else {
setInterval(ensure, 900);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensure);
ensure();
})();
