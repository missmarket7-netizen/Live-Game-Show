/* AUDIENCE_RACE_V1 — عجلة مواجهة مزدوجة، مستقلة عن الأسئلة والهدايا */
(function () {
  'use strict';
  var KEY = 'world-challenges-audience-race-v1';
  var MAX = 30;
  var MIN = 5;
  var busy = false;
  var raceTimer = null;
  var raceDuration = 20;
  var raceSeconds = 20;
  var raceTimerRunning = false;
  var pending = { girls: [], boys: [] };

  function $(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function clean(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }
  function norm(value) { return clean(value).toLocaleLowerCase('ar'); }
  function randomIndex(length) {
    if (length < 2) return 0;
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1); window.crypto.getRandomValues(a); return a[0] % length;
    }
    return Math.floor(Math.random() * length);
  }
  function baseState() {
    return {
      girls: { all: [], available: [], picked: [] },
      boys: { all: [], available: [], picked: [] },
      matches: [],
      score: { girls: 0, boys: 0 },
      scoreLog: [],
      identities: {},
      last: null
    };
  }
  var data = baseState();
  try { data = Object.assign(baseState(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  ['girls', 'boys'].forEach(function (team) {
    data[team] = data[team] || { all: [], available: [], picked: [] };
    data[team].all = Array.isArray(data[team].all) ? data[team].all : [];
    data[team].picked = Array.isArray(data[team].picked) ? data[team].picked : [];
    data[team].available = Array.isArray(data[team].available) ? data[team].available : data[team].all.slice();
  });
  data.matches = Array.isArray(data.matches) ? data.matches : [];
  data.score = data.score || { girls: 0, boys: 0 };
  data.score.girls = Number(data.score.girls) || 0; data.score.boys = Number(data.score.boys) || 0;
  data.scoreLog = Array.isArray(data.scoreLog) ? data.scoreLog : [];
  data.identities = data.identities && typeof data.identities === 'object' ? data.identities : {};
  var activeComments = null;

  function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
  function toast(message) { if (typeof window.showToast === 'function') window.showToast(message, 'AUDIENCE RACE'); }
  function teamLabel(team) { return team === 'girls' ? 'البنات' : 'الشباب'; }
  function getAvailable(team) { return data[team].available.filter(function (n) { return data[team].all.some(function (a) { return norm(a) === norm(n); }); }); }
  function setStatus(text) { var el = $('audienceRaceStatus'); if (el) el.textContent = text; }

  function overlay() {
    var old = $('audienceRaceOverlay');
    if (old) return old;
    var el = document.createElement('div');
    el.id = 'audienceRaceOverlay'; el.className = 'audience-race-overlay hidden';
    el.innerHTML = '<div class="audience-race-card" dir="rtl">' +
      '<div class="audience-race-head"><div><span class="audience-race-kicker">AUDIENCE SHOWDOWN</span><h2>سباق الجمهور</h2><p>اختيار مواجهة مباشرة من الفريقين</p></div><div class="audience-sponsor" role="group" aria-label="شركاء البرنامج"><img src="/images/brand-qaddaha-app.png" alt=""><span>الشريك الترفيهي<br><b>قدها؟</b></span><img src="/images/mytwinlogo.png" alt=""><span>الشريك الرقمي<br><b>My Twin</b></span></div><button id="audienceRaceClose" class="audience-race-close" type="button">×</button></div>' +
      '<div class="audience-race-layout"><aside class="audience-roster girls-roster"><h3>فريق البنات <b id="audienceGirlsCount">0</b></h3><div class="audience-add"><input id="audienceGirlsInput" maxlength="32" placeholder="اسم المشاهدة"><button id="audienceGirlsAdd" type="button">إضافة</button></div><div id="audienceGirlsList" class="audience-list"></div><div class="audience-roster-foot"><span>متاح <b id="audienceGirlsAvailable">0</b></span><span>اختير <b id="audienceGirlsPicked">0</b></span></div><button id="audienceGirlsReset" class="audience-reset" type="button">إعادة دورة البنات</button></aside>' +
      '<main class="audience-wheel-main"><div class="audience-scoreboard"><div class="audience-score-team audience-score-girls"><small>نقاط البنات</small><b id="audienceScoreGirls">0</b></div><span>VS</span><div class="audience-score-team audience-score-boys"><small>نقاط الشباب</small><b id="audienceScoreBoys">0</b></div><button id="audienceScoreReset" class="audience-score-reset" type="button">تصفير السجل</button></div><div class="audience-wheel-stage"><div class="audience-wheel-glow"></div><div class="audience-wheel-pointer">▼</div><div class="audience-wheel-column audience-wheel-outer"><div class="audience-column-head"><span>01</span><b>الشباب</b><small>مسار الاختيار</small></div><div id="audienceOuterWheel" class="audience-wheel"></div></div><div class="audience-wheel-center"><span>VS</span><i></i></div><div class="audience-wheel-column audience-wheel-inner"><div class="audience-column-head"><span>02</span><b>البنات</b><small>مسار الاختيار</small></div><div id="audienceInnerWheel" class="audience-wheel"></div></div></div><div class="audience-timer-panel"><div class="audience-timer-options"><button type="button" data-audience-seconds="15">15 ثانية</button><button type="button" data-audience-seconds="20" class="is-active">20 ثانية</button></div><div class="audience-timer-readout"><span id="audienceTimerValue">20</span><small>ثانية</small></div><button id="audienceTimerStart" class="audience-timer-start" type="button">▶ تشغيل المؤقت</button></div><button id="audienceSpin" class="audience-spin" type="button"><span>ابدأ الاختيار</span><small>تدوير المواجهة</small></button><div id="audienceResult" class="audience-result hidden"></div><section class="audience-comments-card" aria-live="polite"><div><b>تعليقات المنافسة</b><small id="audienceCommentsStatus">تظهر تعليقات المنافسين المختارين فقط</small></div><div id="audienceCommentsList" class="audience-comments-list"><em>بانتظار اختيار المنافسين</em></div><div id="audienceScoreHistory" class="audience-score-history"></div></section><p id="audienceRaceStatus" class="audience-race-status">أضف 5 أسماء على الأقل لكل فريق للبدء</p></main>' +
      '<aside class="audience-roster boys-roster"><h3>فريق الشباب <b id="audienceBoysCount">0</b></h3><div class="audience-add"><input id="audienceBoysInput" maxlength="32" placeholder="اسم المشاهد"><button id="audienceBoysAdd" type="button">إضافة</button></div><div id="audienceBoysList" class="audience-list"></div><div class="audience-roster-foot"><span>متاح <b id="audienceBoysAvailable">0</b></span><span>اختير <b id="audienceBoysPicked">0</b></span></div><button id="audienceBoysReset" class="audience-reset" type="button">إعادة دورة الشباب</button></aside></div>' +
      '<div class="audience-race-footer"><span>التعليقات والهدايا والإضافة اليدوية تعمل معًا ضمن عروض SoulSync</span><button id="audienceRaceResetAll" type="button">إعادة الفريقين</button></div></div>';
    document.body.appendChild(el);
    bind(); return el;
  }
  function bind() {
    $('audienceRaceClose').onclick = close;
    $('audienceSpin').onclick = spin;
    document.querySelectorAll('[data-audience-seconds]').forEach(function (button) { button.onclick = function () { selectTimer(Number(button.dataset.audienceSeconds)); }; });
    $('audienceTimerStart').onclick = startTimer;
    renderScoreboard();
    $('audienceScoreReset').onclick = resetScore;
    $('audienceGirlsAdd').onclick = function () { add('girls'); };
    $('audienceBoysAdd').onclick = function () { add('boys'); };
    $('audienceGirlsInput').onkeydown = function (e) { if (e.key === 'Enter') add('girls'); };
    $('audienceBoysInput').onkeydown = function (e) { if (e.key === 'Enter') add('boys'); };
    $('audienceGirlsReset').onclick = function () { resetTeam('girls'); };
    $('audienceBoysReset').onclick = function () { resetTeam('boys'); };
    $('audienceRaceResetAll').onclick = resetAll;
  }
  function selectTimer(seconds) {
    if (raceTimerRunning || busy) return;
    raceDuration = seconds === 15 ? 15 : 20;
    raceSeconds = raceDuration;
    document.querySelectorAll('[data-audience-seconds]').forEach(function (button) { button.classList.toggle('is-active', Number(button.dataset.audienceSeconds) === raceSeconds); });
    updateTimerReadout();
  }
  function updateTimerReadout() { var el = $('audienceTimerValue'); if (el) el.textContent = raceSeconds; }
  function stopTimer() {
    if (raceTimer) window.clearInterval(raceTimer);
    raceTimer = null; raceTimerRunning = false;
    var button = $('audienceTimerStart'); if (button) { button.disabled = false; button.textContent = '▶ تشغيل المؤقت'; }
    var value = $('audienceTimerValue'); if (value) value.classList.remove('is-urgent');
    if (activeComments) { activeComments.ended = true; renderComments(); }
  }
  function startTimer() {
    if (raceTimerRunning || busy) return;
    raceTimerRunning = true; raceSeconds = raceDuration; updateTimerReadout();
    if (activeComments) { activeComments.startedAt = Date.now(); activeComments.ended = false; renderComments(); }
    var button = $('audienceTimerStart'); if (button) { button.disabled = true; button.textContent = '⏸ المؤقت يعمل'; }
    if (typeof window.playSound === 'function') window.playSound('audience-race-timer-start', 0.78);
    raceTimer = window.setInterval(function () {
      raceSeconds -= 1; updateTimerReadout();
      if (raceSeconds <= 5 && raceSeconds > 0) { var value = $('audienceTimerValue'); if (value) value.classList.add('is-urgent'); if (typeof window.playSound === 'function') window.playSound('audience-race-countdown', 0.3); }
      if (raceSeconds <= 0) { stopTimer(); if (typeof window.playSound === 'function') window.playSound('audience-race-timer-end', 0.8); setStatus('انتهى المؤقت — اختر المنافسين الآن'); }
    }, 1000);
  }
  function add(team) {
    var input = $('audience' + (team === 'girls' ? 'Girls' : 'Boys') + 'Input');
    var value = clean(input.value);
    if (!value) return setStatus('اكتب اسمًا قبل الإضافة');
    if (data[team].all.length + pending[team].length >= MAX) return setStatus('الحد الأقصى 30 اسمًا لفريق ' + teamLabel(team));
    if (data[team].all.some(function (n) { return norm(n) === norm(value); }) || pending[team].some(function (n) { return norm(n) === norm(value); })) return setStatus('الاسم موجود بالفعل داخل الفريق');
    if (busy) pending[team].push(value); else { data[team].all.push(value); data[team].available.push(value); save(); }
    input.value = ''; render(); setStatus(busy ? 'تمت جدولة الاسم للمواجهة التالية' : 'تمت إضافة ' + value);
  }
  function addExternal(team, name, source, meta) {
    if (team !== 'girls' && team !== 'boys') return false;
    var value = clean(name);
    if (meta && (meta.uniqueId || meta.avatar)) data.identities[norm(value)] = { uniqueId: meta.uniqueId || '', avatar: meta.avatar || '', name: value };
    if (!value || data[team].all.length + pending[team].length >= MAX) return false;
    if (data[team].all.some(function (n) { return norm(n) === norm(value); }) || pending[team].some(function (n) { return norm(n) === norm(value); })) return false;
    if (busy) pending[team].push(value); else { data[team].all.push(value); data[team].available.push(value); save(); }
    render();
    setStatus((busy ? 'تمت جدولة ' : 'تمت إضافة ') + value + ' تلقائيًا من ' + (source === 'gift' ? 'هدية' : 'تعليق'));
    toast('انضم ' + value + ' إلى فريق ' + teamLabel(team));
    return true;
  }
  function restore(team, name) {
    if (busy) return setStatus('انتظر انتهاء الدوران قبل إعادة الاسم');
    if (!data[team].available.some(function (n) { return norm(n) === norm(name); })) data[team].available.push(name);
    data[team].picked = data[team].picked.filter(function (n) { return norm(n) !== norm(name); });
    save(); render(); toast('عاد ' + name + ' إلى قائمة اختيار ' + teamLabel(team));
  }
  function remove(team, name) {
    if (busy) return setStatus('انتظر انتهاء الدوران قبل تعديل القوائم');
    data[team].all = data[team].all.filter(function (n) { return norm(n) !== norm(name); });
    data[team].available = data[team].available.filter(function (n) { return norm(n) !== norm(name); }); save(); render();
  }
  function edit(team, oldName) {
    if (busy) return setStatus('انتظر انتهاء الدوران قبل تعديل القوائم');
    var next = clean(window.prompt('تعديل اسم المشاهد:', oldName) || '');
    if (!next || norm(next) === norm(oldName)) return;
    if (data[team].all.some(function (n) { return norm(n) === norm(next) && norm(n) !== norm(oldName); })) return setStatus('الاسم الجديد موجود بالفعل داخل الفريق');
    data[team].all = data[team].all.map(function (n) { return norm(n) === norm(oldName) ? next : n; });
    data[team].available = data[team].available.map(function (n) { return norm(n) === norm(oldName) ? next : n; });
    data[team].picked = data[team].picked.map(function (n) { return norm(n) === norm(oldName) ? next : n; });
    data.matches.forEach(function (match) { if (team === 'girls' && norm(match.girls) === norm(oldName)) match.girls = next; if (team === 'boys' && norm(match.boys) === norm(oldName)) match.boys = next; });
    if (data.last) { if (team === 'girls' && norm(data.last.girls) === norm(oldName)) data.last.girls = next; if (team === 'boys' && norm(data.last.boys) === norm(oldName)) data.last.boys = next; }
    save(); render(); setStatus('تم تعديل الاسم بنجاح');
  }
  function resetTeam(team) {
    if (busy || !window.confirm('إعادة أسماء ' + teamLabel(team) + ' إلى قائمة الاختيار؟')) return;
    data[team].available = data[team].all.slice(); data[team].picked = []; save(); render(); toast('تمت إعادة دورة ' + teamLabel(team));
  }
  function resetAll() {
    if (busy || !window.confirm('سيتم مسح سجل المواجهات وإعادة الفريقين. هل تريد المتابعة؟')) return;
    ['girls', 'boys'].forEach(function (t) { data[t].available = data[t].all.slice(); data[t].picked = []; }); data.matches = []; data.last = null; save(); render(); toast('تمت إعادة دورة الفريقين');
  }
  function list(team) {
    return data[team].all.map(function (name) {
      var picked = data[team].picked.some(function (n) { return norm(n) === norm(name); });
      return '<div class="audience-name ' + (picked ? 'is-picked' : '') + '"><span>' + esc(name) + '</span><small>' + (picked ? 'تم الاختيار' : 'متاح') + '</small>' + (picked ? '<button data-restore-team="' + team + '" data-restore-name="' + esc(name) + '" type="button" aria-label="إعادة إلى الاختيار">↻</button>' : '') + '<button data-edit-team="' + team + '" data-edit-name="' + esc(name) + '" type="button" aria-label="تعديل">✎</button><button data-remove-team="' + team + '" data-remove-name="' + esc(name) + '" type="button" aria-label="حذف">×</button></div>';
    }).join('') || '<em>لم تتم إضافة أسماء بعد</em>';
  }
  function renderWheel(team, id, outer) {
    var names = getAvailable(team); var wheel = $(id); if (!wheel) return;
    wheel.innerHTML = ''; wheel.style.setProperty('--segments', Math.max(1, names.length));
    var colors = outer ? ['#123b68', '#176b91', '#0e506f', '#239cb5'] : ['#6e235c', '#9e2b70', '#6e2f8f', '#c13d86'];
    wheel.style.background = names.length ? 'conic-gradient(' + names.map(function (_, i) { return colors[i % colors.length] + ' ' + (i * 360 / names.length) + 'deg ' + ((i + 1) * 360 / names.length) + 'deg'; }).join(',') + ')' : 'conic-gradient(#222943 0 360deg)';
    names.forEach(function (name, i) {
      var slot = document.createElement('div'); slot.className = 'audience-slot';
      var index = document.createElement('span'); index.className = 'audience-slot-index'; index.textContent = String(i + 1).padStart(2, '0');
      var label = document.createElement('span'); label.className = 'audience-slot-name'; label.textContent = name;
      var state = document.createElement('small'); state.className = 'audience-slot-state'; state.textContent = 'متاح';
      slot.appendChild(index); slot.appendChild(label); slot.appendChild(state); wheel.appendChild(slot);
    });
  }
  function render() {
    if (!$('audienceRaceOverlay')) return;
    ['girls', 'boys'].forEach(function (team) {
      var cap = team[0].toUpperCase() + team.slice(1);
      $('audience' + cap + 'List').innerHTML = list(team);
      $('audience' + cap + 'Count').textContent = data[team].all.length;
      $('audience' + cap + 'Available').textContent = getAvailable(team).length;
      $('audience' + cap + 'Picked').textContent = data[team].picked.length;
    });
    document.querySelectorAll('[data-remove-team]').forEach(function (button) { button.onclick = function () { remove(button.dataset.removeTeam, button.dataset.removeName); }; });
    document.querySelectorAll('[data-edit-team]').forEach(function (button) { button.onclick = function () { edit(button.dataset.editTeam, button.dataset.editName); }; });
    document.querySelectorAll('[data-restore-team]').forEach(function (button) { button.onclick = function () { restore(button.dataset.restoreTeam, button.dataset.restoreName); }; });
    renderScoreboard();
    if (!busy) { renderWheel('boys', 'audienceOuterWheel', true); renderWheel('girls', 'audienceInnerWheel', false); }
    var can = data.girls.all.length >= MIN && data.boys.all.length >= MIN && getAvailable('girls').length > 0 && getAvailable('boys').length > 0 && !busy;
    $('audienceSpin').disabled = !can;
    if (!busy && can) setStatus('جاهز لاختيار مواجهة جديدة');
    if (!busy && (data.girls.all.length < MIN || data.boys.all.length < MIN)) setStatus('يلزم إدخال 5 أسماء على الأقل لكل فريق للبدء');
    else if (!busy && (!getAvailable('girls').length || !getAvailable('boys').length)) setStatus('انتهت أسماء أحد الفريقين — أعد الدورة أو أضف أسماء جديدة');
  }
  function resetScore() {
    if (busy || !window.confirm('تصفير نقاط وسجل مواجهات سباق الجمهور؟')) return;
    data.score = { girls: 0, boys: 0 }; data.scoreLog = []; save(); renderScoreboard(); toast('تم تصفير سجل نقاط سباق الجمهور');
  }
  function renderScoreboard() {
    if ($('audienceScoreGirls')) $('audienceScoreGirls').textContent = data.score.girls;
    if ($('audienceScoreBoys')) $('audienceScoreBoys').textContent = data.score.boys;
    var history = $('audienceScoreHistory');
    if (history) history.innerHTML = data.scoreLog.length ? '<b>آخر المواجهات</b>' + data.scoreLog.slice(0, 5).map(function (item) { return '<div><span>' + esc(item.girls) + ' × ' + esc(item.boys) + '</span><strong>' + esc(item.winner) + ' · +' + (item.team === 'girls' ? 'بنات' : 'شباب') + '</strong></div>'; }).join('') : '<em>سجل المواجهات فارغ</em>';
  }
  function renderComments() {
    var list = $('audienceCommentsList'); if (!list) return;
    if (!activeComments) { list.innerHTML = '<em>بانتظار اختيار المنافسين</em>'; return; }
    list.innerHTML = activeComments.comments.length ? activeComments.comments.map(function (item) { return '<div class="audience-comment-row team-' + item.team + '"><b>' + esc(item.name) + '</b><span>' + esc(item.comment) + '</span><small>+' + item.elapsed + 'ث</small></div>'; }).join('') : '<em>لم تصل إجابة من المنافسين بعد</em>';
    var status = $('audienceCommentsStatus'); if (status) status.textContent = activeComments.ended ? 'انتهى زمن استقبال التعليقات' : 'التقاط تعليقات ' + activeComments.girls + ' و' + activeComments.boys;
  }
  function beginCommentCapture(girls, boys) { activeComments = { girls: girls, boys: boys, startedAt: raceTimerRunning ? Date.now() : null, ended: false, comments: [] }; renderComments(); }
  function receiveAudienceChat(payload) {
    if (!activeComments || activeComments.ended || !payload) return;
    var id = payload.uniqueId || ''; var byGirls = norm(payload.name) === norm(activeComments.girls) || (data.identities[norm(activeComments.girls)] && data.identities[norm(activeComments.girls)].uniqueId === id);
    var byBoys = norm(payload.name) === norm(activeComments.boys) || (data.identities[norm(activeComments.boys)] && data.identities[norm(activeComments.boys)].uniqueId === id);
    if (!byGirls && !byBoys) return;
    var team = byGirls ? 'girls' : 'boys'; var elapsed = activeComments.startedAt ? Math.max(0, ((Date.now() - activeComments.startedAt) / 1000).toFixed(1)) : '—';
    activeComments.comments.push({ team: team, name: payload.name || 'مشاهد', comment: payload.comment || '', elapsed: elapsed }); renderComments();
  }
  function spin() {
    if (raceTimerRunning) stopTimer();
    var girls = getAvailable('girls'), boys = getAvailable('boys');
    if (data.girls.all.length < MIN || data.boys.all.length < MIN) return setStatus('يلزم إدخال 5 أسماء على الأقل لكل فريق للبدء');
    if (girls.length < 1 || boys.length < 1 || busy) return setStatus('انتهت أسماء أحد الفريقين — أعد الدورة أو أضف أسماء جديدة');
    busy = true; render(); $('audienceResult').classList.add('hidden');
    if (typeof window.playSound === 'function') window.playSound('audience-race-start', 0.78);
    var gi = randomIndex(girls.length), bi = randomIndex(boys.length), innerTurns = 4 + randomIndex(3), outerTurns = 5 + randomIndex(3);
    var inner = $('audienceInnerWheel'), outer = $('audienceOuterWheel');
    var ia = -(gi * 360 / girls.length + 180 / girls.length), oa = -(bi * 360 / boys.length + 180 / boys.length);
    inner.style.setProperty('--spin-to', (innerTurns * 360 + ia) + 'deg'); outer.style.setProperty('--spin-to', (-outerTurns * 360 + oa) + 'deg');
    inner.classList.add('is-spinning'); outer.classList.add('is-spinning');
    window.setTimeout(function () {
      inner.classList.remove('is-spinning'); outer.classList.remove('is-spinning');
      var pickedGirls = girls[gi], pickedBoys = boys[bi];
      data.girls.available = data.girls.available.filter(function (n) { return norm(n) !== norm(pickedGirls); }); data.boys.available = data.boys.available.filter(function (n) { return norm(n) !== norm(pickedBoys); });
      data.girls.picked.push(pickedGirls); data.boys.picked.push(pickedBoys); data.last = { girls: pickedGirls, boys: pickedBoys, at: new Date().toISOString() }; data.matches.push(data.last); save();
      Object.keys(pending).forEach(function (team) { pending[team].forEach(function (n) { data[team].all.push(n); data[team].available.push(n); }); pending[team] = []; }); save(); busy = false; render();
      if (typeof window.playSound === 'function') window.playSound('audience-race-pick', 0.72);
      beginCommentCapture(pickedGirls, pickedBoys);
      showResult(pickedGirls, pickedBoys);
    }, 5200);
  }
  function showResult(girls, boys) {
    var box = $('audienceResult'); box.classList.remove('hidden'); box.innerHTML = '<span>تم اختيار المنافسين</span><strong><i>' + esc(girls) + '</i><b>VS</b><i>' + esc(boys) + '</i></strong><div class="audience-winner-actions"><button id="audienceGirlsWinner" type="button">فوز البنات + نقطة</button><button id="audienceBoysWinner" type="button">فوز الشباب + نقطة</button></div><button id="audienceCancel" type="button">إلغاء الاختيار</button>';
    var winnerLocked = false;
    function announceWinner(team, winner, loser) {
      if (winnerLocked) return;
      winnerLocked = true;
      data.score[team] += 1; data.scoreLog.unshift({ team: team, winner: winner, girls: girls, boys: boys, at: new Date().toISOString() }); data.scoreLog = data.scoreLog.slice(0, 20); save(); renderScoreboard();
      if (typeof window.playSound === 'function') window.playSound('audience-race-winner', 0.9);
      box.classList.add('winner-' + team);
      box.querySelector('.audience-winner-actions').innerHTML = '<strong class="audience-winner-banner">🏆 الفائز: ' + esc(winner) + '</strong><small>تمت إضافة نقطة إلى فريق ' + teamLabel(team) + '</small>';
      toast('🏆 فوز ' + winner + ' — تمت إضافة نقطة لفريق ' + teamLabel(team));
      if (typeof window.fireConfetti === 'function') window.fireConfetti();
      window.setTimeout(function () { if (typeof window.applyPoint === 'function') window.applyPoint(team, 1); }, 420);
      window.setTimeout(function () { box.classList.add('hidden'); }, 1800);
    }
    $('audienceGirlsWinner').onclick = function () { announceWinner('girls', girls, boys); };
    $('audienceBoysWinner').onclick = function () { announceWinner('boys', boys, girls); };
    $('audienceCancel').onclick = function () { data.girls.available.push(girls); data.boys.available.push(boys); data.girls.picked = data.girls.picked.filter(function (n) { return norm(n) !== norm(girls); }); data.boys.picked = data.boys.picked.filter(function (n) { return norm(n) !== norm(boys); }); data.matches.pop(); data.last = null; save(); box.classList.add('hidden'); render(); toast('تم إلغاء الاختيار وإعادة الاسمين'); };
  }
  function open() { var el = overlay(); el.classList.remove('hidden'); updateTimerReadout(); render(); }
  function close() { if (busy) return setStatus('انتظر انتهاء الدوران قبل الإغلاق'); stopTimer(); activeComments = null; renderComments(); var el = $('audienceRaceOverlay'); if (el) el.classList.add('hidden'); }
  window.openAudienceRace = open;
  window.addAudienceParticipant = addExternal;
  window.receiveAudienceChat = receiveAudienceChat;
})();
