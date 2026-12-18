(() => {
  'use strict';
  const S = window.MarooStageState;
  const $ = (id) => document.getElementById(id);
  const CHANNEL = 'wcq-output-v1';
  const DIRECTOR_CHANNEL = 'wcq-studio-director-v1';
  const CACHE = 'lgs_studio_game_last_snapshot_v1';
  const DIRECTOR_CACHE = 'wcq_studio_director_v1';
  let lastSnapshot = null;
  let lastLocalAt = 0;
  let lastServerAt = 0;
  let currentCelebration = null;
  let directorState = { layers: { scores: true, awards: true, branding: true } };
  let giftTimer = 0;
  let snowFrame = 0;
  let snowParticles = [];
  let gestureStart = null;

  function startSnow() {
    const canvas = $('snowCanvas');
    if (!canvas || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return;
    const resize = () => { const rect = canvas.getBoundingClientRect(); const ratio = Math.min(window.devicePixelRatio || 1, 1.5); canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio); context.setTransform(ratio, 0, 0, ratio, 0, 0); snowParticles = Array.from({ length: Math.min(115, Math.max(52, Math.round(rect.width * .22))) }, () => ({ x: Math.random() * rect.width, y: Math.random() * rect.height, r: .45 + Math.random() * 1.9, speed: 10 + Math.random() * 22, drift: 4 + Math.random() * 12, phase: Math.random() * Math.PI * 2, opacity: .22 + Math.random() * .62 })); };
    const draw = (time) => { const rect = canvas.getBoundingClientRect(); const dt = Math.min(.04, (time - snowFrame) / 1000 || .016); snowFrame = time; context.clearRect(0, 0, rect.width, rect.height); snowParticles.forEach((flake) => { flake.y += flake.speed * dt; flake.x += Math.sin(time / 1700 + flake.phase) * flake.drift * dt; if (flake.y > rect.height + 8) { flake.y = -8; flake.x = Math.random() * rect.width; } if (flake.x < -8) flake.x = rect.width + 8; if (flake.x > rect.width + 8) flake.x = -8; context.beginPath(); context.fillStyle = `rgba(244,252,255,${flake.opacity})`; context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2); context.fill(); }); requestAnimationFrame(draw); };
    resize(); window.addEventListener('resize', resize, { passive: true }); requestAnimationFrame(draw);
  }
  function playSound(key) {
    const names = { correct: 'correct.mp3', wrong: 'wrong.mp3', celebration: 'celebration.mp3', win: 'girls-win.mp3', gift: 'gift-tiktok.mp3', begin: 'begin.mp3' };
    const file = names[key];
    if (!file) return;
    const audio = new Audio('/sounds/' + file);
    audio.volume = .48;
    audio.play().catch(() => {});
  }
  function setConnection() {
    const mode = S.connectionMode(Date.now(), lastLocalAt, lastServerAt);
    $('gameStatus').textContent = mode === 'server' ? 'متصل · بث البرنامج' : mode === 'local' ? 'متصل · قناة محلية' : 'غير متصل · وضع احتياطي';
    $('gameStatusDot').parentElement.classList.toggle('is-live', mode !== 'offline');
    $('offlineNotice').hidden = mode !== 'offline';
  }
  function acceptSnapshot(raw, source, updatedAt) {
    const snapshot = S.normalizeSnapshot(raw);
    if (!snapshot || (lastSnapshot && snapshot.sentAt < lastSnapshot.sentAt)) return;
    const previous = lastSnapshot;
    lastSnapshot = snapshot;
    if (previous) { [['girls', 'girlsScore'], ['boys', 'boysScore']].forEach(([team, id]) => { if (previous.scores[team] !== snapshot.scores[team]) { const card = $(id).closest('.team-card'); card.classList.add('is-scoring'); window.setTimeout(() => card.classList.remove('is-scoring'), 420); playSound(snapshot.scores[team] > previous.scores[team] ? 'correct' : 'wrong'); } }); }
    if (source === 'server') lastServerAt = Number(updatedAt) || Date.now(); else lastLocalAt = snapshot.sentAt;
    try { localStorage.setItem(CACHE, JSON.stringify(snapshot)); } catch (_) {}
    renderSnapshot(snapshot);
    setConnection();
  }
  function renderCaptains(team, names) {
    const node = $(team + 'Captains');
    node.replaceChildren();
    if (!names.length) { node.textContent = 'بانتظار الأسماء'; return; }
    names.forEach((name) => { const span = document.createElement('span'); span.textContent = name; node.appendChild(span); });
  }
  function renderSnapshot(snapshot) {
    $('girlsScore').textContent = String(snapshot.scores.girls);
    $('boysScore').textContent = String(snapshot.scores.boys);
    $('roundLabel').textContent = 'الجولة ' + String(snapshot.roundNumber).padStart(2, '0');
    $('questionCategory').textContent = snapshot.question.category;
    $('questionIndex').textContent = snapshot.question.total ? `${snapshot.question.index} / ${snapshot.question.total}` : 'السؤال الحالي';
    $('questionText').textContent = snapshot.question.text;
    $('timerValue').textContent = snapshot.ready ? String(Math.ceil(snapshot.timer.remainingSeconds)).padStart(2, '0') : '--';
    $('timerProgress').style.width = `${Math.max(0, Math.min(100, snapshot.timer.remainingSeconds / snapshot.timer.durationSeconds * 100))}%`;
    renderCaptains('girls', snapshot.captains.girls);
    renderCaptains('boys', snapshot.captains.boys);
    $('gameStatus').textContent = snapshot.ready ? 'متصل · سؤال على الهواء' : 'متصل · بانتظار الجولة';
    if (snapshot.question.revealed) $('motionBadge').textContent = 'ماروو · الإجابة كُشفت';
    else $('motionBadge').textContent = snapshot.timer.running ? 'ماروو · التحدي مستمر' : 'ماروو · جاهز';
  }
  function showCelebration(team, name) {
    const event = S.celebration(team, name);
    if (!event) return;
    currentCelebration = event;
    $('questionCard').hidden = true;
    $('celebrationCard').hidden = false;
    $('celebrationName').textContent = event.name;
    $('celebrationTeam').textContent = team === 'girls' ? 'فريق البنات · لحظة انتصار' : 'فريق الشباب · لحظة انتصار';
    $('motionBadge').textContent = 'ماروو · احتفال';
    playSound('celebration');
    window.clearTimeout(showCelebration.timer);
    showCelebration.timer = window.setTimeout(clearCelebration, event.duration);
  }
  function clearCelebration() { currentCelebration = null; $('questionCard').hidden = false; $('celebrationCard').hidden = true; $('motionBadge').textContent = 'ماروو · جاهز'; }
  function showGift(name, gift) {
    if (!name && !gift) return;
    $('giftName').textContent = S.safeText(name || 'ضيف كريم', 42) + (gift ? ' · ' + S.safeText(gift, 34) : '');
    $('giftToast').hidden = false;
    playSound('gift');
    window.clearTimeout(giftTimer); giftTimer = window.setTimeout(() => { $('giftToast').hidden = true; }, 5000);
  }
  async function pollSnapshot() { try { const response = await fetch('/api/output-snapshot', { cache: 'no-store' }); if (response.ok && response.status !== 204) { const payload = await response.json(); acceptSnapshot(payload && payload.snapshot, 'server', payload && payload.updatedAt); } } catch (_) {} }
  async function pollDirector() { try { const response = await fetch('/api/studio-director-state', { cache: 'no-store' }); if (response.ok) applyDirector(await response.json()); } catch (_) {} }
  function applyDirector(raw) { const normalized = window.WCQStudioDirectorState?.normalize(raw) || raw; if (!normalized) return; directorState = normalized; document.body.dataset.directorView = normalized.view || 'wide'; document.body.classList.toggle('hide-scores', normalized.layers?.scores === false); }
  function acceptLiveEvent(event) { const data = event && event.data ? event.data : event; if (!data || typeof data !== 'object') return; if (data.type === 'gift') showGift(data.userName || data.uniqueId || data.nickname, data.giftName || data.gift); if (data.type === 'leaderboard-update' && data.top?.[0]) showGift(data.top[0].nickname || data.top[0].name, 'نجم البث'); }
  function setup() {
    try { const cached = S.normalizeSnapshot(JSON.parse(localStorage.getItem(CACHE) || 'null')); if (cached) { acceptSnapshot(cached, 'local'); } } catch (_) {}
    try { const cachedDirector = JSON.parse(localStorage.getItem(DIRECTOR_CACHE) || 'null'); if (cachedDirector) applyDirector(cachedDirector); } catch (_) {}
    try { const channel = new BroadcastChannel(CHANNEL); channel.onmessage = (event) => { if (event.data?.channel === CHANNEL && event.data.type === 'snapshot') acceptSnapshot(event.data.snapshot, 'local'); }; channel.postMessage({ channel: CHANNEL, type: 'request-snapshot' }); } catch (_) {}
    try { const channel = new BroadcastChannel(DIRECTOR_CHANNEL); channel.onmessage = (event) => { if (event.data?.channel === DIRECTOR_CHANNEL) applyDirector(event.data.state); }; } catch (_) {}
    try { const events = new EventSource('/live/events'); events.addEventListener('gift', (event) => acceptLiveEvent(JSON.parse(event.data))); events.addEventListener('leaderboard-update', (event) => acceptLiveEvent(JSON.parse(event))); events.onopen = setConnection; events.onerror = setConnection; } catch (_) {}
    document.querySelectorAll('.captain-toggle').forEach((button) => button.addEventListener('click', () => { const node = $(button.dataset.team + 'Captains'); const open = node.hidden; node.hidden = !open; button.setAttribute('aria-expanded', String(open)); }));
    $('controlsToggle').addEventListener('click', () => { $('manualControls').hidden = false; }); $('controlsClose').addEventListener('click', () => { $('manualControls').hidden = true; }); $('clearCelebration').addEventListener('click', clearCelebration);
    document.querySelectorAll('[data-celebrate]').forEach((button) => button.addEventListener('click', () => { const team = button.dataset.celebrate; showCelebration(team, $(team + 'NameInput').value); }));
    startSnow(); pollSnapshot(); pollDirector(); window.setInterval(pollSnapshot, 1000); window.setInterval(pollDirector, 1200); window.setInterval(setConnection, 1000); setConnection();
  }
  window.addEventListener('DOMContentLoaded', setup);
})();
