
// ═══ LOGGER INTEGRATION ═══
window.__LOGGER_PAGE__ = 'live-bridge';

/* ═══ LIVE_GAME_BRIDGE_V1 — جسر أحداث TikTok → اللعبة (مجاني 100%，طبقة إضافية فقط) ═══ */
(function () {
'use strict';
if (window.LIVE_GAME_BRIDGE_V1) return;
window.LIVE_GAME_BRIDGE_V1 = true;

function lsGet(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
var CFG = {
  mode: lsGet('wcq_live_mode', 'confirm'),
  chatAnswers: lsGet('wcq_chat_answers', '0') === '1',
  likeStep: 500,
  confirmMs: 10000,
  maxPending: 4,
  chatCap: 10
};
var GIFT_EFFECTS = {
  rose:   { kind: 'points', amount: 5, fixedTeam: 'boys',  label: '−5 نقاط شباب', sound: 'gift-rose' },
  tiktok: { kind: 'points', amount: 5, fixedTeam: 'girls', label: '−5 نقاط بنات', sound: 'gift-tiktok' },
  donut:  { kind: 'rounds', amount: 1,  label: '+1 جولة',   sound: 'gift-donut' },
  cat:    { kind: 'rounds', amount: 1,  label: '+1 جولة',   sound: 'gift-cat' },
  corgi:  { kind: 'rounds', amount: 10, label: '+10 جولات', sound: 'gift-corgi' },
  crown:  { kind: 'rounds', amount: 10, label: '+10 جولات', sound: 'gift-crown' },
  heart:  { kind: 'shield', label: 'درع حماية', sound: 'gift-heart' },
  galaxy: { kind: 'rounds', amount: 50,  big: true, label: '+50 جولة',  sound: 'girls-wheel' },
  wheel:  { kind: 'rounds', amount: 100, big: true, label: '+100 جولة', sound: 'boys-wheel' }
};
var LETTERS = { a:0, b:1, c:2, d:0, '١':0, '٢':1, '٣':2, '٤':3, '1':0, '2':1, '3':2, '4':3, 'أ':0, 'ب':1, 'ج':2, 'د':3 };
var joins = {}, pending = [], chatAnswered = {}, chatAwards = 0;
var likeTotal = 0, likeMark = 0, statusInfo = { connected: false, accounts: [] };

function st() { return window.state || null; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]; }); }
function norm(s) { return String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627').replace(/\u0649/g, '\u064a').replace(/\s+/g, ' ').trim(); }
function gameVisible() { var g = document.getElementById('gameScreen'); return !!g && !g.classList.contains('hidden'); }
function toast(m, k) { if (window.showToast) window.showToast(m, k || 'LIVE'); }
function sound(k, v) { if (window.playSound) window.playSound(k, v == null ? 0.7 : v); }
function scores() { if (window.updateScores) window.updateScores(); }
function confetti() { if (window.fireConfetti) window.fireConfetti(); }
function balancedTeam() { var s = st(); if (!s) return 'girls'; return (Number(s.girlsRounds) || 0) <= (Number(s.boysRounds) || 0) ? 'girls' : 'boys'; }
function teamOf(p) { if (!p) return null; if (p.uniqueId && joins[p.uniqueId]) return joins[p.uniqueId]; if (p.name && joins['n:' + p.name]) return joins['n:' + p.name]; return null; }
function rememberJoin(p) { if (!p || !p.team) return; if (p.uniqueId) joins[p.uniqueId] = p.team; if (p.name) joins['n:' + p.name] = p.team; }

function applyEffect(effect, team, senderName) {
  var s = st(); if (!s || !gameVisible()) return false;
  try {
    if (effect.kind === 'points') {
      var target = effect.fixedTeam || team; if (!target) return false;
      if (window.subtractPoint) window.subtractPoint(target, true, effect.amount);
      toast(effect.label + ' — هدية ' + (senderName || ''), 'GIFT LIVE'); sound(effect.sound, 0.7); return true;
    }
    if (effect.kind === 'rounds') {
      var t = team || balancedTeam();
      if (t === 'girls') s.girlsRounds += effect.amount; else s.boysRounds += effect.amount;
      scores(); confetti();
      toast(effect.label + ' لفريق ' + (t === 'girls' ? 'البنات' : 'الشباب') + ' — ' + (senderName || ''), 'GIFT LIVE');
      sound(effect.sound, 0.7); return true;
    }
    if (effect.kind === 'shield') {
      var sh = team || balancedTeam();
      if (sh === 'girls') s.shieldGirls = true; else s.shieldBoys = true;
      scores();
      toast('درع حماية لفريق ' + (sh === 'girls' ? 'البنات' : 'الشباب') + ' — ' + (senderName || ''), 'SHIELD LIVE');
      sound('gift-heart', 0.7); return true;
    }
  } catch (e) {}
  return false;
}

/* ── طابور التأكيد ── */
function pendHost() { var h = document.getElementById('liveBridgePending'); if (!h) { h = document.createElement('div'); h.id = 'liveBridgePending'; document.body.appendChild(h); } return h; }
function drop(item) { var i = pending.indexOf(item); if (i >= 0) pending.splice(i, 1); if (item.timer) clearTimeout(item.timer); renderPending(); }
function renderPending() {
  var host = pendHost(); host.innerHTML = '';
  pending.forEach(function (item) {
    var card = document.createElement('div'); card.className = 'lb-card';
    card.innerHTML = '<b>' + esc(item.effect.label) + '</b><span>🎁 ' + esc(item.p && item.p.name ? item.p.name : 'مشاهد') + '</span>' +
      (item.effect.fixedTeam ? '' : '<button type="button" class="lb-t-girls">بنات</button><button type="button" class="lb-t-boys">شباب</button>') +
      '<button type="button" class="lb-ok">✓</button><button type="button" class="lb-no">✕</button>';
    var tg = card.querySelector('.lb-t-girls'), tb = card.querySelector('.lb-t-boys');
    if (tg) tg.addEventListener('click', function () { item.team = 'girls'; card.classList.add('lb-picked'); });
    if (tb) tb.addEventListener('click', function () { item.team = 'boys'; card.classList.add('lb-picked'); });
    card.querySelector('.lb-ok').addEventListener('click', function () { drop(item); applyEffect(item.effect, item.team, item.p && item.p.name); });
    card.querySelector('.lb-no').addEventListener('click', function () { drop(item); });
    host.appendChild(card);
  });
}
function enqueue(effect, p) {
  if (CFG.mode === 'off' || pending.length >= CFG.maxPending) return;
  var item = { effect: effect, p: p, team: teamOf(p) };
  pending.push(item); renderPending();
  item.timer = setTimeout(function () {
    drop(item);
    if (CFG.mode === 'auto') applyEffect(effect, item.team, p && p.name);
  }, CFG.confirmMs);
}

/* ── معالجات الأحداث ── */
function onGift(p) {
  if (window.__Logger) window.__Logger.info('tiktok', `هدية TikTok: ${p?.gift}`, { gift: p?.gift, sender: p?.name });
  var effect = GIFT_EFFECTS[norm(p.gift || p.giftKey || '')];
  if (!effect || CFG.mode === 'off') return;
  var team = teamOf(p);
  if (CFG.mode === 'auto' && !effect.big && (team || effect.fixedTeam)) { applyEffect(effect, team, p.name); return; }
  enqueue(effect, p);
}
function onChat(p) {
  if (window.__Logger) window.__Logger.info('tiktok', 'رسالة شات', { sender: p?.name, comment: p?.comment });
  if (!CFG.chatAnswers) return;
  var s = st(); if (!s || !gameVisible() || s.isRevealed) return;
  var q = s.questions && s.questions[s.currentIndex]; if (!q) return;
  var id = p.uniqueId || p.name || ''; if (!id) return;
  var set = chatAnswered[s.currentIndex] || (chatAnswered[s.currentIndex] = {});
  if (set[id]) return;
  var c = norm(p.comment); if (!c) return;
  var idx = null;
  if (Array.isArray(q.options) && q.options.length === 4 && LETTERS.hasOwnProperty(c)) idx = LETTERS[c];
  if (idx === null && q.answer && c === norm(q.answer)) idx = Number(q.correctIndex) || 0;
  if (idx === null) return;
  set[id] = 1;
  if (idx !== (Number(q.correctIndex) || 0)) return;
  if (chatAwards >= CFG.chatCap) return;
  var team = teamOf(p);
  if (!team) { toast('إجابة صحيحة من ' + (p.name || '') + ' — يكتب «انضم بنات/شباب» ليُحتسب', 'CHAT'); return; }
  chatAwards += 1;
  if (window.applyPoint) window.applyPoint(team, 1);
  toast('✔ إجابة صحيحة من ' + (p.name || '') + ' → ' + (team === 'girls' ? 'البنات' : 'الشباب'), 'CHAT ANSWER');
  sound('correct', 0.5);
}
function onLike(p) {
  if (window.__Logger) window.__Logger.info('tiktok', 'إعجاب', { count: p?.count });
  likeTotal += Number(p.count) || 1;
  if (likeTotal - likeMark >= CFG.likeStep) {
    likeMark = Math.floor(likeTotal / CFG.likeStep) * CFG.likeStep;
    confetti(); toast('🔥 ' + likeTotal + ' إعجاب — الجمهور يشعل اللايف!', 'LIKES'); sound('cheer', 0.5);
  }
}
function onStatus(d) { 
  statusInfo = d || statusInfo; 
  if (window.__Logger) window.__Logger.info('tiktok', 'حالة TikTok', { connected: d?.connected });
  renderPanelStatus(); 
}

/* ── اللوحة ── */
function panel() { var p = document.getElementById('liveBridgePanel'); if (!p) { p = document.createElement('div'); p.id = 'liveBridgePanel'; document.body.appendChild(p); } return p; }
function renderPanelStatus() {
  var el = document.getElementById('lbStatus'); if (!el) return;
  var names = (statusInfo.accounts || []).map(function (a) { return a.username + (a.connected ? '✅' : '⏳'); }).join(' · ');
  el.textContent = (statusInfo.connected ? 'متصل: ' : 'غير متصل: ') + (names || 'لا حسابات');
}
function renderPanel() {
  var p = panel();
  p.innerHTML =
    '<h4>🎛️ جسر اللايف</h4>' +
    '<div class="lb-row"><span>وضع الهدايا</span><select id="lbMode"><option value="confirm">تأكيد</option><option value="auto">تلقائي</option><option value="off">إيقاف</option></select></div>' +
    '<div class="lb-row"><span>إجابات الشات</span><button type="button" id="lbChat">' + (CFG.chatAnswers ? 'مفعلة ✅' : 'مغلقة ⛔') + '</button></div>' +
    '<div class="lb-row"><button type="button" id="lbConnect">🔗 ربط حساب</button><button type="button" id="lbDiag">🩺 تشخيص</button></div>' +
    '<div class="lb-status" id="lbStatus"></div>';
  p.querySelector('#lbMode').value = CFG.mode;
  p.querySelector('#lbMode').addEventListener('change', function (e) { CFG.mode = e.target.value; lsSet('wcq_live_mode', CFG.mode); toast('وضع الهدايا: ' + CFG.mode, 'LIVE'); });
  p.querySelector('#lbChat').addEventListener('click', function (e) { CFG.chatAnswers = !CFG.chatAnswers; lsSet('wcq_chat_answers', CFG.chatAnswers ? '1' : '0'); e.target.textContent = CFG.chatAnswers ? 'مفعلة ✅' : 'مغلقة ⛔'; });
  p.querySelector('#lbConnect').addEventListener('click', function () {
    var u = String(prompt('اسم حساب TikTok للبث (بدون @):') || '').trim().replace(/^@/, '');
    if (!u) return;
    fetch('/live/connect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { toast(d && d.ok ? '✅ تم ربط ' + d.username : '❌ فشل الربط', 'LIVE'); if (d && d.status) onStatus(d.status); })
      .catch(function () { toast('❌ تعذر الربط', 'LIVE'); });
  });
  p.querySelector('#lbDiag').addEventListener('click', function () { window.open('/live/diagnostics', '_blank'); });
  renderPanelStatus();
}
function injectUI() {
  if (document.getElementById('liveBridgeToggle')) return;
  var style = document.createElement('style');
  style.textContent = '#liveBridgePending{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom));z-index:1265;display:flex;flex-direction:column;gap:6px;width:min(92vw,340px);pointer-events:none}' +
    '.lb-card{pointer-events:auto;display:flex;align-items:center;gap:6px;padding:8px 10px;border:1px solid rgba(255,211,110,.5);border-radius:12px;background:rgba(8,10,24,.95);backdrop-filter:blur(10px);color:#fff;font-size:11px;font-weight:800;box-shadow:0 10px 26px rgba(0,0,0,.45)}' +
    '.lb-card b{color:#ffd36e}.lb-card span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#cbd0f0}' +
    '.lb-card button{min-height:28px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:10px;font-weight:900;cursor:pointer}' +
    '.lb-t-girls{border-color:rgba(255,79,154,.6)!important;background:rgba(255,79,154,.18)!important;color:#ff9bc5!important}' +
    '.lb-t-boys{border-color:rgba(53,230,247,.6)!important;background:rgba(53,230,247,.18)!important;color:#8ff5ff!important}' +
    '.lb-ok{border-color:rgba(100,236,173,.6)!important;background:rgba(100,236,173,.16)!important;color:#d8ffeb!important}' +
    '.lb-no{border-color:rgba(255,109,136,.6)!important;background:rgba(255,109,136,.14)!important;color:#ffdce2!important}' +
    '#liveBridgeToggle{position:fixed;left:14px;bottom:calc(60px + env(safe-area-inset-bottom));z-index:1261;width:46px;height:46px;border-radius:50%;border:1px solid rgba(200,255,81,.5);background:rgba(8,10,24,.9);color:#c8ff51;font-size:19px;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.4)}' +
    '#liveBridgePanel{position:fixed;left:14px;bottom:calc(112px + env(safe-area-inset-bottom));z-index:1260;width:min(86vw,260px);padding:10px;border:1px solid rgba(200,255,81,.4);border-radius:14px;background:rgba(8,10,24,.96);backdrop-filter:blur(12px);display:none;color:#fff}' +
    '#liveBridgePanel.open{display:block}#liveBridgePanel h4{margin:0 0 8px;color:#c8ff51;font-size:12px}' +
    '.lb-row{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;font-size:10px;font-weight:800}' +
    '.lb-row select,.lb-row button{min-height:28px;padding:3px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:10px;font-weight:800;cursor:pointer}' +
    '.lb-status{color:#98a2c6;font-size:9px;line-height:1.5}';
  document.head.appendChild(style);
  var btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'liveBridgeToggle'; btn.textContent = '🎛️';
  btn.addEventListener('click', function () { panel().classList.toggle('open'); });
  document.body.appendChild(btn);
  renderPanel();
}

/* ── SSE ── */
function connect() {
  if (!window.EventSource) return;
  var es = new EventSource('/live/events');
  es.onmessage = function (ev) {
    var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    var p = m.payload || {};
    try {
      if (m.type === 'gift') onGift(p);
      else if (m.type === 'chat') onChat(p);
      else if (m.type === 'like') onLike(p);
      else if (m.type === 'audience-join') rememberJoin(p);
      else if (m.type === 'hello' || m.type === 'status') onStatus(p);
    } catch (e) {}
  };
}

/* ── تصفير إجابات الشات مع كل سؤال ── */
var _rq = window.renderQuestion;
if (typeof _rq === 'function') {
  window.renderQuestion = function () { chatAnswered = {}; chatAwards = 0; return _rq.apply(this, arguments); };
}

/* ── محاكاة للاختبار بدون تيك توك: ?livesim=1 ── */
function dispatch(type, payload) {
  var p = payload || {};
  if (type === 'gift') onGift(p); else if (type === 'chat') onChat(p);
  else if (type === 'like') onLike(p); else if (type === 'audience-join') rememberJoin(p);
  else if (type === 'status') onStatus(p);
}
window.LiveBridge = {
  config: CFG,
  setMode: function (m) { CFG.mode = m; lsSet('wcq_live_mode', m); },
  simulate: dispatch,
  status: function () { return statusInfo; }
};
if (location.search.indexOf('livesim=1') >= 0) window.LiveBridgeSim = dispatch;

function boot() {
  injectUI();
  connect();
  try {
    fetch('/live/audience').then(function (r) { return r.json(); }).then(function (d) { (d && d.joins || []).forEach(rememberJoin); });
    fetch('/live/status').then(function (r) { return r.json(); }).then(onStatus).catch(function () {});
  } catch (e) {}
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
