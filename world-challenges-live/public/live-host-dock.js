/* ═══ LIVE_HOST_DOCK_V2 — زر المضيف + زر المؤثرات داخل شريط الإحصائيات جنبًا إلى جنب ═══ */
(function () {
'use strict';
if (window.LIVE_HOST_DOCK_V2) return;
window.LIVE_HOST_DOCK_V2 = true;

function injectStyle() {
if (document.getElementById('hostDockStyleV2')) return;
var st = document.createElement('style');
st.id = 'hostDockStyleV2';
st.textContent =
'#liveBridgeToggle{display:none!important}' +
'body #liveStatsChip{flex-wrap:nowrap!important;justify-content:flex-start!important;gap:8px!important;max-height:46px!important;overflow:hidden!important;padding-inline:10px!important;align-items:center!important}' +
'body #liveStatsChip .ls-row{flex:0 1 auto;min-width:0;max-width:30vw!important}' +
'body #liveStatsChip .ls-row strong{max-width:16vw!important}' +
'#liveDockControls{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto}' +
'#liveHostDockBtn{pointer-events:auto!important;display:inline-flex;align-items:center;gap:4px;min-height:26px;padding:3px 10px 3px 8px;border:0;border-radius:8px;background:linear-gradient(135deg,#ffd36e,#ff8a3d 55%,#ff4f9a);color:#141238;font-size:9px;font-weight:900;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%);box-shadow:0 0 14px rgba(255,211,110,.45);cursor:pointer}' +
'#liveHostDockBtn .ic{font-size:12px;line-height:1}' +
'#liveHostDockBtn.is-open{background:linear-gradient(135deg,#c8ff51,#64ecad);box-shadow:0 0 16px rgba(200,255,81,.5)}' +
'#liveDockSoundBtn{pointer-events:auto!important;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;border:1px solid rgba(53,230,247,.55);background:rgba(53,230,247,.16);color:#9ef2ff;font-size:14px;line-height:1;cursor:pointer;box-shadow:0 0 12px rgba(53,230,247,.3)}' +
'#liveDockSoundBtn:active{transform:scale(.92)}' +
'#floatingSoundBtn{display:none!important}' +
'#floatingSoundBoard{left:50%!important;right:auto!important;transform:translateX(-50%)!important;bottom:calc(70px + env(safe-area-inset-bottom))!important}' +
'#liveBridgePanel{bottom:calc(96px + env(safe-area-inset-bottom))!important;left:10px!important;z-index:1262!important}' +
'@media (max-width:430px){body #liveStatsChip .ls-row{max-width:26vw!important}body #liveStatsChip .ls-row strong{max-width:13vw!important}#liveHostDockBtn{min-height:24px;padding:2px 8px 2px 6px;font-size:8px}#liveDockSoundBtn{width:26px;height:26px;font-size:12px}}';
document.head.appendChild(st);
}

function toggleBridgePanel(btn) {
var p = document.getElementById('liveBridgePanel');
if (p) { p.classList.toggle('open'); btn.classList.toggle('is-open', p.classList.contains('open')); }
else if (window.showToast) window.showToast('لوحة المضيف غير محملة بعد — حدّث الصفحة', 'HOST');
}
function toggleSoundBoard() {
var p = document.getElementById('floatingSoundBoard');
if (p) p.classList.toggle('hidden');
}
function makeControls() {
var wrap = document.createElement('div');
wrap.id = 'liveDockControls';
var host = document.createElement('button');
host.type = 'button';
host.id = 'liveHostDockBtn';
host.setAttribute('aria-label', 'لوحة المضيف');
host.innerHTML = '<span class="ic">🎛️</span><span>المضيف</span>';
host.addEventListener('click', function (e) { e.stopPropagation(); toggleBridgePanel(host); });
var snd = document.createElement('button');
snd.type = 'button';
snd.id = 'liveDockSoundBtn';
snd.setAttribute('aria-label', 'المؤثرات الصوتية');
snd.title = 'المؤثرات الصوتية';
snd.textContent = '🔊';
snd.addEventListener('click', function (e) { e.stopPropagation(); toggleSoundBoard(); });
wrap.appendChild(host);
wrap.appendChild(snd);
return wrap;
}
function ensure() {
var chip = document.getElementById('liveStatsChip');
if (!chip) return;
if (!document.getElementById('liveDockControls')) chip.insertBefore(makeControls(), chip.firstChild);
var strays = document.querySelectorAll('#liveHostDockBtn');
for (var i = 0; i < strays.length; i++) {
if (!strays[i].closest('#liveDockControls')) strays[i].remove();
}
var oldToggle = document.getElementById('liveBridgeToggle');
if (oldToggle) oldToggle.style.display = 'none';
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
