
// ═══ LOGGER INTEGRATION ═══
window.__LOGGER_PAGE__ = 'main';
(function initLogger() {
  if (!window.__Logger) return;
  const L = window.__Logger;
  const origFetch = window.fetch;
  window.fetch = function(...args) {
    const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
    const start = Date.now();
    return origFetch.apply(this, args).then(res => {
      L.info('api', `${args[1]?.method || 'GET'} ${url} → ${res.status}`, { url, status: res.status, duration: Date.now() - start });
      return res;
    }).catch(err => {
      L.error('api', `Fetch failed: ${url}`, { url, error: err.message });
      throw err;
    });
  };
})();

/* ═══ عالم التحديات — Clean Production Build v18 ═══ */
const state = {
  mode: 'single', questions: [], fullShowRounds: [], currentRoundIndex: 0, currentIndex: 0,
  girlsScore: 0, boysScore: 0, girlsRounds: 0, boysRounds: 0,
  timerDuration: 30, timerValue: 30, timerInterval: null, timerStartedAt: 0, isTimerRunning: false, isRevealed: false,
  soundEnabled: false, activeGift: null, questionHistory: [], showStartedAt: 0, showClockInterval: null,
  fullShowDuration: 120, shieldGirls: false, shieldBoys: false, roundNumber: 1, isLoadingMore: false,
  x2Active: false, randomRoundActive: false, randomRoundReturn: null, resumeTimerOnRestore: false, captains: { girls: ['', '', '', '', ''], boys: ['', '', '', '', ''] }, studioConfig: null
};
window.state = state;
const OUTPUT_CHANNEL_NAME = 'wcq-output-v1';
const STUDIO_SCORE_COMMAND_CHANNEL_NAME = 'wcq-studio-score-command-v1';
const OPERATOR_KEY_STORAGE_KEY = 'wcq_operator_write_key_v1';
let outputChannel = null;
let outputPublishInFlight = false;
let pendingServerOutputSnapshot = null;
let serverOutputPublishTimer = 0;
let lastServerOutputSentAt = 0;
const handledStudioScoreCommands = new Set();
const SAVED_KEY = 'lgs_saved_sets_v8';
const HISTORY_KEY = 'lgs_question_history_v8';
const SOUND_KEY = 'lgs_sound_v7';
const THEME_KEY = 'lgs_theme_v1';
const GAME_SESSION_KEY = 'lgs_active_show_session_v2';
const GAME_SESSION_VERSION = 2;
const $ = (id) => document.getElementById(id);
const safeOn = (id, evt, fn) => { const el = $(id); if (el) el.addEventListener(evt, fn); return el; };
const $$ = (s) => Array.from(document.querySelectorAll(s));
let operatorKeyMemory = '';

function getOperatorKey() {
  try { return sessionStorage.getItem(OPERATOR_KEY_STORAGE_KEY) || operatorKeyMemory; }
  catch (error) { return operatorKeyMemory; }
}

function setOperatorKey(value) {
  operatorKeyMemory = value;
  try { sessionStorage.setItem(OPERATOR_KEY_STORAGE_KEY, value); } catch (error) {}
}

function clearOperatorKey() {
  operatorKeyMemory = '';
  try { sessionStorage.removeItem(OPERATOR_KEY_STORAGE_KEY); } catch (error) {}
}

function setOperatorAuthStatus(message, state) {
  const status = $('operatorKeyStatus');
  if (!status) return;
  status.textContent = message;
  status.dataset.state = state || 'info';
}

async function verifyOperatorKey(candidate) {
  const headers = candidate ? { 'X-Operator-Key': candidate } : {};
  try {
    const response = await fetch('/api/operator/verify', { method: 'GET', cache: 'no-store', headers });
    if (response.ok) return { state: 'ready', message: 'المفتاح صحيح لهذه الجلسة. لم يُحفظ على نحو دائم.' };
    if (response.status === 503) return { state: 'unconfigured', message: 'مفتاح المشغّل غير مضبوط أو لا يحقق الحد الأدنى المطلوب في بيئة الخادم.' };
    if (response.status === 401) return candidate
      ? { state: 'invalid', message: 'المفتاح غير صحيح؛ لم يُحفظ.' }
      : { state: 'required', message: 'أدخل مفتاح المشغّل قبل استخدام واجهات الأسئلة المحمية.' };
    return { state: 'unavailable', message: 'تعذر التحقق من مفتاح المشغّل.' };
  } catch (error) {
    return { state: 'unavailable', message: 'تعذر الاتصال بالخادم للتحقق من المفتاح.' };
  }
}

async function operatorApiFetch(path, options = {}) {
  const url = new URL(path, window.location.href);
  if (url.origin !== window.location.origin) throw new Error('ممنوع إرسال مفتاح المشغّل إلى نطاق آخر');
  const headers = new Headers(options.headers || {});
  const operatorKey = getOperatorKey();
  if (operatorKey) headers.set('X-Operator-Key', operatorKey);
  const response = await fetch(url.pathname + url.search, { ...options, headers, cache: 'no-store' });
  if (response.status === 401) setOperatorAuthStatus('مفتاح المشغّل مفقود أو غير صحيح؛ افتح إعداد المفتاح وأعد المحاولة.', 'error');
  else if (response.status === 503) setOperatorAuthStatus('مفتاح المشغّل غير مضبوط في بيئة الخادم؛ واجهات الكتابة مغلقة بأمان.', 'error');
  else if (response.status === 429) {
    const retryAfter = Math.max(1, Number(response.headers.get('Retry-After')) || 1);
    setOperatorAuthStatus(`تجاوزت طلبات المشغّل الحد المؤقت؛ انتظر ${retryAfter} ثانية ثم أعد المحاولة.`, 'error');
  }
  return response;
}

function initOperatorSecurity() {
  const panel = $('operatorKeyPanel');
  const input = $('operatorKeyInput');
  const saveButton = $('operatorKeySave');
  const clearButton = $('operatorKeyClear');
  const toggles = $$('[data-operator-key-toggle]');
  if (!panel || !input || !saveButton || !clearButton || !toggles.length) return;

  const setOpen = (open) => {
    panel.hidden = !open;
    toggles.forEach((button) => button.setAttribute('aria-expanded', String(open)));
    if (open) input.focus();
  };
  toggles.forEach((button) => button.addEventListener('click', () => setOpen(panel.hidden)));
  safeOn('operatorKeyClose', 'click', () => setOpen(false));
  safeOn('operatorKeyForm', 'submit', async (event) => {
    event.preventDefault();
    const candidate = input.value.trim();
    if (!candidate) {
      setOperatorAuthStatus('اكتب المفتاح أولًا. لا تضعه في رابط أو رسالة عامة.', 'error');
      input.focus();
      return;
    }
    setOperatorAuthStatus('جارٍ التحقق من المفتاح مع الخادم…', 'pending');
    const result = await verifyOperatorKey(candidate);
    if (result.state === 'ready') setOperatorKey(candidate);
    else clearOperatorKey();
    input.value = '';
    setOperatorAuthStatus(result.message, result.state);
  });
  clearButton.addEventListener('click', async () => {
    clearOperatorKey();
    input.value = '';
    const result = await verifyOperatorKey('');
    setOperatorAuthStatus(result.state === 'required'
      ? 'حُذف المفتاح من جلسة هذا المتصفح.'
      : result.message, result.state === 'required' ? 'info' : result.state);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });

  const savedKey = getOperatorKey();
  setOperatorAuthStatus(savedKey ? 'جارٍ التحقق من مفتاح هذه الجلسة…' : 'جارٍ التحقق من إعداد الخادم…', 'pending');
  verifyOperatorKey(savedKey).then((result) => {
    if (savedKey && result.state !== 'ready') clearOperatorKey();
    setOperatorAuthStatus(result.message, result.state);
  });
}
const soundFiles = {
  'gift-rose': ['gift-rose'], 'gift-donut': ['gift-donut'], 'gift-corgi': ['gift-corgi'],
  'gift-heart': ['gift-heart'], 'gift-tiktok': ['gift-tiktok'], 'gift-cat': ['gift-cat'],
  'gift-crown': ['gift-crown'], begin: ['begin'], end: ['end'], learn: ['learn'], 'boys-mood': ['boys-mood'],
  'girls-captin': ['girls-captin'], 'boys-captin': ['boys-captin'], 'girls-galaxy': ['girls-galaxy', 'boys-galaxy', 'celebration'],
  'boys-galaxy': ['boys-galaxy'], 'girls-wheel': ['girls-wheel', 'girls-galaxy'], 'boys-wheel': ['boys-wheel', 'boys-galaxy', 'celebration'],
  girls2captin: ['girls2captin', 'girls-captin'], captin2boys: ['captin2boys', 'boys-captin'],
  'girls-round': ['girls-round'], 'boys-round': ['boys-round'], 'girls-lose': ['girls-lose'], 'boys-lose': ['boys-lose'],
  'girls-win': ['girls-win'], 'boys-win': ['boys-win'], Longway: ['longway', 'Longway'],
  'girls-replay-boys': ['girls-replay-boys'], 'boys-replay-girls': ['boys-replay-girls'],
  advice: ['advice'], teamwork: ['teamwork'], boom: ['boom'], days: ['days'], 'round-complete': ['round-complete'],
  'kont-feen': ['kont-feen'], fight: ['fight'], tick: ['tick'], correct: ['correct'], wrong: ['wrong', 'suspense', 'tick'], speed: ['speed', 'boom'], card: ['card', 'teamwork'], wheel: ['wheel', 'celebration'],
  'audience-race-start': ['start', 'begin'], 'audience-race-pick': ['suspense', 'tick'], 'audience-race-winner': ['celebration', 'cheer'], 'audience-race-timer-start': ['start', 'begin'], 'audience-race-countdown': ['tick', 'suspense'], 'audience-race-timer-end': ['cheer', 'celebration'],
  laugh: ['laugh'], celebration: ['celebration'], cheer: ['cheer'], 'community-love': ['community-love', 'celebration', 'cheer']
};
const audioCache = {};
const categoryEmoji = {
  'معلومات عامة': '🧠', 'جغرافيا': '🌍', 'علوم': '🔬', 'تاريخ': '📜', 'دين': '🕌',
  'أسئلة دينية': '🕌', 'ألغاز': '🧩', 'لغز': '🧩', 'رياضة': '⚽', 'تكنولوجيا': '⌘',
  'سرعة': '⚡', 'خمن الدولة': '🏳️', 'خمن الدولة أو المدينة': '🧩', 'خمن الاسماء': '🔤', 'معالم سياحية': '🗺️', 'سؤال عشوائي': '🎲', 'اختيارات متنوعة': '◈'
};

/* __WEBAUDIO_V1__ — الصوت عبر Web Audio: تشغيل أكثر استقراراً داخل الصفحة */
let audioCtx = null;
let audioMaster = null;
let audioLimiter = null;
const bufferPromises = {};
const activeSources = {};

const AUDIO_OUTPUT_GAIN = 1.0;
const AUDIO_VOLUME_BOOST = 1.6;
const AUDIO_BROADCAST_MODE = true;
const COMPRESSOR = { thresholdDb: -8, kneeDb: 8, ratio: 2.4, attack: 0.004, release: 0.22 };
const RAPID_REPEAT_MIN_MS = 120;

function ensureAudioBus(ctx) {
  if (!ctx || audioMaster) return;
  try {
    audioMaster = ctx.createGain();
    audioMaster.gain.value = AUDIO_BROADCAST_MODE ? 1.0 : AUDIO_OUTPUT_GAIN;
    audioLimiter = ctx.createDynamicsCompressor();
    audioLimiter.threshold.value = COMPRESSOR.thresholdDb;
    audioLimiter.knee.value = COMPRESSOR.kneeDb;
    audioLimiter.ratio.value = COMPRESSOR.ratio;
    audioLimiter.attack.value = COMPRESSOR.attack;
    audioLimiter.release.value = COMPRESSOR.release;
    audioLimiter.connect(audioMaster);
    audioMaster.connect(ctx.destination);
  } catch (e) {
    audioMaster = null;
    audioLimiter = null;
  }
}

function outputVolume(volume) {
  const requested = volume == null ? 0.55 : Number(volume);
  const safe = Number.isFinite(requested) ? requested : 0.55;
  return Math.max(0.05, Math.min(0.95, safe * AUDIO_VOLUME_BOOST));
}

function getCtx() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    audioCtx = new AC({ latencyHint: 'playback' });
    ensureAudioBus(audioCtx);
  } catch (e) {
    audioCtx = null;
  }
  return audioCtx;
}

function unlockAudio() {
  const ctx = getCtx();
  if (ctx && ctx.state !== 'running') {
    try { return ctx.resume(); } catch (e) {}
  }
  return Promise.resolve();
}

['pointerdown', 'touchstart', 'click', 'keydown'].forEach((evt) => {
  document.addEventListener(evt, unlockAudio, { passive: true });
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) unlockAudio();
});
window.addEventListener('focus', unlockAudio);
window.addEventListener('pageshow', unlockAudio);

function decodeBuf(ctx, arrayBuffer) {
  return new Promise((resolve, reject) => {
    const result = ctx.decodeAudioData(arrayBuffer, resolve, reject);
    if (result && typeof result.then === 'function') {
      result.then(resolve, reject);
    }
  });
}

function loadBuffer(key) {
  if (bufferPromises[key]) return bufferPromises[key];

  const ctx = getCtx();
  const candidates = soundFiles[key] || [key];

  bufferPromises[key] = (async () => {
    if (!ctx) return null;

    for (let i = 0; i < candidates.length; i += 1) {
      try {
        const res = await fetch('/sounds/' + candidates[i] + '.mp3?v=20261113-audio-compressed');
        if (!res.ok) continue;
        const arrayBuffer = await res.arrayBuffer();
        return await decodeBuf(ctx, arrayBuffer);
      } catch (e) {
        // جرّب المرشح التالي
      }
    }

    return null;
  })();

  return bufferPromises[key];
}

function preloadSounds(keys) {
  const list = keys || Object.keys(soundFiles);
  return Promise.all(list.map((key) => loadBuffer(key).catch(() => null)));
}

function startBuffer(key, buffer, volume, onEnd) {
  const ctx = getCtx();
  if (!ctx || !buffer) return false;

  try {
    const previous = activeSources[key];
    if (previous) {
      previous.onended = null;
      try {
        const nowSec = ctx.currentTime;
        const prevGain = previous._wcqGain;
        if (prevGain) {
          prevGain.gain.cancelScheduledValues(nowSec);
          prevGain.gain.setValueAtTime(Math.max(0.0001, prevGain.gain.value), nowSec);
          prevGain.gain.exponentialRampToValueAtTime(0.0001, nowSec + 0.06);
        }
        previous.stop(nowSec + 0.09);
      } catch (e) {}
    }

    const sourceNode = ctx.createBufferSource();
    const gainNode = ctx.createGain();

    gainNode.gain.value = outputVolume(volume);
    sourceNode.buffer = buffer;
    sourceNode.connect(gainNode);
    sourceNode._wcqGain = gainNode;
    ensureAudioBus(ctx);
    gainNode.connect(audioLimiter || audioMaster || ctx.destination);

    sourceNode.onended = () => {
      if (activeSources[key] === sourceNode) {
        delete activeSources[key];
      }
      if (onEnd) onEnd();
    };

    activeSources[key] = sourceNode;
    sourceNode.start(0);
    return true;
  } catch (e) {
    return false;
  }
}

/* احتياطي فقط إذا فشل Web Audio */
function getAudio(key) {
  if (audioCache[key]) return audioCache[key];

  const candidates = soundFiles[key] || [key];
  let index = 0;
  const audio = new Audio();
  audio.preload = 'auto';
  const setCandidate = () => {
    audio.src = '/sounds/' + candidates[index] + '.mp3?v=20261203-audio-balance-v1';
    audio.load();
  };
  audio.__advanceSoundCandidate = () => {
    if (index + 1 >= candidates.length) return false;
    index += 1;
    setCandidate();
    return true;
  };
  setCandidate();

  audioCache[key] = audio;
  return audio;
}

function htmlPlay(key, volume, onEnd) {
  try {
    const audio = getAudio(key);
    const attempt = () => {
      audio.currentTime = 0;
      audio.volume = outputVolume(volume);
      audio.onended = onEnd || null;
      audio.onerror = () => {
        if (audio.__advanceSoundCandidate && audio.__advanceSoundCandidate()) {
          setTimeout(attempt, 0);
        } else if (onEnd) {
          onEnd();
        }
      };
      const playback = audio.play();
      if (playback && typeof playback.catch === 'function') {
        playback.catch(() => {
          if (audio.__advanceSoundCandidate && audio.__advanceSoundCandidate()) {
            setTimeout(attempt, 0);
          } else if (onEnd) {
            onEnd();
          }
        });
      }
    };
    attempt();
  } catch (e) {
    if (onEnd) onEnd();
  }
}

function playSound(key, volume) {
  if (!state.soundEnabled) return;

  const safeVolume = volume == null ? 0.55 : volume;
  unlockAudio();

  const ctx = getCtx();
  if (!ctx) {
    htmlPlay(key, safeVolume);
    return;
  }

  Promise.resolve(unlockAudio()).then(() => loadBuffer(key)).then((buffer) => {
    if (!state.soundEnabled) return;
    if (!startBuffer(key, buffer, safeVolume)) htmlPlay(key, safeVolume);
  }).catch(() => {
    if (state.soundEnabled) htmlPlay(key, safeVolume);
  });
}

function playSequential(keys, onDone) {
  const step = (index) => {
    if (index >= keys.length) {
      if (onDone) onDone();
      return;
    }

    if (!state.soundEnabled) {
      step(index + 1);
      return;
    }

    const next = () => step(index + 1);
    const key = keys[index];

    unlockAudio();

    if (!getCtx()) {
      htmlPlay(key, 0.75, next);
      return;
    }

    loadBuffer(key).then((buffer) => {
      if (!startBuffer(key, buffer, 0.75, next)) {
        htmlPlay(key, 0.75, next);
      }
    });
  };

  step(0);
}

/* تحميل مسبق للمؤثرات الأساسية بعد أول لمسة */
document.addEventListener('pointerdown', function preloadOnce() {
  document.removeEventListener('pointerdown', preloadOnce);
  preloadSounds([
    'tick',
    'correct',
    'wrong',
    'begin',
    'round-complete',
    'gift-heart',
    'gift-donut',
    'gift-corgi',
    'gift-rose',
    'gift-tiktok',
    'gift-cat',
    'gift-crown',
    'girls-captin',
    'boys-captin',
    'chimo'
  ]);
}, { passive: true });

function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  const b = $('themeToggleBtn');
  if (b) b.textContent = (t === 'light') ? '🌙' : '☀️';
}

function currentTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) { return 'dark'; }
}

function toggleTheme() {
  applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
}

function initTheme() {
  if (!$('themeToggleBtn')) {
    const b = document.createElement('button');
    b.id = 'themeToggleBtn';
    b.type = 'button';
    b.className = 'theme-toggle-btn';
    b.addEventListener('click', toggleTheme);
    document.body.appendChild(b);
  }
  applyTheme(currentTheme());
}

function getSavedSets() {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch (e) { return []; }
}

function getHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { return []; }
}

function saveHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(state.questionHistory.slice(-400)));
}

function sessionSnapshot() {
  return {
    version: GAME_SESSION_VERSION,
    savedAt: Date.now(),
    screen: document.querySelector('.screen:not(.hidden)')?.id || 'gameScreen',
    mode: state.mode,
    questions: state.questions,
    fullShowRounds: state.fullShowRounds,
    currentRoundIndex: state.currentRoundIndex,
    currentIndex: state.currentIndex,
    girlsScore: state.girlsScore,
    boysScore: state.boysScore,
    girlsRounds: state.girlsRounds,
    boysRounds: state.boysRounds,
    timerDuration: state.timerDuration,
    timerValue: state.timerValue,
    timerStartedAt: state.isTimerRunning ? state.timerStartedAt : 0,
    isTimerRunning: state.isTimerRunning,
    isRevealed: state.isRevealed,
    activeGift: state.activeGift,
    questionHistory: state.questionHistory,
    showStartedAt: state.showStartedAt,
    fullShowDuration: state.fullShowDuration,
    shieldGirls: state.shieldGirls,
    shieldBoys: state.shieldBoys,
    roundNumber: state.roundNumber,
    x2Active: state.x2Active,
    captains: state.captains,
    studioConfig: state.studioConfig
  };
}

function saveGameSession() {
  if (!Array.isArray(state.questions) || !state.questions.length) return;
  try { localStorage.setItem(GAME_SESSION_KEY, JSON.stringify(sessionSnapshot())); } catch (error) {}
}

function clearGameSession() {
  try { localStorage.removeItem(GAME_SESSION_KEY); } catch (error) {}
}

async function clearApplicationCache() {
  const clearJobs = [];
  if ('caches' in window) {
    clearJobs.push(caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))).catch(() => []));
  }
  if ('serviceWorker' in navigator) {
    clearJobs.push(navigator.serviceWorker.getRegistrations().then((registrations) => Promise.all(registrations.map((registration) => {
      const worker = registration.active || registration.waiting || registration.installing;
      const messageJob = worker && 'MessageChannel' in window
        ? new Promise((resolve) => {
            const channel = new MessageChannel();
            const timeout = window.setTimeout(resolve, 1200);
            channel.port1.onmessage = () => { window.clearTimeout(timeout); resolve(); };
            try { worker.postMessage({ type: 'CLEAR_CACHES' }, [channel.port2]); } catch (error) { window.clearTimeout(timeout); resolve(); }
          })
        : Promise.resolve();
      return Promise.all([messageJob, registration.update().catch(() => undefined)]);
    }))).catch(() => []));
  }
  await Promise.all(clearJobs);
  const reloadUrl = new URL(window.location.href);
  reloadUrl.searchParams.set('cache', String(Date.now()));
  window.location.replace(reloadUrl.href);
}
window.clearApplicationCache = clearApplicationCache;

function readGameSession() {
  try {
    const parsed = JSON.parse(localStorage.getItem(GAME_SESSION_KEY) || 'null');
    if (!parsed || parsed.version !== GAME_SESSION_VERSION || !Array.isArray(parsed.questions) || !parsed.questions.length) return null;
    return parsed;
  } catch (error) { return null; }
}

function restoreGameSession() {
  const saved = readGameSession();
  if (!saved) return false;
  state.mode = saved.mode === 'fullshow' ? 'fullshow' : 'single';
  state.questions = saved.questions;
  state.fullShowRounds = Array.isArray(saved.fullShowRounds) ? saved.fullShowRounds : [];
  state.currentRoundIndex = Math.max(0, Number(saved.currentRoundIndex) || 0);
  state.currentIndex = Math.max(0, Math.min(state.questions.length - 1, Number(saved.currentIndex) || 0));
  state.girlsScore = Math.max(0, Number(saved.girlsScore) || 0);
  state.boysScore = Math.max(0, Number(saved.boysScore) || 0);
  state.girlsRounds = Math.max(0, Number(saved.girlsRounds) || 0);
  state.boysRounds = Math.max(0, Number(saved.boysRounds) || 0);
  state.timerDuration = Math.max(1, Number(saved.timerDuration) || 30);
  state.timerValue = Math.max(0, Number(saved.timerValue) || state.timerDuration);
  state.isRevealed = Boolean(saved.isRevealed);
  state.activeGift = saved.activeGift || null;
  state.questionHistory = Array.isArray(saved.questionHistory) ? saved.questionHistory.slice(-400) : getHistory();
  state.showStartedAt = Number(saved.showStartedAt) || Date.now();
  state.fullShowDuration = Number(saved.fullShowDuration) || 120;
  state.shieldGirls = Boolean(saved.shieldGirls);
  state.shieldBoys = Boolean(saved.shieldBoys);
  state.roundNumber = Math.max(1, Number(saved.roundNumber) || 1);
  state.x2Active = Boolean(saved.x2Active);
  state.captains = saved.captains && typeof saved.captains === 'object' ? {
    girls: Array.isArray(saved.captains.girls) ? saved.captains.girls.slice(0, 5) : ['', '', '', '', ''],
    boys: Array.isArray(saved.captains.boys) ? saved.captains.boys.slice(0, 5) : ['', '', '', '', '']
  } : { girls: ['', '', '', '', ''], boys: ['', '', '', '', ''] };
  state.studioConfig = saved.studioConfig || null;
  const elapsed = saved.isTimerRunning && saved.timerStartedAt ? Math.floor((Date.now() - saved.timerStartedAt) / 1000) : 0;
  state.resumeTimerOnRestore = false;
  if (saved.isTimerRunning && elapsed < state.timerValue) {
    state.timerValue = Math.max(1, state.timerValue - elapsed);
    state.resumeTimerOnRestore = true;
    state.isTimerRunning = false;
    state.timerStartedAt = 0;
  } else if (saved.isTimerRunning) {
    state.timerValue = 0;
    state.isTimerRunning = false;
    state.timerStartedAt = 0;
  }
  saveHistory();
  return saved;
}

function saveQuestionSet(questions, meta) {
  meta = meta || {};
  const sets = getSavedSets();
  sets.unshift({
    id: Date.now(),
    date: new Date().toLocaleString('ar-SA'),
    questions: questions,
    category: meta.category || 'اختيارات متنوعة',
    difficulty: meta.difficulty || 'متوسط',
    count: questions.length,
    source: meta.source || 'local'
  });
  localStorage.setItem(SAVED_KEY, JSON.stringify(sets.slice(0, 20)));
  updateSavedCount();
}

function updateSavedCount() {
  const el = $('savedCount');
  if (el) el.textContent = getSavedSets().length;
}

function escapeHtml(v) {
  return String(v).replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}

function safeImageUrl(rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw, window.location.origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.href;
  } catch (_) {
    return '';
  }
}

function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function toggleSound() {
  state.soundEnabled = !state.soundEnabled;
  localStorage.setItem(SOUND_KEY, String(state.soundEnabled));
  updateSoundButtons();
  if (state.soundEnabled) {
    preloadSounds(['tick', 'correct', 'wrong', 'begin', 'round-complete', 'celebration', 'girls-captin', 'boys-captin']);
    const s = $('setupScreen');
    if (s && !s.classList.contains('hidden')) playSound('begin', 0.35);
  }
}

function updateSoundButtons() {
  const glyph = state.soundEnabled ? '◉' : '○';
  ['setupSoundBtn', 'soundToggle'].forEach((id) => {
    if ($(id)) {
      $(id).textContent = glyph;
      $(id).classList.toggle('sound-on', state.soundEnabled);
    }
  });
}

function showScreen(id) {
  $$('.screen').forEach((s) => s.classList.toggle('hidden', s.id !== id));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  ensureSoundButtonVisible();
  saveGameSession();
}

function showLoading(msg) {
  if ($('loadingText')) $('loadingText').textContent = msg;
  if ($('loadingOverlay')) $('loadingOverlay').classList.remove('hidden');
}

function hideLoading() {
  if ($('loadingOverlay')) $('loadingOverlay').classList.add('hidden');
}

function showToast(text, kicker) {
  if (!kicker) kicker = 'SHOW CONTROL';
  if ($('captainToastKicker')) $('captainToastKicker').textContent = kicker;
  if ($('captainToastText')) $('captainToastText').textContent = text;
  if ($('captainToast')) $('captainToast').classList.remove('hidden');
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => { if ($('captainToast')) $('captainToast').classList.add('hidden'); }, 3100);
}

function formatClock() {
  const sec = Math.floor((Date.now() - state.showStartedAt) / 1000);
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}

function startShowClock() {
  if (!state.showStartedAt) state.showStartedAt = Date.now();
  clearInterval(state.showClockInterval);
  state.showClockInterval = setInterval(() => {
    if ($('showClock')) $('showClock').textContent = formatClock();
  }, 1000);
}

function updateScores() {
  if ($('girlsScoreValue')) $('girlsScoreValue').textContent = state.girlsScore;
  if ($('boysScoreValue')) $('boysScoreValue').textContent = state.boysScore;
  if ($('girlsProgress')) $('girlsProgress').style.width = Math.min(100, Math.max(0, state.girlsScore) * (100 / 30)) + '%';
  if ($('boysProgress')) $('boysProgress').style.width = Math.min(100, Math.max(0, state.boysScore) * (100 / 30)) + '%';
  if ($('girlsRoundsWon')) $('girlsRoundsWon').textContent = state.girlsRounds + ' جولات';
  if ($('boysRoundsWon')) $('boysRoundsWon').textContent = state.boysRounds + ' جولات';
  if ($('roundResults')) $('roundResults').textContent = state.girlsRounds + ' - ' + state.boysRounds;
  if ($('roundDisplay')) $('roundDisplay').textContent = 'الجولة ' + state.roundNumber;
  if ($('teamShieldGirls')) $('teamShieldGirls').classList.toggle('hidden', !state.shieldGirls);
  if ($('teamShieldBoys')) $('teamShieldBoys').classList.toggle('hidden', !state.shieldBoys);
  publishOutputSnapshot();
  saveGameSession();
}

function updateTimer() {
  if ($('timerDisplay')) $('timerDisplay').textContent = state.timerValue;
  if ($('timerRing')) $('timerRing').classList.toggle('urgent', state.timerValue <= 3 && state.timerValue > 0);
  publishOutputSnapshot();
  saveGameSession();
}

function createOutputSnapshot() {
  const snapshotBuilder = window.WCQOutputSnapshot;
  if (!snapshotBuilder || typeof snapshotBuilder.create !== 'function') return null;
  return snapshotBuilder.create(state, questionAnswer);
}

function publishOutputSnapshot() {
  try {
    const snapshot = createOutputSnapshot();
    if (!snapshot) return;
    if (outputChannel) outputChannel.postMessage({ channel: OUTPUT_CHANNEL_NAME, type: 'snapshot', snapshot });
    publishServerOutputSnapshot(snapshot);
  } catch (outputError) {}
}

function scheduleServerOutputPublish() {
  if (outputPublishInFlight || serverOutputPublishTimer || !pendingServerOutputSnapshot || !getOperatorKey()) return;
  const delay = Math.max(0, 1000 - (Date.now() - lastServerOutputSentAt));
  serverOutputPublishTimer = window.setTimeout(() => {
    serverOutputPublishTimer = 0;
    const snapshot = pendingServerOutputSnapshot;
    pendingServerOutputSnapshot = null;
    if (!snapshot || !getOperatorKey()) return;
    outputPublishInFlight = true;
    lastServerOutputSentAt = Date.now();
    operatorApiFetch('/api/output-snapshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot }),
      signal: AbortSignal.timeout(4000)
    }).catch(() => {}).finally(() => {
      outputPublishInFlight = false;
      scheduleServerOutputPublish();
    });
  }, delay);
}

function publishServerOutputSnapshot(snapshot) {
  if (!getOperatorKey()) return;
  pendingServerOutputSnapshot = snapshot;
  scheduleServerOutputPublish();
}

function initOutputBroadcaster() {
  if (!outputChannel && typeof BroadcastChannel === 'function') {
    try {
      outputChannel = new BroadcastChannel(OUTPUT_CHANNEL_NAME);
      outputChannel.addEventListener('message', (event) => {
        const message = event && event.data;
        if (!message || message.channel !== OUTPUT_CHANNEL_NAME || message.type !== 'request-snapshot') return;
        publishOutputSnapshot();
      });
    } catch (outputError) {
      outputChannel = null;
    }
  }
  publishOutputSnapshot();
  window.setInterval(publishOutputSnapshot, 1000);
  try {
    const scoreCommands = new BroadcastChannel(STUDIO_SCORE_COMMAND_CHANNEL_NAME);
    scoreCommands.addEventListener('message', (event) => {
      const message = event && event.data;
      if (!message || message.channel !== STUDIO_SCORE_COMMAND_CHANNEL_NAME || message.type !== 'adjust-score') return;
      const id = String(message.id || '').slice(0, 100);
      const team = message.team;
      const delta = Number(message.delta);
      const reply = (ok, reason, scores) => scoreCommands.postMessage({
        channel: STUDIO_SCORE_COMMAND_CHANNEL_NAME,
        type: 'score-ack', id, ok, reason: reason || '', scores,
        team: ['girls', 'boys'].includes(team) ? team : '', delta: [-1, 1].includes(delta) ? delta : 0
      });
      if (!id || handledStudioScoreCommands.has(id)) return;
      handledStudioScoreCommands.add(id);
      if (handledStudioScoreCommands.size > 128) handledStudioScoreCommands.delete(handledStudioScoreCommands.values().next().value);
      if (!['girls', 'boys'].includes(team) || ![-1, 1].includes(delta)) {
        reply(false, 'أمر غير صالح');
        return;
      }
      if (!state.questions[state.currentIndex]) {
        reply(false, 'ابدأ جولة في لوحة اللعبة أولًا');
        return;
      }
      const before = team === 'girls' ? state.girlsScore : state.boysScore;
      try { applyPoint(team, delta); } catch (error) {
        reply(false, 'تعذر تطبيق النقطة');
        return;
      }
      const after = team === 'girls' ? state.girlsScore : state.boysScore;
      reply(after !== before, after === before ? 'وصل الفريق إلى الحد الأعلى للنقاط' : '', {
        girls: state.girlsScore, boys: state.boysScore
      });
    });
  } catch (outputError) {}
}

function stopTimer() {
  clearInterval(state.timerInterval);
  state.timerInterval = null;
  state.isTimerRunning = false;
  state.timerStartedAt = 0;
  if ($('startTimerBtn')) $('startTimerBtn').disabled = false;
}

function startTimer(options) {
  if (window.__Logger) window.__Logger.info('timer', 'بدء المؤقت', { duration: state.timerDuration });
  if (state.isTimerRunning || state.isRevealed) return;
  const preserveValue = Boolean(options && options.preserveValue);
  state.isTimerRunning = true;
  state.timerStartedAt = Date.now();
  $('startTimerBtn').disabled = true;
  if (!preserveValue) state.timerValue = state.timerDuration;
  updateTimer();
  playSound('tick', 0.25);
  state.timerInterval = setInterval(() => {
    state.timerValue -= 1;
    updateTimer();
    if (state.timerValue > 0 && state.timerValue <= 3) playSound('tick', 0.24);
    if (state.timerValue <= 0) {
      stopTimer();
      playSound('wrong', 0.35);
      showToast('انتهى الوقت — اكشف الإجابة!', 'TIME UP');
    }
    saveGameSession();
  }, 1000);
}
/* ═══ شريط شركاء البرنامج — يحافظ على نقطة التهيئة القديمة للتوافق ═══ */
function injectSponsor() {
  const html = '<div class="sponsor-strip partner-live-strip" role="group" aria-label="شركاء البرنامج"><div class="partner-live-item"><img src="/images/brand-qaddaha-app.png" alt=""><span><small>الشريك الترفيهي</small><strong>تطبيق قدها؟</strong></span></div><i aria-hidden="true"></i><div class="partner-live-item"><img src="/images/mytwinlogo.png" alt=""><span><small>الشريك الرقمي</small><strong>تطبيق My Twin</strong></span></div></div>';
  [['gameScreen', '.live-topbar'], ['resultsScreen', '.results-hero']].forEach((pair) => {
    const screen = document.getElementById(pair[0]);
    if (!screen) return;
    if (screen.querySelector('.sponsor-strip')) return;
    const anchor = screen.querySelector(pair[1]);
    if (!anchor) return;
    anchor.insertAdjacentHTML('afterend', html);
  });
}

function expandCaptainSlots() {
  $$('.captain-slots').forEach((host) => {
    const firstInput = host.querySelector('.captain-input');
    if (!firstInput) return;
    const team = firstInput.getAttribute('data-team');
    while (host.children.length < 5) {
      const slot = host.children[0].cloneNode(true);
      const idx = host.children.length;
      const inp = slot.querySelector('.captain-input');
      inp.value = '';
      inp.classList.remove('confirmed');
      inp.setAttribute('data-slot', String(idx));
      slot.querySelector('.captain-done').addEventListener('click', () => confirmCaptain(team, String(idx)));
      host.appendChild(slot);
    }
  });
}

function isFreeQuestion(q) {
  return !q || !Array.isArray(q.options) || q.options.length === 0;
}
function isVisualQuestion(q) {
  if (!q) return false;
  return [q.image, q.imageUrl, q.media, q.asset, q.visual, q.question].some((v) => typeof v === 'string' && /(^|\/)(public\/)?(flags|guess|name|landmarks|landmark|tourism|tourist|images)\/|\.(svg|png|jpe?g|webp)(\?|\/|$)|flagcdn\.com/i.test(v.trim()));
}
function visualCandidates(q) {
  const raw = [q.image, q.imageUrl, q.media, q.asset, q.visual, q.question].find((v) => typeof v === 'string' && v.trim());
  if (!raw) return [];
  let value = raw.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  value = value.replace(/^\/?public\//i, '/');
  if (!value.startsWith('/') && !/^https?:\/\//i.test(value)) value = '/' + value;
  const match = value.match(/(?:^|\/)flags\/([a-z]{2})\.(?:svg|png)$/i) || value.match(/flagcdn\.com\/[^/]+\/([a-z]{2})\.png/i);
  if (match) return [...new Set([`/flags/${match[1].toLowerCase()}.svg`, value, `https://flagcdn.com/w640/${match[1].toLowerCase()}.png`])];
  return [value];
}
function setQuestionVisual(q) {
  const node = $('questionText');
  if (!node) return;
  node.classList.remove('question-media-host', 'is-flag-visual', 'is-landmark-visual');
  node.innerHTML = '';
  if (!isVisualQuestion(q)) { node.textContent = q?.question || '—'; return; }
  const sources = visualCandidates(q);
  const figure = document.createElement('figure'); figure.className = 'question-visual-frame';
  const img = document.createElement('img'); img.alt = 'صورة السؤال'; img.loading = 'eager'; img.decoding = 'async'; img.draggable = false;
  const caption = document.createElement('figcaption');
  const isFlag = /(?:^|\/)flags\/[a-z]{2}\.(?:svg|png)$|flagcdn\.com/i.test(sources[0] || '');
  node.classList.add('question-media-host', isFlag ? 'is-flag-visual' : 'is-landmark-visual');
  const isName = /(?:^|\/)name\//i.test(sources[0] || '') || /خمن\s*الاسم/i.test(String(q.category || ''));
  const isGuess = /(?:^|\/)guess\//i.test(sources[0] || '') || /خمن\s*(?:الدولة|المدينة)/i.test(String(q.category || ''));
  caption.textContent = isFlag ? '🏳️ حدّد الدولة من العلم' : isName ? '🔤 خمن الاسم من الصورة' : isGuess ? '🧩 خمن الدولة أو المدينة' : '🗺️ حدّد المعلم أو الوجهة';
  let i = 0; img.onerror = () => { if (i < sources.length) img.src = sources[i++]; else { img.remove(); figure.insertAdjacentHTML('afterbegin', '<div class="question-media-error"><b>تعذر تحميل صورة السؤال</b><small>تحقق من مسار الوسائط</small></div>'); } };
  figure.append(img, caption); node.appendChild(figure); if (sources[0]) img.src = sources[i++];
}
function questionAnswer(q) {
  if (q?.answer) return String(q.answer).trim();
  if (q?.correctAnswer) return String(q.correctAnswer).trim();
  if (Array.isArray(q?.options) && q.options.length) return String(q.options[q.correctIndex ?? 0] || q.options[0] || '').trim();
  return '';
}
/* ═══ عرض السؤال والإجابة المخفية ═══ */
function renderQuestion(options) {
  const restoring = Boolean(options && options.restore);
  if (window.__Logger) {
    const q = state.questions[state.currentIndex];
    window.__Logger.info('game', `عرض السؤال ${state.currentIndex + 1}`, { category: q?.category, index: state.currentIndex + 1 });
  }
  const q = state.questions[state.currentIndex];
  if (!q) return;
  stopTimer();
  if (!restoring) {
    state.isRevealed = false;
    state.timerValue = state.timerDuration;
  }
  updateTimer();
  updateScores();
  $('roundProgress').textContent = String(state.currentIndex + 1).padStart(2, '0') + ' / ' + String(state.questions.length).padStart(2, '0');
  $('questionCounter').textContent = 'السؤال ' + String(state.currentIndex + 1).padStart(2, '0') + ' / ' + String(state.questions.length).padStart(2, '0');
  $('questionNumber').textContent = String(state.currentIndex + 1).padStart(2, '0');
  $('categoryBadge').textContent = (categoryEmoji[q.category] || '◈') + ' ' + (q.category || 'اختيارات متنوعة');
  /* __FLAG_RENDER_CALL_FIXED__ */ setQuestionVisual(q);
  $('answerText').textContent = state.isRevealed ? (q.source === 'random-host' ? '🎤 إجابة حرة' : (questionAnswer(q) || '🎤 إجابة حرة — الحكم للمضيف')) : '—';
  $('explanationText').textContent = state.isRevealed ? (q.source === 'random-host' ? 'إجابة حرة يحددها المضيف أثناء البث.' : (q.explanation || (questionAnswer(q) ? 'الإجابة الصحيحة: ' + questionAnswer(q) : 'معلومة إضافية للمقدم.'))) : '—';
  $('answerReveal').classList.toggle('hidden', !state.isRevealed);
  $('revealBtn').disabled = state.isRevealed;
  $('nextBtn').disabled = false;
  $('sourceBadge').textContent = q.source === 'ai' ? 'AI BANK READY' : 'LOCAL BANK READY';
  $('questionSource').textContent = q.source === 'ai' ? 'AUTO-SAVED / AI' : 'AUTO-SAVED';
  const grid = $('optionsGrid');
  grid.innerHTML = '';
  const pill = document.createElement('div');
  pill.className = 'think-pill';
  pill.textContent = q.source === 'random-host'
    ? '🎙️ سؤال عشوائي من المضيف — إجابة حرة عند «كشف الإجابة»'
    : (isFreeQuestion(q)
      ? '⚡ سؤال سرعة — إجابة حرة، الحكم للمضيف'
      : '🤔 فكّروا جيدا… الإجابة الصحيحة تظهر عند «كشف الإجابة»');
  grid.appendChild(pill);
  const card = document.querySelector('.question-card');
  if (card) {
    card.classList.remove('enter');
    void card.offsetWidth;
    card.classList.add('enter');
  }
  $$('.gift-button').forEach((b) => b.classList.remove('is-active'));
  $('activeGiftBanner').classList.toggle('hidden', !state.activeGift);
  if (state.activeGift) {
    const activeButton = $$('.gift-button').find((button) => button.dataset.gift === state.activeGift);
    if (activeButton) activeButton.classList.add('is-active');
    if ($('activeGiftText')) $('activeGiftText').textContent = 'هدية محفوظة — اختر الفريق لإكمالها';
  }
}

function revealAnswer() {
  if (window.__Logger) window.__Logger.info('game', 'كشف الإجابة', { questionIndex: state.currentIndex });
  if (state.isRevealed) return;
  const q = state.questions[state.currentIndex];
  if (!q) return;
  state.isRevealed = true;
  stopTimer();
  const answer = questionAnswer(q);
  $('answerText').textContent = q.source === 'random-host' ? '🎤 إجابة حرة' : (answer || '🎤 إجابة حرة — الحكم للمضيف');
  $('explanationText').textContent = q.source === 'random-host' ? 'إجابة حرة يحددها المضيف أثناء البث.' : (q.explanation || (answer ? 'الإجابة الصحيحة: ' + answer : 'معلومة إضافية للمقدم.'));
  $('answerReveal').classList.remove('hidden');
  $('answerReveal').classList.add('reveal-anim');
  $('revealBtn').disabled = true;
  saveGameSession();
  publishOutputSnapshot();
}

/* ═══ نظام الهدايا والدروع ═══ */
function closeGiftBanner() {
  state.activeGift = null;
  $('activeGiftBanner').classList.add('hidden');
  $$('.gift-button').forEach((b) => b.classList.remove('is-active'));
  saveGameSession();
}

function selectGift(gift) {
  if (window.__Logger) window.__Logger.info('gift', `اختيار هدية: ${gift}`, { gift });
  state.activeGift = gift;
  $$('.gift-button').forEach((b) => b.classList.toggle('is-active', b.dataset.gift === gift));
  saveGameSession();
  if (gift === 'galaxy' || gift === 'wheel' || gift === 'heart' || gift === 'donut' || gift === 'corgi') {
    const tipMap = {
      heart: 'اختر الفريق لتفعيل درع الحماية',
      donut: 'اختر الفريق المستفيد (+1 جولة)',
      corgi: 'اختر الفريق المستفيد (+10 جولات)',
      galaxy: 'اختر الفريق (+50 جولة)',
      wheel: 'اختر الفريق (+100 جولة)'
    };
    $('activeGiftText').textContent = tipMap[gift];
    $('activeGiftBanner').classList.remove('hidden');
    playSound('tick', 0.28);
    return;
  }
  if (gift === 'rose') {
    subtractPoint('boys', true, 5);
    playSound('gift-rose', 0.6);
  } else if (gift === 'tiktok') {
    subtractPoint('girls', true, 5);
    playSound('gift-tiktok', 0.6);
  } else if (gift === 'cat') {
    state.boysRounds += 1;
    state.girlsScore = 0;
    state.boysScore = 0;
    playSound('gift-cat', 0.65);
    showToast('+1 جولة لفريق الشباب', 'GIFT LOCKED');
    updateScores();
  } else if (gift === 'crown') {
    state.boysRounds += 10;
    state.girlsScore = 0;
    state.boysScore = 0;
    playSound('gift-crown', 0.65);
    showToast('+10 جولات لفريق الشباب', 'GIFT LOCKED');
    updateScores();
  }
  setTimeout(() => {
    state.activeGift = null;
    $$('.gift-button').forEach((b) => b.classList.remove('is-active'));
  }, 450);
}

function resolveGift(team) {
  const gift = state.activeGift;
  if (!gift) return;
  if (gift === 'heart') {
    if (team === 'girls') state.shieldGirls = true;
    else state.shieldBoys = true;
    playSound('gift-heart', 0.7);
    showToast('درع الحماية لفريق ' + (team === 'girls' ? 'البنات' : 'الشباب'), 'PROTECTION ON');
    closeGiftBanner();
    updateScores();
    return;
  }
  if (gift === 'donut') {
    if (team === 'girls') state.girlsRounds += 1;
    else state.boysRounds += 1;
    state.girlsScore = 0;
    state.boysScore = 0;
    playSound(team === 'girls' ? 'gift-donut' : 'gift-cat', 0.65);
    showToast('+1 جولة لفريق ' + (team === 'girls' ? 'البنات' : 'الشباب'), 'GIFT LOCKED');
    closeGiftBanner();
    updateScores();
    return;
  }
  if (gift === 'corgi') {
    if (team === 'girls') state.girlsRounds += 10;
    else state.boysRounds += 10;
    state.girlsScore = 0;
    state.boysScore = 0;
    playSound(team === 'girls' ? 'gift-corgi' : 'gift-crown', 0.65);
    showToast('+10 جولات لفريق ' + (team === 'girls' ? 'البنات' : 'الشباب'), 'GIFT LOCKED');
    closeGiftBanner();
    updateScores();
    return;
  }
  const addAmount = gift === 'galaxy' ? 50 : 100;
  if (team === 'girls') {
    state.girlsRounds += addAmount;
    playSound('girls-wheel', 0.7);
  } else {
    state.boysRounds += addAmount;
    playSound('boys-wheel', 0.7);
  }
  showToast('+' + addAmount + ' جولة لفريق ' + (team === 'girls' ? 'البنات' : 'الشباب'), 'GIFT LOCKED');
  state.girlsScore = 0;
  state.boysScore = 0;
  closeGiftBanner();
  updateScores();
}

function subtractPoint(team, viaGift, amount) {
const amt = Math.max(1, Number(amount) || 1);
  if ((team === 'girls' && state.shieldGirls) || (team === 'boys' && state.shieldBoys)) {
    playSound('gift-heart', 0.4);
    showToast('فريق ' + (team === 'girls' ? 'البنات' : 'الشباب') + ' محمي بالدرع', 'SHIELD ACTIVE');
    return;
  }
  if (team === 'girls') state.girlsScore = Math.max(-30, state.girlsScore - amt);
  else state.boysScore = Math.max(-30, state.boysScore - amt);
  updateScores();
  if (viaGift) { burstAt(team === 'girls' ? 'boys' : 'girls'); playSound('wrong', 0.4); showToast('−' + amt + ' نقاط من فريق ' + (team === 'girls' ? 'البنات' : 'الشباب'), 'GIFT HIT'); }
else playSound('wrong', 0.25);
}

/* ═══ قصاصات النقاط الموجهة (بنات = الجانب الأيمن، شباب = الجانب الأيسر) ═══ */
function burstAt(team) {
  const isGirls = team === 'girls';
  const W = window.innerWidth;
  const H = window.innerHeight;
  const colors = isGirls
    ? ['#ff4f9a', '#ff83bd', '#ffd36e', '#ffffff']
    : ['#35e6f7', '#5de2ff', '#ffd36e', '#ffffff'];
  const dir = isGirls ? -1 : 1; // البنات يتحركن للداخل من اليمين، الشباب من اليسار
  for (let i = 0; i < 40; i++) {
    const bit = document.createElement('i');
    bit.className = 'point-bit-direct';
    // يبدأ داخل شريط ضيق عند حافة الجانب الخاص بالفريق
    const edgeOffset = 12 + Math.random() * 70;
    const startX = isGirls ? W - edgeOffset : edgeOffset;
    const startY = H * (0.12 + Math.random() * 0.7);
    bit.style.left = startX + 'px';
    bit.style.top = startY + 'px';
    bit.style.background = colors[i % colors.length];
    document.body.appendChild(bit);
    // حركة أفقية قصيرة للداخل فيبقى القصاص في جانبه، وسقوط للأسفل
    const driftX = dir * (30 + Math.random() * 130);
    const driftY = 60 + Math.random() * 220;
    const rot = Math.random() * 720 - 360;
    const dur = 1100 + Math.random() * 600;
    const done = (function (b) { return function () { b.remove(); }; })(bit);
    if (bit.animate) {
      bit.animate([
        { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + (driftX * 0.5) + 'px), calc(-50% - ' + (30 + Math.random() * 50) + 'px)) scale(1.1) rotate(' + (rot * 0.5) + 'deg)', opacity: 1, offset: 0.3 },
        { transform: 'translate(calc(-50% + ' + driftX + 'px), calc(-50% + ' + driftY + 'px)) scale(.3) rotate(' + rot + 'deg)', opacity: 0 }
      ], { duration: dur, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = done;
    } else {
      setTimeout(done, 1300);
    }
  }
}

function applyPoint(team, points) {
  if (!points) points = 1;
  if (team === 'girls') {
    state.girlsScore = Math.max(-30, Math.min(30, state.girlsScore + points));
  } else {
    state.boysScore = Math.max(-30, Math.min(30, state.boysScore + points));
  }
  updateScores();
  playSound('correct', 0.28);
  burstAt(team);
if (points >= 5) { fireConfetti(); playSound('celebration', 0.5); }
  if (state.girlsScore >= 30 || state.boysScore >= 30) {
    showToast('اكتملت 30 نقطة! اضغط «الجولة التالية»', 'ROUND READY');
  }
}

/* جسر رسمي لميزات السباق والطبقات الخارجية */
window.playSound = playSound;
window.applyPoint = applyPoint;
function stopSound(key, fadeMs) {
  const ctx = getCtx();
  const src = activeSources[key];
  if (!ctx || !src) return;
  try {
    const nowSec = ctx.currentTime;
    const fade = Math.max(0.02, (fadeMs == null ? 80 : fadeMs) / 1000);
    const g = src._wcqGain;
    src.onended = null;
    if (g) {
      g.gain.cancelScheduledValues(nowSec);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), nowSec);
      g.gain.exponentialRampToValueAtTime(0.0001, nowSec + fade);
    }
    src.stop(nowSec + fade + 0.02);
    delete activeSources[key];
  } catch (e) {}
}
window.stopSound = stopSound;
window.WCQ_AUDIO = {
  available: function () { return Boolean(getCtx()); },
  enabled: function () { return Boolean(state.soundEnabled); },
  playKey: function (key, volume, cbs) {
    if (!state.soundEnabled) { if (cbs && cbs.onEnd) cbs.onEnd(); return; }
    unlockAudio();
    const ctx = getCtx();
    if (!ctx) { if (cbs && cbs.onFail) cbs.onFail(); return; }
    loadBuffer(key).then(function (buffer) {
      if (!buffer) { if (cbs && cbs.onFail) cbs.onFail(); return; }
      const ok = startBuffer(key, buffer, volume == null ? 0.9 : volume, cbs && cbs.onEnd);
      if (!ok && cbs && cbs.onFail) cbs.onFail();
    });
  },
  stopKey: function (key) { stopSound(key); }
};

/* ═══ إنهاء الجولة مع دعم X2 ═══ */
function finishRound() {
  if (window.__Logger) window.__Logger.info('game', 'إنهاء الجولة', { girls: state.girlsScore, boys: state.boysScore });
  stopTimer();
  const card = document.querySelector('.question-card');
  if (card) {
    card.classList.remove('round-sweep-host');
    void card.offsetWidth;
    card.classList.add('round-sweep-host');
  }
  let winnerMsg = 'تعادل رائع بين الفريقين';
  const multiplier = state.x2Active ? 2 : 1;
  playSound('round-complete', 0.55);
  if (state.girlsScore >= 30 || (state.girlsScore > state.boysScore && state.girlsScore > 0)) {
    state.girlsRounds += multiplier;
    winnerMsg = 'فوز فريق البنات' + (multiplier > 1 ? ' (×2!)' : '');
    playSequential(['girls-round', 'boys-lose']);
  } else if (state.boysScore >= 30 || (state.boysScore > state.girlsScore && state.boysScore > 0)) {
    state.boysRounds += multiplier;
    winnerMsg = 'فوز فريق الشباب' + (multiplier > 1 ? ' (×2!)' : '');
    playSequential(['boys-round', 'girls-lose']);
  } else {
    playSound('girls-round', 0.35);
  }
  state.x2Active = false;
  updateScores();
  $('roundEndNumber').textContent = 'الجولة ' + state.roundNumber;
  $('roundEndWinner').textContent = winnerMsg;
  $('roundEndGirlsScore').textContent = state.girlsScore;
  $('roundEndBoysScore').textContent = state.boysScore;
  $('roundEndOverlay').classList.remove('hidden');
  fireConfetti();
  state.shieldGirls = false;
  state.shieldBoys = false;
  state.girlsScore = 0;
  state.boysScore = 0;
  updateScores();
}

async function continueAfterRound() {
  if (state.isContinuingRound || state.isLoadingMore) return;
  state.isContinuingRound = true;
  const continueBtn = $('roundEndContinueBtn');
  if (continueBtn) continueBtn.disabled = true;
  try {
    $('roundEndOverlay').classList.add('hidden');

    if (state.randomRoundActive && state.randomRoundReturn) {
      const restore = state.randomRoundReturn;
      state.randomRoundActive = false;
      state.randomRoundReturn = null;
      state.mode = restore.mode;
      state.questions = restore.questions;
      state.fullShowRounds = restore.fullShowRounds;
      state.currentRoundIndex = restore.currentRoundIndex;
      state.currentIndex = Math.min(restore.resumeIndex, Math.max(0, state.questions.length - 1));
      state.roundNumber = restore.roundNumber;
      state.isRevealed = false;
      updateScores();
      renderQuestion();
      startTimer();
      showToast('عدنا إلى مسار العرض الأساسي', 'RANDOM ROUND COMPLETE');
      return;
    }

    state.roundNumber += 1;

    // في العرض الكامل قد توجد جولة فارغة بسبب فشل مؤقت في جلب دفعة الأسئلة؛
    // تخطَّ الجولات الفارغة بدل عرض شاشة سؤال بلا محتوى.
    if (state.mode === 'fullshow') {
      let nextRoundIndex = state.currentRoundIndex + 1;
      while (nextRoundIndex < state.fullShowRounds.length &&
             (!Array.isArray(state.fullShowRounds[nextRoundIndex].questions) ||
              !state.fullShowRounds[nextRoundIndex].questions.length)) {
        nextRoundIndex += 1;
      }
      if (nextRoundIndex < state.fullShowRounds.length && state.fullShowRounds[nextRoundIndex].questions.length) {
        state.currentRoundIndex = nextRoundIndex;
        state.questions = state.fullShowRounds[nextRoundIndex].questions;
        state.currentIndex = 0;
        updateScores();
        renderQuestion();
        startTimer();
        showToast('نبدأ الجولة ' + state.roundNumber, 'NEXT ROUND');
        return;
      }
    }

    // عند انتهاء الجولات المحفوظة، حمّل دفعة جديدة ثم اعرض أول سؤال منها.
    await loadMoreQuestions();
  } finally {
    state.isContinuingRound = false;
    if (continueBtn) continueBtn.disabled = false;
  }
}

function nextQuestion() {
  if (!state.isRevealed) {
    showToast('اكشف الإجابة أولا ثم انتقل', 'HOST TIP');
    return;
  }
  if (state.currentIndex < state.questions.length - 1) {
    state.currentIndex += 1;
    renderQuestion();
    startTimer();
  } else {
    loadMoreQuestions();
  }
}
async function startRandomRound() {
  if (state.randomRoundActive || state.isLoadingMore || !state.questions.length) return;
  const returnState = {
    mode: state.mode,
    questions: state.questions,
    fullShowRounds: state.fullShowRounds,
    currentRoundIndex: state.currentRoundIndex,
    resumeIndex: Math.min(state.currentIndex + 1, state.questions.length - 1),
    roundNumber: state.roundNumber
  };
  const avoid = state.questionHistory.concat(state.questions.map((question) => question.question)).slice(-250);
  state.isLoadingMore = true;
  stopTimer();
  showLoading('نجهز جولة عشوائية خارج المقرر...');
  try {
    const randomQuestions = await fetchQuestions({ category: 'اختيارات متنوعة', difficulty: 'متدرج', count: 5, avoid });
    if (!randomQuestions.length) {
      showToast('تعذر تجهيز الجولة العشوائية — لم يتغير العرض', 'RANDOM ROUND');
      return;
    }
    state.randomRoundReturn = returnState;
    state.randomRoundActive = true;
    state.mode = 'single';
    state.questions = randomQuestions;
    state.fullShowRounds = [];
    state.currentRoundIndex = 0;
    state.currentIndex = 0;
    state.roundNumber = returnState.roundNumber + 1;
    state.isRevealed = false;
    renderQuestion();
    startTimer();
    saveGameSession();
    fireConfetti();
    showToast('بدأت جولة عشوائية من 5 أسئلة خارج المقرر', 'RANDOM ROUND');
  } finally {
    hideLoading();
    state.isLoadingMore = false;
  }
}
const raceState = { active: false, seconds: 60, timer: null, girls: 0, boys: 0, autoTeam: 'girls', auto: true, connected: false };
function raceOverlay() {
  let el = document.getElementById('giftRaceOverlay');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'giftRaceOverlay';
  el.className = 'gift-race-overlay hidden';
  el.innerHTML = '<div class="gift-race-card" dir="rtl"><div class="gift-race-head"><span>LIVE GIFT RACE</span><button id="closeGiftRace" type="button">×</button></div><h2>سباق الهدايا</h2><div class="gift-race-timer" id="giftRaceTimer">60</div><div class="gift-race-teams"><section class="gift-race-team gift-race-girls"><b>البنات</b><strong id="giftRaceGirls">0</strong><label>إدخال يدوي<input id="giftRaceGirlsInput" type="number" min="0" inputmode="numeric" value="0"></label><button id="giftRaceGirlsAdd" type="button">+ هدية</button></section><div class="gift-race-vs">VS</div><section class="gift-race-team gift-race-boys"><b>الشباب</b><strong id="giftRaceBoys">0</strong><label>إدخال يدوي<input id="giftRaceBoysInput" type="number" min="0" inputmode="numeric" value="0"></label><button id="giftRaceBoysAdd" type="button">+ هدية</button></section></div><div class="gift-race-controls"><span id="giftRaceConnection">وضع يدوي — اربط TikTok للتحديث المباشر</span><button id="giftRaceAutoTeam" type="button">التلقائي: البنات</button><button id="giftRaceFinish" type="button">إنهاء السباق</button></div><p class="gift-race-note">في الوضع التلقائي تُسجّل الهدايا الواردة للفريق المحدد. غيّر الفريق عند الحاجة من الزر.</p></div>';
  document.body.appendChild(el);
  $('closeGiftRace').addEventListener('click', finishGiftRace);
  $('giftRaceFinish').addEventListener('click', finishGiftRace);
  $('giftRaceGirlsAdd').addEventListener('click', () => addRaceGift('girls', 1));
  $('giftRaceBoysAdd').addEventListener('click', () => addRaceGift('boys', 1));
  $('giftRaceGirlsInput').addEventListener('input', (event) => { raceState.girls = Math.max(0, Number(event.target.value) || 0); renderGiftRace(); });
  $('giftRaceBoysInput').addEventListener('input', (event) => { raceState.boys = Math.max(0, Number(event.target.value) || 0); renderGiftRace(); });
  $('giftRaceAutoTeam').addEventListener('click', () => { raceState.autoTeam = raceState.autoTeam === 'girls' ? 'boys' : 'girls'; $('giftRaceAutoTeam').textContent = 'التلقائي: ' + (raceState.autoTeam === 'girls' ? 'البنات' : 'الشباب'); });
  return el;
}
function renderGiftRace() {
  const el = raceOverlay();
  $('giftRaceGirls').textContent = String(raceState.girls);
  $('giftRaceBoys').textContent = String(raceState.boys);
  $('giftRaceGirlsInput').value = String(raceState.girls);
  $('giftRaceBoysInput').value = String(raceState.boys);
  $('giftRaceTimer').textContent = String(Math.max(0, raceState.seconds)).padStart(2, '0');
  $('giftRaceConnection').textContent = raceState.connected ? 'TikTok متصل — تلقائي: ' + (raceState.autoTeam === 'girls' ? 'البنات' : 'الشباب') + ' — الهدايا الواردة تُحسب مباشرة' : 'وضع يدوي — اربط TikTok للتحديث المباشر';
  el.classList.remove('hidden');
}
function addRaceGift(team, count) {
  if (!raceState.active) return;
  const n = Math.max(1, Number(count) || 1);
  raceState[team] += n;
  renderGiftRace();
}
function startGiftRace() {
  if (raceState.active) return;
  raceState.active = true; raceState.seconds = 60; raceState.girls = 0; raceState.boys = 0; raceState.auto = true;
  renderGiftRace();
  raceState.timer = window.setInterval(() => { raceState.seconds -= 1; renderGiftRace(); if (raceState.seconds <= 0) finishGiftRace(); }, 1000);
  playSound('speed', 0.7);
}
function finishGiftRace() {
  if (!raceState.active && document.getElementById('giftRaceOverlay')?.classList.contains('hidden')) return;
  raceState.active = false;
  if (raceState.timer) window.clearInterval(raceState.timer);
  raceState.timer = null;
  const winner = raceState.girls === raceState.boys ? 'تعادل مثير' : (raceState.girls > raceState.boys ? 'فوز البنات' : 'فوز الشباب');
  if (document.getElementById('giftRaceOverlay')) document.getElementById('giftRaceOverlay').classList.add('hidden');
  showToast(winner + ' — ' + raceState.girls + ' مقابل ' + raceState.boys, 'GIFT RACE COMPLETE');
  if (raceState.girls !== raceState.boys) fireConfetti();
}
function receiveLiveGiftForRace(payload) {
  if (raceState.active && raceState.auto && raceState.connected) addRaceGift(raceState.autoTeam, payload.count || 1);
}
function updateRaceConnection(status) {
  raceState.connected = Boolean(status && status.connected);
  if (raceState.active) renderGiftRace();
}

async function loadMoreQuestions() {
  if (state.isLoadingMore) return;
  state.isLoadingMore = true;
  showLoading('نحمّل أسئلة جديدة — الجولة مستمرة...');
  try {
    const avoidList = state.questionHistory.concat(state.questions.map((qq) => qq.question)).slice(-150);
    const qs = await fetchQuestions({ category: 'اختيارات متنوعة', difficulty: 'متوسط', count: 10, avoid: avoidList });
    if (qs.length > 0) {
      state.questions = state.questions.concat(qs);
      state.questionHistory = state.questionHistory.concat(qs.map((qq) => qq.question)).slice(-400);
      saveHistory();
      state.currentIndex += 1;
      renderQuestion();
      startTimer();
      showToast('تمت إضافة ' + qs.length + ' أسئلة — الجولة مستمرة', 'BANK LOADED');
    } else {
      showToast('لا أسئلة إضافية — اضغط «الجولة التالية»', 'SHOW CONTROL');
    }
  } catch (err) {
    showToast('تعذر التحميل — اضغط «الجولة التالية»', 'SHOW CONTROL');
  }
  hideLoading();
  state.isLoadingMore = false;
}
/* ═══ صفحة النتائج والفائزين ═══ */
function showResults() {
  stopTimer();
  showScreen('resultsScreen');
  $('finalGirlsScore').textContent = state.girlsRounds;
  $('finalBoysScore').textContent = state.boysRounds;
  const w = $('winnerText');
  let winSound = null;
  let team = null;
  if (state.girlsRounds > state.boysRounds) {
    w.textContent = 'فريق البنات فاز!';
    w.style.color = 'var(--pink-hot)';
    winSound = 'girls-win';
    team = 'girls';
  } else if (state.boysRounds > state.girlsRounds) {
    w.textContent = 'فريق الشباب فاز!';
    w.style.color = 'var(--cyan)';
    winSound = 'boys-win';
    team = 'boys';
  } else {
    w.textContent = 'تعادل أبطال الليلة';
    w.style.color = 'var(--gold-hot)';
    team = 'draw';
  }
  showWinnerLights(team);
  // ⛔ NO playSound('end') here — disabled per host request
  if (winSound && state.soundEnabled) playSound(winSound, 0.85);
  fireConfetti();
  saveGameSession();
}

function fireConfetti() {
  const canvas = $('confettiCanvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const palette = ['#f45ca0', '#5de2ff', '#ffd36e', '#64ecad', '#917aff'];
  const particles = Array.from({ length: 105 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * 100,
    size: 3 + Math.random() * 5,
    speed: 2 + Math.random() * 3.5,
    drift: (Math.random() - 0.5) * 2.6,
    spin: Math.random() * 6.28,
    color: palette[Math.floor(Math.random() * palette.length)],
    alpha: 1
  }));
  let frameCount = 0;
  const animateLoop = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let anyActive = false;
    particles.forEach((p) => {
      if (p.alpha <= 0) return;
      anyActive = true;
      p.y += p.speed;
      p.x += p.drift;
      p.spin += 0.08;
      p.alpha -= 0.006;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size * 1.5, p.size);
      ctx.restore();
    });
    if (anyActive && frameCount < 260) {
      frameCount += 1;
      requestAnimationFrame(animateLoop);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
  animateLoop();
}

function bits(count, colorsArr) {
  let outputStr = '';
  for (let k = 0; k < count; k++) {
    const leftPos = Math.random() * 100;
    const delayVal = Math.random() * 1.8;
    const durVal = 2.2 + Math.random() * 1.8;
    const szVal = 6 + Math.random() * 8;
    outputStr += '<i style="left:' + leftPos + '%;width:' + szVal + 'px;height:' + (szVal * 1.45) + 'px;background:' + colorsArr[k % colorsArr.length] + ';animation-delay:' + delayVal + 's;animation-duration:' + durVal + 's"></i>';
  }
  return outputStr;
}

function showWinnerLights(teamType) {
  let overlayEl = document.getElementById('winnerLightsOverlay');
  if (!overlayEl) {
    overlayEl = document.createElement('div');
    overlayEl.id = 'winnerLightsOverlay';
    document.body.appendChild(overlayEl);
  }
  const isGirlsTeam = teamType === 'girls';
  const isBoysTeam = teamType === 'boys';
  const imgPath = isGirlsTeam ? '/images/girls.jpg' : isBoysTeam ? '/images/boys.jpg' : '/images/logo.png';
  const titleTxt = isGirlsTeam ? 'فريق البنات' : isBoysTeam ? 'فريق الشباب' : 'تعادل أبطال الليلة';
  const clrArr = isGirlsTeam
    ? ['#ff4f9a', '#ff83bd', '#ffd36e', '#ffffff']
    : isBoysTeam
      ? ['#35e6f7', '#5de2ff', '#ffd36e', '#ffffff']
      : ['#ffd36e', '#fff0a4', '#ff83bd', '#5de2ff'];
  overlayEl.className = 'winner-lights ' + (isGirlsTeam ? 'girls' : isBoysTeam ? 'boys' : 'draw');
  overlayEl.innerHTML = '<div class="wl-rays"></div><div class="wl-confetti">' + bits(38, clrArr) + '</div><div class="wl-card"><img src="' + imgPath + '" alt=""><strong>' + escapeHtml(titleTxt) + '</strong><span>WINNER NIGHT</span></div>';
  clearTimeout(showWinnerLights.tmout);
  showWinnerLights.tmout = setTimeout(() => {
    overlayEl.classList.add('out');
    setTimeout(() => {
      if (overlayEl && overlayEl.parentNode) overlayEl.remove();
    }, 700);
  }, 5200);
}

/* ═══ الكباتن وكشفهم بالأشعة ═══ */
function confirmCaptain(teamKey, slotIdx) {
  const inputEl = document.querySelector('.captain-input[data-team="' + teamKey + '"][data-slot="' + slotIdx + '"]');
  if (!inputEl) return;
  const captainName = inputEl.value.trim();
  if (!captainName) {
    showToast('اكتب اسم الكابتن أولا', 'HOST TIP');
    return;
  }
  inputEl.value = captainName;
  inputEl.classList.add('confirmed');
  state.captains[teamKey][slotIdx] = captainName;
  saveGameSession();
  publishOutputSnapshot();
  showCaptainReveal(captainName, teamKey);
  playSound(teamKey === 'girls' ? 'girls-captin' : 'boys-captin', 0.8);
}

function showCaptainReveal(nameStr, teamKey) {
  const overlayBox = $('captainRevealOverlay');
  if (!overlayBox) return;
  const girlSide = teamKey === 'girls';
  const picUrl = girlSide ? '/images/girls.jpg' : '/images/boys.jpg';
  const huePalette = girlSide
    ? ['#ff4f9a', '#ff83bd', '#ffd36e', '#ffffff']
    : ['#35e6f7', '#5de2ff', '#ffd36e', '#ffffff'];
  overlayBox.classList.remove('hidden', 'team-girls', 'team-boys');
  overlayBox.classList.add(girlSide ? 'team-girls' : 'team-boys');
  overlayBox.innerHTML =
    '<div class="cr-rays"></div>' +
    '<div class="cr-confetti">' + bits(30, huePalette) + '</div>' +
    '<div class="cr-card">' +
      '<img class="cr-team-img" src="' + picUrl + '" alt="">' +
      '<span class="captain-reveal-kicker">ON AIR CAPTAIN</span>' +
      '<h2>' + escapeHtml(nameStr) + '</h2>' +
    '</div>';
  clearTimeout(showCaptainReveal.tmout);
  showCaptainReveal.tmout = setTimeout(() => overlayBox.classList.add('hidden'), 10000);
}

/* ═══ زر X2 ونافذة الانتباه ═══ */
function activateX2() {
  state.x2Active = true;
  playSound('celebration', 0.85);
  setTimeout(() => playSound('tick', 0.6), 300);
  showX2AttentionOverlay();
}

function showX2AttentionOverlay() {
  let x2Overlay = document.getElementById('x2AttentionOverlay');
  if (!x2Overlay) {
    x2Overlay = document.createElement('div');
    x2Overlay.id = 'x2AttentionOverlay';
    document.body.appendChild(x2Overlay);
  }
  const goldHues = ['#ffd36e', '#fff0a4', '#ff83bd', '#5de2ff', '#ffffff'];
  x2Overlay.className = 'x2-overlay active';
  x2Overlay.innerHTML =
    '<div class="x2-rays"></div>' +
    '<div class="x2-confetti">' + bits(40, goldHues) + '</div>' +
    '<div class="x2-card">' +
      '<div class="x2-badge">×2</div>' +
      '<h2>جولة X2</h2>' +
      '<p>جولة لمضاعفة النقاط تؤجل استخدام الدعم</p>' +
      '<button id="x2CloseBtn" type="button">إغلاق</button>' +
    '</div>';
  const dismissBtn = document.getElementById('x2CloseBtn');
  if (dismissBtn) dismissBtn.addEventListener('click', hideX2Overlay);
  x2Overlay.addEventListener('click', (evtObj) => {
    if (evtObj.target === x2Overlay) hideX2Overlay();
  });
  clearTimeout(showX2AttentionOverlay.tmout);
  showX2AttentionOverlay.tmout = setTimeout(hideX2Overlay, 6000);
}

function hideX2Overlay() {
  const refEl = document.getElementById('x2AttentionOverlay');
  if (!refEl) return;
  refEl.classList.add('out');
  setTimeout(() => {
    if (refEl && refEl.parentNode) refEl.remove();
  }, 700);
}

function createX2Button() {
  if (document.getElementById('x2RoundBtn')) return;
  const deckArea = document.querySelector('.score-actions') || document.querySelector('.control-deck');
  if (!deckArea) return;
  const actionBtn = document.createElement('button');
  actionBtn.id = 'x2RoundBtn';
  actionBtn.type = 'button';
  actionBtn.className = 'mini-control special-control x2-special-btn';
  actionBtn.innerHTML = '<span>✦</span> جولة X2';
  actionBtn.addEventListener('click', activateX2);
  deckArea.insertBefore(actionBtn, deckArea.firstChild);
}

/* ═══ حركة محيطية فقط ═══ */
function initActivity() {
  if ($('liveActivity')) return;
  const ambientLayer = document.createElement('div');
  ambientLayer.id = 'liveActivity';
  ambientLayer.innerHTML = '<div class="act-marquee"><span id="actMarqueeText"></span></div><div class="act-eq"><i></i><i></i><i></i><i></i><i></i></div>';
  document.body.appendChild(ambientLayer);
  const tickerMessages = ['🔥 اللايف مشتعل', '🎁 اسحب هدية الآن', '👧 البنات ضد الشباب 👦', '🛡️ درع الحماية جاهز', '🏆 من سيفوز الليلة؟', '⭐ فعّل الصوت للتفاعل الكامل'];
  $('actMarqueeText').textContent = (tickerMessages.join(' • ') + ' • ').repeat(3);
}

function initNewYearEffects() {
  ['setupScreen', 'gameScreen'].forEach((screenId) => {
    const screen = $(screenId);
    if (!screen || screen.querySelector('.new-year-layer')) return;
    const sparks = Array.from({ length: 18 }, (_, index) => '<i style="--spark-index:' + index + '"></i>').join('');
    const layer = document.createElement('div');
    layer.className = 'new-year-layer';
    layer.setAttribute('aria-hidden', 'true');
    const isHome = screenId === 'setupScreen';
    layer.innerHTML = '<div class="new-year-card ' + (isHome ? 'new-year-card-home' : 'new-year-card-question') + '"><div class="new-year-card-mark"><span>✦</span><b>2027</b></div><div class="new-year-card-copy"><strong>' + (isHome ? 'كريسماس · سنة جديدة' : 'ليلة الأسئلة 2027') + '</strong><small>' + (isHome ? 'احتفل ببداية موسم جديد من عالم التحديات' : 'مؤثر احتفالي خفيف لا يغطي السؤال أو أزرار التحكم') + '</small></div></div><div class="new-year-sparks">' + sparks + '</div>';
    screen.prepend(layer);
  });
}

/* ═══ جلب الأسئلة من السيرفر ═══ */
async function fetchQuestions(apiParams) {
  try {
    let jsonBody;
    const operatorKey = getOperatorKey();
    if (operatorKey) {
      const respObj = await operatorApiFetch('/api/questions?fresh=' + Date.now() + '-' + Math.random().toString(36).slice(2), {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({}, apiParams, { avoid: (apiParams.avoid || state.questionHistory.slice(-150)) }))
      });
      if (respObj.ok) jsonBody = await respObj.json();
    }
    if (!jsonBody) {
      // القراءة الآمنة لا تغيّر دورة منع التكرار، وتبقي بوابة المواجهة
      // قابلة للتشغيل بدون انتظار رفض مسار الكتابة المحمي.
      const params = new URLSearchParams({
        category: apiParams.category || 'اختيارات متنوعة',
        difficulty: apiParams.difficulty || 'متدرج',
        count: String(apiParams.count || 10)
      });
      // لا نرسل تاريخًا كبيرًا في رابط الهاتف؛ 40 قيمة كافية لتقليل
      // التكرار، وتمنع 414/فشل الشبكات عند وجود تاريخ طويل في localStorage.
      const fallbackAvoid = (apiParams.avoid || state.questionHistory).slice(-40);
      for (const avoided of fallbackAvoid) params.append('avoid', String(avoided));
      const fallback = await fetch('/api/questions-readonly?' + params.toString(), { cache: 'no-store' });
      if (!fallback.ok) throw new Error('Fallback unavailable');
      jsonBody = await fallback.json();
      setOperatorAuthStatus('وضع البنك المحلي الآمن يعمل؛ أضف مفتاح المشغل لتفعيل منع التكرار الدائم.', 'info');
    }
    let rawQs = Array.isArray(jsonBody.questions) ? jsonBody.questions : [];
    // إذا أفرغت الفلاتر الحالية البنك مؤقتًا، أعد المحاولة بخليط متوسط
    // حتى لا تنتقل الصفحة إلى شاشة فارغة رغم أن البنك نفسه متاح.
    if (!rawQs.length && apiParams.category !== 'اختيارات متنوعة') {
      const retryParams = new URLSearchParams({ category: 'اختيارات متنوعة', difficulty: 'متوسط', count: String(apiParams.count || 10) });
      const retry = await fetch('/api/questions-readonly?' + retryParams.toString(), { cache: 'no-store' });
      if (retry.ok) {
        const retryBody = await retry.json();
        rawQs = Array.isArray(retryBody.questions) ? retryBody.questions : [];
      }
    }
    if (!rawQs.length) throw new Error('Empty');
    return rawQs.map((item) => Object.assign({}, item, { source: item.source || 'bank' }));
  } catch (fetchErr) {
    return [];
  }
}

async function fetchAIQuestions(aiParams) {
  try {
    const aiResp = await operatorApiFetch('/api/generate?fresh=' + Date.now() + '-' + Math.random().toString(36).slice(2), {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({}, aiParams, { avoid: state.questionHistory.slice(-300) }))
    });
    if (!aiResp.ok) throw new Error('AI unavailable');
    const aiJson = await aiResp.json();
    const aiQs = Array.isArray(aiJson.questions) ? aiJson.questions : [];
    if (!aiQs.length) throw new Error('AI empty');
    return aiQs.map((entry) => Object.assign({}, entry, { source: 'ai' }));
  } catch (aiErr) {
    return [];
  }
}

const MIX_PLAN = [
  { title: 'الجولة 1', category: 'اختيارات متنوعة', difficulty: 'سهل', count: 10 },
  { title: 'الجولة 2', category: 'اختيارات متنوعة', difficulty: 'متوسط', count: 10 },
  { title: 'الجولة الذهبية', category: 'اختيارات متنوعة', difficulty: 'صعب', count: 10 }
];

function resetMatch() {
  state.currentIndex = 0;
  state.currentRoundIndex = 0;
  state.roundNumber = 1;
  state.girlsScore = 0;
  state.boysScore = 0;
  state.girlsRounds = 0;
  state.boysRounds = 0;
  state.shieldGirls = false;
  state.shieldBoys = false;
  state.x2Active = false;
}

async function resetQuestionCycle() {
  const button = $('resetQuestionCycleBtn');
  if (button) button.disabled = true;
  showLoading('نصفر الدورة ونجهز كل الفئات من البداية...');
  try {
    const response = await operatorApiFetch('/api/reset-cycle', { method: 'POST' });
    if (!response.ok) {
      showToast(response.status === 401 ? 'أدخل مفتاح المشغل أولًا لتصفير الدورة' : 'تعذر تصفير دورة الأسئلة', 'QUESTION CYCLE');
      return;
    }
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(SAVED_KEY);
    clearGameSession();
    state.questionHistory = [];
    state.questions = [];
    state.fullShowRounds = [];
    showToast('تم تصفير الدورة — كل الفئات جاهزة من البداية', 'QUESTION CYCLE');
    window.setTimeout(() => window.location.reload(), 500);
  } catch (error) {
    showToast('تعذر الاتصال لتصفير دورة الأسئلة', 'QUESTION CYCLE');
  } finally {
    hideLoading();
    if (button) button.disabled = false;
  }
}

async function aiSingleRound() {
  const chosenCat = $('category').value || 'اختيارات متنوعة';
  const chosenDiff = $('difficulty').value || 'متوسط';
  const chosenCnt = Math.max(3, Math.min(30, Number($('count').value) || 10));
  $('count').value = chosenCnt;
  showLoading('نولّد أسئلة AI جديدة خليط...');
  try {
    let generatedQs = await fetchAIQuestions({ category: chosenCat, difficulty: chosenDiff, count: chosenCnt });
    if (!generatedQs.length) generatedQs = await fetchQuestions({ category: chosenCat, difficulty: chosenDiff, count: chosenCnt });
    if (generatedQs.length > 0) {
      state.questions = generatedQs;
      state.fullShowRounds = [];
      state.mode = 'single';
      resetMatch();
      state.questionHistory = state.questionHistory.concat(generatedQs.map((gq) => gq.question)).slice(-400);
      saveHistory();
      saveQuestionSet(generatedQs, { category: chosenCat, difficulty: chosenDiff, source: generatedQs[0] ? generatedQs[0].source : 'local' });
      prepareGame();
      showToast(generatedQs[0] && generatedQs[0].source === 'ai' ? 'أسئلة AI جديدة — حُفظت تلقائيا' : 'تم السحب من البنك', 'STUDIO READY');
    } else {
      showToast('لا توجد أسئلة متاحة حاليا', 'SHOW CONTROL');
    }
  } catch (genErr) {
    showToast('تعذر تجهيز الجولة', 'SHOW CONTROL');
  }
  hideLoading();
}

async function aiFullShow() {
  state.fullShowRounds = [];
  showLoading('نولّد فصول اللايف بالـ AI...');
  try {
    for (let mi = 0; mi < MIX_PLAN.length; mi += 1) {
      $('loadingText').textContent = 'نجهز ' + MIX_PLAN[mi].title + ' — ' + (mi + 1) + ' / ' + MIX_PLAN.length;
      let batchQs = await fetchAIQuestions(MIX_PLAN[mi]);
      if (!batchQs.length) batchQs = await fetchQuestions(MIX_PLAN[mi]);
      state.fullShowRounds.push(Object.assign({}, MIX_PLAN[mi], { questions: batchQs }));
      state.questionHistory = state.questionHistory.concat(batchQs.map((bq) => bq.question)).slice(-400);
    }
    saveHistory();
    saveQuestionSet(state.fullShowRounds.flatMap((rd) => rd.questions), { category: 'لايف كامل', difficulty: 'متدرج', source: 'ai' });
    state.mode = 'fullshow';
    state.questions = state.fullShowRounds[0].questions;
    resetMatch();
    prepareGame();
    showToast('لايف AI خليط جاهز — محفوظ تلقائيا', 'STUDIO READY');
  } catch (fullErr) {
    showToast('تعذر تجهيز اللايف', 'SHOW CONTROL');
  }
  hideLoading();
}

async function bankFullShowMixed() {
  state.fullShowRounds = [];
  showLoading('نرتب فصول اللايف من البنك (خليط)...');
  try {
    for (let bi = 0; bi < MIX_PLAN.length; bi += 1) {
      $('loadingText').textContent = 'نجهز ' + MIX_PLAN[bi].title + ' — ' + (bi + 1) + ' / ' + MIX_PLAN.length;
      const bankBatch = await fetchQuestions(MIX_PLAN[bi]);
      state.fullShowRounds.push(Object.assign({}, MIX_PLAN[bi], { questions: bankBatch }));
      state.questionHistory = state.questionHistory.concat(bankBatch.map((bb) => bb.question)).slice(-400);
    }
    saveHistory();
    saveQuestionSet(state.fullShowRounds.flatMap((br) => br.questions), { category: 'لايف كامل', difficulty: 'متدرج' });
    state.mode = 'fullshow';
    state.questions = state.fullShowRounds[0].questions;
    resetMatch();
    prepareGame();
  } catch (bankFullErr) {
    showToast('تعذر تجهيز اللايف', 'SHOW CONTROL');
  }
  hideLoading();
}

async function bankSingleRound() {
  const bankCat = $('category').value || 'اختيارات متنوعة';
  const bankDiff = $('difficulty').value || 'متوسط';
  const bankCnt = Math.max(3, Math.min(30, Number($('count').value) || 10));
  $('count').value = bankCnt;
  showLoading('نجهز الأسئلة من البنك...');
  if (window.__Logger) window.__Logger.info('game', 'جاري التحميل من البنك');
  try {
    const pulledQs = await fetchQuestions({ category: bankCat, difficulty: bankDiff, count: bankCnt });
    if (pulledQs.length > 0) {
      state.questions = pulledQs;
      state.fullShowRounds = [];
      state.mode = 'single';
      resetMatch();
      state.questionHistory = state.questionHistory.concat(pulledQs.map((pq) => pq.question)).slice(-400);
      saveHistory();
      saveQuestionSet(pulledQs, { category: bankCat, difficulty: bankDiff, source: pulledQs[0] ? pulledQs[0].source : 'local' });
      prepareGame();
    } else {
      showToast('لا توجد أسئلة متاحة حاليا', 'SHOW CONTROL');
    }
  } catch (pullErr) {
    showToast('تعذر تجهيز الجولة', 'SHOW CONTROL');
  }
  hideLoading();
}

function setStudioPanelOpen(isOpen) {
  const panel = $('studioSetupPanel');
  const toggle = $('studioPanelToggle');
  if (!panel || !toggle) return;
  panel.classList.toggle('hidden', !isOpen);
  panel.setAttribute('aria-hidden', String(!isOpen));
  toggle.setAttribute('aria-expanded', String(isOpen));
  if (isOpen) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function initStudioPanel() {
  const sourceCategory = $('category');
  const studioCategory = $('studioCategory');
  if (sourceCategory && studioCategory && sourceCategory.options.length) {
    while (studioCategory.firstChild) studioCategory.removeChild(studioCategory.firstChild);
    Array.from(sourceCategory.options).forEach((option) => studioCategory.appendChild(option.cloneNode(true)));
    studioCategory.value = sourceCategory.value || 'اختيارات متنوعة';
  }

  safeOn('studioPanelToggle', 'click', () => {
    const panel = $('studioSetupPanel');
    setStudioPanelOpen(Boolean(panel && panel.classList.contains('hidden')));
  });
  safeOn('studioPanelClose', 'click', () => setStudioPanelOpen(false));
  safeOn('studioStartBtn', 'click', startStudioCompetition);

  $$('[data-studio-duration]').forEach((button) => button.addEventListener('click', () => {
    $$('[data-studio-duration]').forEach((other) => {
      other.classList.remove('is-active');
      other.setAttribute('aria-pressed', 'false');
    });
    button.classList.add('is-active');
    button.setAttribute('aria-pressed', 'true');
  }));
  $$('[data-studio-timer]').forEach((button) => button.addEventListener('click', () => {
    $$('[data-studio-timer]').forEach((other) => {
      other.classList.remove('is-active');
      other.setAttribute('aria-pressed', 'false');
    });
    button.classList.add('is-active');
    button.setAttribute('aria-pressed', 'true');
  }));
}

async function startStudioCompetition() {
  const status = $('studioSetupStatus');
  const startButton = $('studioStartBtn');
  const source = $('studioSource') ? $('studioSource').value : 'local';
  const category = $('studioCategory') ? $('studioCategory').value : 'اختيارات متنوعة';
  const difficulty = $('studioDifficulty') ? $('studioDifficulty').value : 'متوسط';
  const count = Math.max(3, Math.min(30, Number($('studioCount') && $('studioCount').value) || 10));
  const durationButton = document.querySelector('[data-studio-duration].is-active');
  const timerButton = document.querySelector('[data-studio-timer].is-active');
  const durationMinutes = [30, 45, 60, 90].includes(Number(durationButton && durationButton.dataset.studioDuration))
    ? Number(durationButton.dataset.studioDuration) : 60;
  const timerSeconds = [15, 20, 30, 45].includes(Number(timerButton && timerButton.dataset.studioTimer))
    ? Number(timerButton.dataset.studioTimer) : 20;

  if (source !== 'local') {
    if (status) {
      status.textContent = 'مصدر الأسئلة المختار غير متاح؛ اختر البنك المحلي للمتابعة.';
      status.classList.add('is-error');
    }
    return;
  }

  if (startButton) startButton.disabled = true;
  if (status) {
    status.textContent = 'جارٍ جلب الأسئلة من البنك المحلي…';
    status.classList.remove('is-error', 'is-success');
  }
  showLoading('نجهز المنافسة من بنك الأسئلة المحلي…');
  try {
    const questions = await fetchQuestions({ category, difficulty, count });
    if (!questions.length) {
      if (status) {
        status.textContent = 'تعذّر جلب أسئلة مناسبة من البنك المحلي. تحقق من الاتصال أو غيّر الفئة/المستوى ثم أعد المحاولة.';
        status.classList.add('is-error');
      }
      showToast('تعذّر جلب الأسئلة — الإعدادات ما زالت مفتوحة', 'STUDIO SETUP');
      return;
    }

    state.questions = questions;
    state.fullShowRounds = [];
    state.mode = 'single';
    state.fullShowDuration = durationMinutes;
    state.timerDuration = timerSeconds;
    state.timerValue = timerSeconds;
    state.studioConfig = { source, category, difficulty, questionCount: count, durationMinutes, timerSeconds };
    if ($('category')) $('category').value = category;
    if ($('difficulty')) $('difficulty').value = difficulty;
    if ($('count')) $('count').value = String(count);
    $$('.mode-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.mode === 'single'));
    if ($('fullShowOptions')) $('fullShowOptions').hidden = true;
    if ($('categoryField')) $('categoryField').hidden = false;

    resetMatch();
    state.questionHistory = state.questionHistory.concat(questions.map((question) => question.question)).slice(-400);
    saveHistory();
    saveQuestionSet(questions, { category, difficulty, source: 'local' });
    prepareGame();
    setStudioPanelOpen(false);
    showToast('بدأت المنافسة من بنك الأسئلة المحلي', 'STUDIO READY');
  } catch (studioError) {
    if (status) {
      status.textContent = 'حدث خطأ أثناء تجهيز الأسئلة. بقيت لوحة الإعداد مفتوحة؛ أعد المحاولة أو استخدم زر البدء القديم.';
      status.classList.add('is-error');
    }
    showToast('تعذّر تجهيز المنافسة — اللوحة ما زالت مفتوحة', 'STUDIO SETUP');
  } finally {
    hideLoading();
    if (startButton) startButton.disabled = false;
  }
}

document.addEventListener('click', (clickEvt) => {
  const genTarget = clickEvt.target.closest('#generateBtn');
  if (genTarget) {
    clickEvt.stopPropagation();
    clickEvt.preventDefault();
    if (state.mode === 'fullshow') aiFullShow();
    else aiSingleRound();
    return;
  }
  const savedTarget = clickEvt.target.closest('#savedStartBtn');
  if (savedTarget) {
    clickEvt.stopPropagation();
    clickEvt.preventDefault();
    if (state.mode === 'fullshow') bankFullShowMixed();
    else bankSingleRound();
    return;
  }
}, true);

function prepareGame() {
  updateScores();
  showScreen('gameScreen');
  startShowClock();
  renderQuestion();
  createX2Button();
  saveGameSession();
  playSound('begin', 0.75);
}

function renderSavedList() {
  const storedSets = getSavedSets();
  const listBox = $('savedList');
  updateSavedCount();
  if (!storedSets.length) {
    listBox.innerHTML = '<div class="saved-empty">لا توجد جولات محفوظة بعد.</div>';
    return;
  }
  listBox.innerHTML = storedSets.map((setItem) =>
    '<article class="saved-item">' +
      '<div class="saved-item-title">' + escapeHtml(setItem.category) + ' — ' + escapeHtml(setItem.difficulty) + ' <span>(' + setItem.count + ')</span></div>' +
      '<div class="saved-item-meta">' + escapeHtml(setItem.date) + ' · ' + (setItem.source === 'ai' ? 'AI GENERATED' : 'LOCAL BANK') + '</div>' +
      '<div class="saved-item-actions">' +
        '<button class="saved-item-btn saved-item-use" data-use="' + setItem.id + '" type="button">استخدام</button>' +
        '<button class="saved-item-btn saved-item-delete" data-delete="' + setItem.id + '" type="button">حذف</button>' +
      '</div>' +
    '</article>'
  ).join('');
  $$('[data-use]').forEach((useBtn) => useBtn.addEventListener('click', () => useSavedSet(Number(useBtn.dataset.use))));
  $$('[data-delete]').forEach((delBtn) => delBtn.addEventListener('click', () => deleteSavedSet(Number(delBtn.dataset.delete))));
}

function openSaved() {
  renderSavedList();
  $('savedModal').classList.remove('hidden');
}

function useSavedSet(targetId) {
  const matchedSet = getSavedSets().find((ss) => ss.id === targetId);
  if (!matchedSet) return;
  state.questions = matchedSet.questions;
  state.fullShowRounds = [];
  state.mode = 'single';
  resetMatch();
  $('savedModal').classList.add('hidden');
  prepareGame();
}

function deleteSavedSet(removeId) {
  const remaining = getSavedSets().filter((rs) => rs.id !== removeId);
  localStorage.setItem(SAVED_KEY, JSON.stringify(remaining));
  renderSavedList();
}

/* ═══ طبقة تيك توك ═══ */
function liveEsc(rawVal) {
  return String(rawVal).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function showFollowWelcome(followName, followAvatar, followUid) {
  const prevCard = document.getElementById('liveFollowCard');
  if (prevCard) prevCard.remove();
  const welcomeCard = document.createElement('div');
  welcomeCard.id = 'liveFollowCard';
  welcomeCard.className = 'live-follow-card';
  welcomeCard.innerHTML =
    '<div class="lfc-heart">💖</div>' +
    (safeImageUrl(followAvatar) ? '<img class="lfc-avatar" src="' + liveEsc(safeImageUrl(followAvatar)) + '" alt="">' : '') +
    '<div class="lfc-text">' +
      '<small>متابع جديد انضم للعائلة</small>' +
      '<strong>' + liveEsc(followName) + '</strong>' +
      (followUid ? '<span>@' + liveEsc(followUid) + '</span>' : '') +
      '<span>نورت يا ' + liveEsc(followName) + ' 💖</span>' +
    '</div>';
  document.body.appendChild(welcomeCard);
  playSound('girls-captin', 0.7);
  setTimeout(() => welcomeCard.classList.add('out'), 4200);
  setTimeout(() => welcomeCard.remove(), 4800);
}

function communityBurst(commName, commAvatar, commUid, commGift, commCount) {
  fireConfetti();
  playSound('community-love', 0.8);
  showToast('💞 ' + commName + ' انضم لمجتمعك الخاص!' + (commGift ? ' (🎁 ' + commGift + (commCount > 1 ? ' ×' + commCount : '') + ')' : ''), 'COMMUNITY');
}

function renderLiveStats(statsJson) {
  let statsChip = document.getElementById('liveStatsChip');
  if (!statsChip) {
    statsChip = document.createElement('div');
    statsChip.id = 'liveStatsChip';
    document.body.appendChild(statsChip);
  }
  const topLike = statsJson.likes && statsJson.likes[0];
  const topShare = statsJson.shares && statsJson.shares[0];
  const followerCount = Number(statsJson.followerCount || 0);
  statsChip.innerHTML =
    '<div class="ls-row"><span class="ls-ico">👍</span><span>الأكثر إعجابا:</span><strong>' + (topLike ? liveEsc(topLike.name) + ' (' + topLike.count + ')' : '—') + '</strong></div>' +
    '<div class="ls-row"><span class="ls-ico">📤</span><span>الأكثر مشاركة:</span><strong>' + (topShare ? liveEsc(topShare.name) + ' (' + topShare.count + ')' : '—') + '</strong></div>' +
    '<div class="ls-row"><span class="ls-ico">✦</span><span>متابعون جدد هذه الجلسة:</span><strong>' + followerCount.toLocaleString('ar') + '</strong></div>';
}

function startLeaderboardPoll() {
  setInterval(() => {
    fetch('/live/leaderboard')
      .then((lbRes) => lbRes.json())
      .then((lbData) => { if (lbData && lbData.enabled) renderLiveStats(lbData); })
      .catch(() => {});
  }, 15000);
}

function connectLiveStream() {
  if (!window.EventSource) return;
  const eventStream = new EventSource('/live/events');
  eventStream.onmessage = (msgEvent) => {
    let parsedMsg;
    try { parsedMsg = JSON.parse(msgEvent.data); } catch (parseErr) { return; }
    if (parsedMsg.type === 'hello' || parsedMsg.type === 'status') updateRaceConnection(parsedMsg.payload);
    else if (parsedMsg.type === 'follow') showFollowWelcome(parsedMsg.payload.name, parsedMsg.payload.avatar, parsedMsg.payload.uniqueId);
    else if (parsedMsg.type === 'gift') receiveLiveGiftForRace(parsedMsg.payload);
    else if (parsedMsg.type === 'chat' && parsedMsg.payload && typeof window.receiveAudienceChat === 'function') window.receiveAudienceChat({ name: parsedMsg.payload.name || parsedMsg.payload.nickname || '', uniqueId: parsedMsg.payload.uniqueId || parsedMsg.payload.userId || '', comment: parsedMsg.payload.comment || parsedMsg.payload.message || '' });
    else if (parsedMsg.type === 'audience-join' && parsedMsg.payload && typeof window.addAudienceParticipant === 'function') window.addAudienceParticipant(parsedMsg.payload.team, parsedMsg.payload.name, parsedMsg.payload.source, { uniqueId: parsedMsg.payload.uniqueId || parsedMsg.payload.userId || '', avatar: parsedMsg.payload.avatar || '' });
    else if (parsedMsg.type === 'community') communityBurst(parsedMsg.payload.name, parsedMsg.payload.avatar, parsedMsg.payload.uniqueId, parsedMsg.payload.gift, parsedMsg.payload.count);
  };
}

/* ═══ ضمان ظهور زر المؤثرات في كل الشاشات ═══ */
function ensureSoundButtonVisible() {
  // التموضع والظهور مضمونان من CSS؛ هنا نتأكد فقط أن الأزرار غير مخفية
  ['floatingSoundBtn', 'floatingSoundBtnResults'].forEach((bid) => {
    const b = $(bid);
    if (b) b.classList.remove('hidden');
  });
}

function watchScreensForSoundBtn() {
  ['setupScreen', 'gameScreen', 'resultsScreen'].forEach((scrId) => {
    const scrElement = document.getElementById(scrId);
    if (!scrElement || !window.MutationObserver) return;
    new MutationObserver(ensureSoundButtonVisible).observe(scrElement, { attributes: true, attributeFilter: ['class'] });
  });
  ensureSoundButtonVisible();
}

function fixTimerPills() {
  const timerRow = Array.from(document.querySelectorAll('.option-row')).find((tr) => /وقت الإجابة/.test(tr.textContent));
  if (!timerRow) return;
  const pillGroup = timerRow.querySelector('.pill-group');
  if (!pillGroup) return;
  pillGroup.innerHTML = '';
  ['20', '30', '40'].forEach((tv) => {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'pill' + (tv === '30' ? ' is-active' : '');
    tb.dataset.timer = tv;
    tb.textContent = tv + ' ث';
    pillGroup.appendChild(tb);
  });
}

function patchGiftImages() {
  const giftConfigs = {
    rose: { img: '/images/gift-rose.png', small: '−5 شباب' },
    donut: { img: '/images/gift-donut.png', small: '+1 جولة' },
    corgi: { img: '/images/gift-corgi.png', small: '+10 جولات' },
    heart: { img: '/images/gift-heart.png', label: 'درع الحماية', small: 'حماية الفريق' },
    galaxy: { img: '/images/gift-galaxy.png', small: '+50 جولة' },
    wheel: { img: '/images/gift-whale.png', fallback: '/images/gift-wheel.png', small: '+100 جولة' },
    tiktok: { img: '/images/gift-tiktok.png', small: '−5 بنات' },
    cat: { img: '/images/gift-cat.png', fallbackEmoji: '🐱', small: '+1 جولة' },
    crown: { img: '/images/gift-crown.png', fallbackEmoji: '👑', small: '+10 جولات' }
  };
  $$('.gift-button').forEach((gbtn) => {
    const cfgEntry = giftConfigs[gbtn.dataset.gift];
    if (!cfgEntry) return;
    gbtn.innerHTML = '';
    const imgNode = document.createElement('img');
    imgNode.className = 'gift-img';
    imgNode.alt = gbtn.dataset.gift || 'هدية';
    imgNode.src = cfgEntry.img;
    if (cfgEntry.fallback) imgNode.addEventListener('error', () => { imgNode.src = cfgEntry.fallback; }, { once: true });
    if (cfgEntry.fallbackEmoji) imgNode.addEventListener('error', () => {
      const emojiSpan = document.createElement('span');
      emojiSpan.className = 'gift-art';
      emojiSpan.textContent = cfgEntry.fallbackEmoji;
      emojiSpan.style.fontSize = '20px';
      emojiSpan.style.lineHeight = '1';
      imgNode.replaceWith(emojiSpan);
    }, { once: true });
    gbtn.appendChild(imgNode);
    if (cfgEntry.label) {
      const lblNode = document.createElement('span');
      lblNode.className = 'gift-name';
      lblNode.textContent = cfgEntry.label;
      gbtn.appendChild(lblNode);
    }
    if (cfgEntry.small) {
      const smNode = document.createElement('small');
      smNode.textContent = cfgEntry.small;
      gbtn.appendChild(smNode);
    }
  });
}

function cleanCaptainSection() {
  $$('.captain-command .command-heading').forEach((hdEl) => hdEl.remove());
  const cmdPanel = document.querySelector('.captain-command');
  if (cmdPanel) { cmdPanel.style.paddingTop = '6px'; cmdPanel.style.marginTop = '0'; }
  const colWrap = document.querySelector('.captain-columns');
  if (colWrap) colWrap.style.marginTop = '0';
}

function removeMusicMenus() { /* تم تعطيله للحفاظ على زر المؤثرات */ }

/* ═══ الربط والتشغيل الرئيسي ═══ */
function initSetup() {
  $$('.mode-tab').forEach((tabEl) => tabEl.addEventListener('click', () => {
    $$('.mode-tab').forEach((otherTab) => otherTab.classList.remove('is-active'));
    tabEl.classList.add('is-active');
    state.mode = tabEl.dataset.mode;
    if ($('fullShowOptions')) $('fullShowOptions').hidden = state.mode !== 'fullshow';
    if ($('categoryField')) $('categoryField').hidden = state.mode === 'fullshow';
  }));
  $$('.stepper-btn').forEach((sb) => sb.addEventListener('click', () => {
    const cntInput = $('count');
    if (!cntInput) return;
    const curVal = Number(cntInput.value) || 10;
    cntInput.value = Math.max(3, Math.min(30, curVal + (sb.dataset.action === 'plus' ? 1 : -1)));
  }));
  $$('[data-duration]').forEach((dp) => dp.addEventListener('click', () => {
    $$('[data-duration]').forEach((odp) => odp.classList.remove('is-active'));
    dp.classList.add('is-active');
    state.fullShowDuration = Number(dp.dataset.duration);
  }));
  $$('[data-timer]').forEach((tp) => tp.addEventListener('click', () => {
    $$('[data-timer]').forEach((otp) => otp.classList.remove('is-active'));
    tp.classList.add('is-active');
    state.timerDuration = Number(tp.dataset.timer);
    state.timerValue = state.timerDuration;
  }));
  safeOn('savedQuestionsBtn', 'click', openSaved);
  safeOn('setupSoundBtn', 'click', toggleSound);
  initStudioPanel();
  safeOn('resetQuestionCycleBtn', 'click', resetQuestionCycle);
}

function initGame() {
  initOutputBroadcaster();
  safeOn('soundToggle', 'click', toggleSound);
  safeOn('startTimerBtn', 'click', startTimer);
  safeOn('revealBtn', 'click', revealAnswer);
  safeOn('nextBtn', 'click', nextQuestion);
  const showActions = document.querySelector('.show-actions');
  const randomButton = document.createElement('button');
  randomButton.id = 'randomRoundBtn';
  randomButton.type = 'button';
  randomButton.className = 'text-control random-round-control';
  randomButton.innerHTML = '<span>🎲</span> جولة عشوائية';
  randomButton.addEventListener('click', startRandomRound);
  const raceButton = document.createElement('button');
  raceButton.id = 'giftRaceBtn';
  raceButton.type = 'button';
  raceButton.className = 'text-control gift-race-control';
  raceButton.innerHTML = '<span>🏁</span> سباق 60ث';
  raceButton.addEventListener('click', startGiftRace);
  const audienceRaceButton = document.createElement('button');
  audienceRaceButton.id = 'audienceRaceBtn';
  audienceRaceButton.type = 'button';
  audienceRaceButton.className = 'text-control audience-race-control';
  audienceRaceButton.innerHTML = '<span>◉</span> سباق الجمهور';
  audienceRaceButton.addEventListener('click', () => {
    if (typeof window.openAudienceRace === 'function') window.openAudienceRace();
    else showToast('ميزة سباق الجمهور لم تُحمّل بعد', 'AUDIENCE RACE');
  });
  if (showActions) {
    showActions.insertBefore(randomButton, showActions.firstChild);
    showActions.insertBefore(raceButton, showActions.firstChild);
    showActions.insertBefore(audienceRaceButton, showActions.firstChild);
  }
  safeOn('girlsPlusBtn', 'click', () => applyPoint('girls'));
  safeOn('girlsMinusBtn', 'click', () => subtractPoint('girls'));
  safeOn('boysPlusBtn', 'click', () => applyPoint('boys'));
  safeOn('boysMinusBtn', 'click', () => subtractPoint('boys'));
  safeOn('nextRoundBtn', 'click', finishRound);
  safeOn('endGameBtn', 'click', showResults);
  safeOn('newRoundBtn', 'click', async (event) => {
    const resetButton = event.currentTarget;
    if (resetButton.disabled) return;
    resetButton.disabled = true;
    resetButton.setAttribute('aria-busy', 'true');
    stopTimer();
    clearGameSession();
    if (typeof showToast === 'function') showToast('جارٍ تحديث النسخة ومسح الكاش…', 'إعادة الضبط');
    await clearApplicationCache();
  });
  $$('.gift-button').forEach((gb) => gb.addEventListener('click', () => selectGift(gb.dataset.gift)));
  safeOn('pickGirlsBtn', 'click', () => resolveGift('girls'));
  safeOn('pickBoysBtn', 'click', () => resolveGift('boys'));
  safeOn('cancelGiftBtn', 'click', closeGiftBanner);
  safeOn('roundEndContinueBtn', 'click', continueAfterRound);
  $$('.captain-done').forEach((cd) => cd.addEventListener('click', () => confirmCaptain(cd.dataset.team, cd.dataset.slot)));
  $$('.sound-trigger').forEach((st) => st.addEventListener('click', () => playSound(st.dataset.sound, 0.7)));
}

function initResults() {
  $('replayBtn').addEventListener('click', () => { stopTimer(); clearGameSession(); showScreen('setupScreen'); });
}

function initOverlays() {
  $('closeSavedBtn').addEventListener('click', () => $('savedModal').classList.add('hidden'));
  ['savedModal', 'roundEndOverlay'].forEach((ovId) => $(ovId).addEventListener('click', (ovEvt) => {
    if (ovEvt.target.id === ovId) $(ovId).classList.add('hidden');
  }));
}

function initFloatingSound() {
  const floatBtnMain = $('floatingSoundBtn');
  const floatPanelMain = $('floatingSoundBoard');
  if (floatBtnMain) {
    floatBtnMain.addEventListener('click', () => floatPanelMain.classList.toggle('hidden'));
    if ($('closeFloatingSound')) $('closeFloatingSound').addEventListener('click', () => floatPanelMain.classList.add('hidden'));
  }
  const floatBtnRes = $('floatingSoundBtnResults');
  const floatPanelRes = $('floatingSoundBoardResults');
  if (floatBtnRes) {
    floatBtnRes.addEventListener('click', () => floatPanelRes.classList.toggle('hidden'));
    if ($('closeFloatingSoundResults')) $('closeFloatingSoundResults').addEventListener('click', () => floatPanelRes.classList.add('hidden'));
  }
}

function init() {
  try { hideLoading(); } catch (e) {}
  try {
    ['lgs_active_show_session_v1', 'lgs_question_history_v7', 'lgs_saved_sets_v7'].forEach((key) => localStorage.removeItem(key));
  } catch (e) {}
  // إزالة أي طبقة قد تحجب النقرات
  try {
    document.querySelectorAll('.overlay, .captain-reveal, .loading-overlay, #x2AttentionOverlay, #liveFollowCard').forEach((el) => {
      if (el && !el.classList.contains('hidden') && el.id !== 'setupScreen') {
        /* لا نخفي الشاشات الأساسية */
      }
    });
    ['loadingOverlay','roundEndOverlay','savedModal','captainRevealOverlay'].forEach((oid) => {
      const o = $(oid); if (o) o.classList.add('hidden');
    });
  } catch (e) {}
  try {
    state.questionHistory = getHistory();
    state.soundEnabled = localStorage.getItem(SOUND_KEY) === 'true';
    updateSoundButtons();
    updateSavedCount();
  } catch (e) { console.warn('state init', e); }
  const steps = [
    initOperatorSecurity, injectSponsor, expandCaptainSlots, initTheme, initActivity, initNewYearEffects, fixTimerPills,
    patchGiftImages, cleanCaptainSection, watchScreensForSoundBtn,
    initSetup, initGame, initResults, initOverlays, initFloatingSound,
    connectLiveStream, startLeaderboardPoll
  ];
  steps.forEach((fn) => {
    try { if (typeof fn === 'function') fn(); }
    catch (err) { console.error('[init step]', fn && fn.name, err); }
  });
  let restoredSession = null;
  try { restoredSession = restoreGameSession(); } catch (err) { console.error('[session restore]', err); }
  if (restoredSession) {
    const modeTab = document.querySelector(`.mode-tab[data-mode="${state.mode}"]`);
    if (modeTab) {
      $$('.mode-tab').forEach((tabEl) => tabEl.classList.toggle('is-active', tabEl === modeTab));
    }
    if ($('fullShowOptions')) $('fullShowOptions').hidden = state.mode !== 'fullshow';
    if ($('categoryField')) $('categoryField').hidden = state.mode === 'fullshow';
    Object.entries({ girls: state.captains.girls, boys: state.captains.boys }).forEach(([team, names]) => {
      names.forEach((name, index) => {
        const input = document.querySelector(`.captain-input[data-team="${team}"][data-slot="${index}"]`);
        if (input) { input.value = name || ''; input.classList.toggle('confirmed', Boolean(name)); }
      });
    });
    const savedScreen = ['gameScreen', 'resultsScreen'].includes(restoredSession.screen) ? restoredSession.screen : 'gameScreen';
    if (savedScreen === 'resultsScreen') {
      showResults();
    } else {
      renderQuestion({ restore: true });
      startShowClock();
      showScreen('gameScreen');
      if (state.resumeTimerOnRestore && !state.isRevealed) {
        showToast('تم استئناف الجلسة — الوقت المتبقي محفوظ، اضغط تشغيل المؤقت', 'SHOW RESTORED');
      }
    }
  }
  try { hideLoading(); } catch (e) {}
  try { updateTimer(); } catch (e) {}
  try { ensureSoundButtonVisible(); } catch (e) {}
  // تفويض نقر عام احتياطي للأزرار الحرجة
  document.body.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, .mode-tab, .pill, .gift-button, .option-btn, .mini-control, .deck-button, .primary-cta, .sound-trigger, .stepper-btn');
    if (!t) return;
    // لا نمنع الافتراضي إلا لما نعالج
  }, false);
  console.log('✅ عالم التحديات — init complete v18-safe');
}

document.addEventListener('DOMContentLoaded', init);

/* ═══ FLAG_REVEAL_ONLY_V1 ═══ */
(function () {
  function getFlags(text) {
    return String(text || '').match(/[\u{1F1E6}-\u{1F1FF}][\u{1F1E6}-\u{1F1FF}]/gu) || [];
  }

  function isFlagOnlyQuestion(text) {
    const compact = String(text || '').trim().replace(/\s+/g, '');
    const flags = getFlags(text);
    return flags.length > 0 && flags.join('') === compact;
  }

  function isCountryFlagQuestion(q) {
    if (!q) return false;
    if (String(q.category || '').trim() === 'خمن الدولة') return true;
    return isFlagOnlyQuestion(q.question);
  }

  function getCountryAnswer(q) {
    if (!q) return '';

    if (Array.isArray(q.options) && q.options.length) {
      const idx = Number.isInteger(q.correctIndex) ? q.correctIndex : 0;
      return String(q.options[idx] || q.options[0] || '').trim();
    }

    if (q.answer) return String(q.answer).trim();
    if (q.correctAnswer) return String(q.correctAnswer).trim();

    return '';
  }

  function applyFlagQuestionStyle() {
    const el = document.getElementById('questionText');
    if (!el) return;

    const flags = getFlags(el.textContent);
    const isFlag = isFlagOnlyQuestion(el.textContent);

    el.classList.toggle('flag-emoji-question', isFlag);
    el.dataset.flagCount = String(flags.length);

    const grid = document.getElementById('optionsGrid');
    if (grid && isFlag) {
      grid.innerHTML = '';

      const pill = document.createElement('div');
      pill.className = 'think-pill';
      pill.textContent = '🏳️ خمن الدولة من العلم — الإجابة تظهر عند كشف الإجابة';
      grid.appendChild(pill);
    }
  }

  const originalRenderQuestion = window.renderQuestion;

  if (typeof originalRenderQuestion === 'function') {
    window.renderQuestion = function () {
      const result = originalRenderQuestion.apply(this, arguments);

      try {
        const q = window.state && window.state.questions && window.state.questions[window.state.currentIndex];
        if (isCountryFlagQuestion(q)) {
          applyFlagQuestionStyle();
        }
      } catch (e) {}

      return result;
    };
  }

  const originalRevealAnswer = window.revealAnswer;

  if (typeof originalRevealAnswer === 'function') {
    window.revealAnswer = function () {
      const q = window.state && window.state.questions && window.state.questions[window.state.currentIndex];

      if (!isCountryFlagQuestion(q)) {
        return originalRevealAnswer.apply(this, arguments);
      }

      if (window.state.isRevealed) return;

      window.state.isRevealed = true;

      if (typeof window.stopTimer === 'function') {
        window.stopTimer();
      }

      const country = getCountryAnswer(q);
      const answerText = document.getElementById('answerText');
      const explanationText = document.getElementById('explanationText');
      const answerReveal = document.getElementById('answerReveal');
      const revealBtn = document.getElementById('revealBtn');

      if (answerText) {
        answerText.textContent = country || '—';
      }

      if (explanationText) {
        explanationText.textContent = q.explanation || ('هذا علم ' + (country || 'الدولة') + '.');
      }

      if (answerReveal) {
        answerReveal.classList.remove('hidden');
        answerReveal.classList.add('reveal-anim');
      }

      if (revealBtn) {
        revealBtn.disabled = true;
      }

      try {
        if (typeof window.playSound === 'function') {
          window.playSound('correct', 0.35);
        }
      } catch (e) {}
    };
  }

  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(applyFlagQuestionStyle, 0);
  });
})();

/* ═══ __HIDDEN_SINGLE_ANSWER_REPAIR_V1__ ═══ */
(function () {
  'use strict';

  if (window.__HIDDEN_SINGLE_ANSWER_REPAIR_V1__) return;
  window.__HIDDEN_SINGLE_ANSWER_REPAIR_V1__ = true;

  function getState() {
    try {
      return state;
    } catch (e) {
      return window.state || null;
    }
  }

  function getCurrentQuestion() {
    var st = getState();
    if (!st || !Array.isArray(st.questions)) return null;
    return st.questions[st.currentIndex] || null;
  }

  function getAnswer(q) {
    if (!q) return '';

    if (q.answer && String(q.answer).trim()) {
      return String(q.answer).trim();
    }

    if (Array.isArray(q.options)) {
      if (q.options.length === 1) {
        return String(q.options[0] || '').trim();
      }

      if (q.options.length > 1) {
        var idx = Number(q.correctIndex);
        if (Number.isInteger(idx) && idx >= 0 && idx < q.options.length) {
          return String(q.options[idx] || '').trim();
        }
      }
    }

    return '';
  }

  function isFree(q) {
    if (!q) return true;
    if (getAnswer(q)) return false;
    return !Array.isArray(q.options) || q.options.length === 0;
  }

  window.isFreeQuestion = isFree;

  var originalRenderQuestion = null;
  var originalRevealAnswer = null;

  try {
    if (typeof renderQuestion === 'function') {
      originalRenderQuestion = renderQuestion;
    }
  } catch (e) {}

  try {
    if (typeof revealAnswer === 'function') {
      originalRevealAnswer = revealAnswer;
    }
  } catch (e) {}

  function patchedRenderQuestion() {
    var result;

    try {
      if (originalRenderQuestion) {
        result = originalRenderQuestion.apply(this, arguments);
      }
    } catch (e) {}

    try {
      var q = getCurrentQuestion();

      var grid = document.getElementById('optionsGrid');
      if (grid) {
        grid.innerHTML = '';

        var pill = document.createElement('div');
        pill.className = 'think-pill';
        pill.textContent = isFree(q)
          ? '⚡ سؤال سرعة — إجابة حرة، الحكم للمضيف'
          : '🔒 الإجابة مخفية — تظهر عند كشف الإجابة';

        grid.appendChild(pill);
      }

      var answerEl = document.getElementById('answerText');
      if (answerEl) answerEl.textContent = '—';

      var explanationEl = document.getElementById('explanationText');
      if (explanationEl) explanationEl.textContent = '—';

      var revealBox = document.getElementById('answerReveal');
      if (revealBox) {
        revealBox.classList.add('hidden');
        revealBox.classList.remove('reveal-anim');
      }

      var revealBtn = document.getElementById('revealBtn');
      if (revealBtn) revealBtn.disabled = false;

      var nextBtn = document.getElementById('nextBtn');
      if (nextBtn) nextBtn.disabled = false;
    } catch (e) {}

    return result;
  }

  function patchedRevealAnswer() {
    var st = getState();

    if (!st) {
      if (originalRevealAnswer) {
        return originalRevealAnswer.apply(this, arguments);
      }
      return;
    }

    if (st.isRevealed) return;

    var q = getCurrentQuestion();
    if (!q) return;

    st.isRevealed = true;

    try {
      if (typeof stopTimer === 'function') {
        stopTimer();
      }
    } catch (e) {}

    var answer = getAnswer(q);

    var answerEl = document.getElementById('answerText');
    if (answerEl) {
      answerEl.textContent = answer || '🎤 إجابة حرة — الحكم للمضيف';
    }

    var explanationEl = document.getElementById('explanationText');
    if (explanationEl) {
      explanationEl.textContent = q.explanation ||
        (answer
          ? 'الإجابة: ' + answer
          : 'إجابة حرة؛ الحكم للمضيف وفق شروط السؤال.');
    }

    var revealBox = document.getElementById('answerReveal');
    if (revealBox) {
      revealBox.classList.remove('hidden');
      revealBox.classList.add('reveal-anim');
    }

    var revealBtn = document.getElementById('revealBtn');
    if (revealBtn) revealBtn.disabled = true;

    var nextBtn = document.getElementById('nextBtn');
    if (nextBtn) nextBtn.disabled = false;

    try {
      if (typeof playSound === 'function') {
        playSound(answer ? 'correct' : 'tick', 0.35);
      }
    } catch (e) {}
  }

  try {
    renderQuestion = patchedRenderQuestion;
  } catch (e) {}

  try {
    revealAnswer = patchedRevealAnswer;
  } catch (e) {}

  window.renderQuestion = patchedRenderQuestion;
  window.revealAnswer = patchedRevealAnswer;
})();

/* ═══ __HIDDEN_ANSWER_UI_V2__ ═══ */
(function () {
  "use strict";

  function getState() {
    try {
      return state;
    } catch (e) {
      return window.state || null;
    }
  }

  function currentQuestion() {
    var st = getState();
    if (!st || !Array.isArray(st.questions)) return null;
    return st.questions[st.currentIndex] || null;
  }

  function getAnswer(q) {
    if (!q) return "";

    if (q.answer && String(q.answer).trim()) {
      return String(q.answer).trim();
    }

    if (Array.isArray(q.options)) {
      if (q.options.length === 1) {
        return String(q.options[0] || "").trim();
      }

      if (q.options.length > 1) {
        var idx = Number(q.correctIndex);
        if (Number.isInteger(idx) && idx >= 0 && idx < q.options.length) {
          return String(q.options[idx] || "").trim();
        }
      }
    }

    return "";
  }

  function isFree(q) {
    if (!q) return true;
    if (getAnswer(q)) return false;
    return !Array.isArray(q.options) || q.options.length === 0;
  }

  window.isFreeQuestion = isFree;

  var originalRenderQuestion = window.renderQuestion;
  var originalRevealAnswer = window.revealAnswer;

  window.renderQuestion = function () {
    var result;

    try {
      if (typeof originalRenderQuestion === "function") {
        result = originalRenderQuestion.apply(this, arguments);
      }
    } catch (e) {}

    try {
      var q = currentQuestion();

      var grid = document.getElementById("optionsGrid");
      if (grid) {
        grid.innerHTML = "";

        var pill = document.createElement("div");
        pill.className = "think-pill";
        pill.textContent = isFree(q)
          ? "⚡ سؤال سرعة — إجابة حرة، الحكم للمضيف"
          : "🔒 الإجابة مخفية — تظهر عند كشف الإجابة";

        grid.appendChild(pill);
      }

      var answerEl = document.getElementById("answerText");
      if (answerEl) answerEl.textContent = "—";

      var explanationEl = document.getElementById("explanationText");
      if (explanationEl) explanationEl.textContent = "—";

      var revealBox = document.getElementById("answerReveal");
      if (revealBox) {
        revealBox.classList.add("hidden");
        revealBox.classList.remove("reveal-anim");
      }

      var revealBtn = document.getElementById("revealBtn");
      if (revealBtn) revealBtn.disabled = false;
    } catch (e) {}

    return result;
  };

  window.revealAnswer = function () {
    var st = getState();
    if (!st || st.isRevealed) return;

    var q = currentQuestion();
    if (!q) return;

    st.isRevealed = true;

    try {
      if (typeof stopTimer === "function") {
        stopTimer();
      }
    } catch (e) {}

    var answer = getAnswer(q);

    var answerEl = document.getElementById("answerText");
    if (answerEl) {
      answerEl.textContent = answer || "🎤 إجابة حرة — الحكم للمضيف";
    }

    var explanationEl = document.getElementById("explanationText");
    if (explanationEl) {
      explanationEl.textContent = q.explanation ||
        (answer
          ? "الإجابة: " + answer
          : "إجابة حرة؛ الحكم للمضيف وفق شروط السؤال.");
    }

    var revealBox = document.getElementById("answerReveal");
    if (revealBox) {
      revealBox.classList.remove("hidden");
      revealBox.classList.add("reveal-anim");
    }

    var revealBtn = document.getElementById("revealBtn");
    if (revealBtn) revealBtn.disabled = true;

    try {
      if (typeof playSound === "function") {
        playSound(answer ? "correct" : "tick", 0.35);
      }
    } catch (e) {}
  };
})();

/* ═══ __FLAG_RENDER_IN_APP_V1__ ═══ */
(function () {
  'use strict';

  function isFlagPath(text) {
    if (!text || typeof text !== 'string') return false;
    const t = text.trim();
    // يقبل: flags/xx.svg, /flags/xx.svg, flags/xx.svg/, /flags/xx.svg/
    return /^(\/?)?flags\/[a-z]{2}\.svg\/?$/i.test(t);
  }

  function normalizeFlagSrc(text) {
    let t = String(text || '').trim();
    // إزالة الشرطة المائلة الزائدة في النهاية
    if (t.endsWith('/')) t = t.slice(0, -1);
    // التأكد من وجود الشرطة المائلة الأولى
    if (!t.startsWith('/')) t = '/' + t;
    return t;
  }

  function renderFlagIntoElement(el, src) {
    if (!el) return;

    el.innerHTML = '';
    
    const wrapper = document.createElement('div');
    wrapper.className = 'huge-flag-container';
    
    const img = document.createElement('img');
    img.src = src;
    img.alt = 'خمن الدولة من العلم';
    img.draggable = false;
    img.loading = 'eager';
    
    wrapper.appendChild(img);
    el.appendChild(wrapper);
  }

  const originalRenderQuestion = window.renderQuestion;

  window.renderQuestion = function () {
    const result = typeof originalRenderQuestion === 'function' 
      ? originalRenderQuestion.apply(this, arguments) 
      : undefined;

    try {
      const st = window.state;
      if (!st || !Array.isArray(st.questions)) return result;

      const q = st.questions[st.currentIndex];
      if (!q || !isFlagPath(q.question)) return result;

      const src = normalizeFlagSrc(q.question);
      const questionEl = document.getElementById('questionText');
      
      if (questionEl) {
        renderFlagIntoElement(questionEl, src);
      }

      // إخفاء رقم السؤال والفئة لأنها لا معنى لها مع الأعلام
      const numEl = document.getElementById('questionNumber');
      const catEl = document.getElementById('categoryBadge');
      
      if (numEl) numEl.style.display = 'none';
      if (catEl) catEl.textContent = '🏳️ خمن الدولة';

      // تحديث منطقة الاختيارات
      const grid = document.getElementById('optionsGrid');
      if (grid) {
        grid.innerHTML = '<div class="think-pill huge-flag-hint">🔍 حدّد الدولة من شكل العلم...</div>';
      }
    } catch (e) {
      console.warn('Flag render error:', e);
    }

    return result;
  };
})();

/* ═══ __SMART_FLAG_RENDER_V2__ ═══ */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function getState() { return window.state || null; }
  function getCurrentQuestion() {
    var st = getState();
    if (!st || !Array.isArray(st.questions)) return null;
    return st.questions[st.currentIndex] || null;
  }

  // يقبل أي شكل: flags/xx.svg, /flags/xx.svg, flags/xx.svg/, ./flags/xx.svg
  function isFlagLike(text) {
    if (!text || typeof text !== 'string') return false;
    var t = text.trim().toLowerCase();
    return t.includes('flags/') && t.endsWith('.svg');
  }

  // تحويل أي شكل إلى مسار مطلق صحيح: /flags/xx.svg
  function toAbsoluteFlagSrc(text) {
    var t = String(text || '').trim();
    while (t.startsWith('./')) t = t.slice(2);
    while (t.startsWith('/')) t = t.slice(1);
    while (t.endsWith('/')) t = t.slice(0, -1);
    if (!t.startsWith('flags/')) t = 'flags/' + t;
    return '/' + t;
  }

  function renderAsBigImage(container, src, altText) {
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'huge-flag-container smart-flag-wrap';
    var img = document.createElement('img');
    img.src = src;
    img.alt = altText || 'خمن الدولة من العلم';
    img.draggable = false;
    img.loading = 'eager';
    img.onerror = function () {
      wrap.innerHTML = '<div class="smart-flag-error">🏳️ تعذر تحميل العلم<br><small>' + src + '</small></div>';
    };
    wrap.appendChild(img);
    container.appendChild(wrap);
  }

  var originalRenderQuestion = window.renderQuestion;

  window.renderQuestion = function () {
    var result;
    try {
      if (typeof originalRenderQuestion === 'function') {
        result = originalRenderQuestion.apply(this, arguments);
      }
    } catch (e) {}

    try {
      var q = getCurrentQuestion();
      if (!q || !isFlagLike(q.question)) return result;

      var src = toAbsoluteFlagSrc(q.question);
      var questionEl = $('questionText');
      
      if (questionEl) {
        renderAsBigImage(questionEl, src, q.explanation ? '' : 'خمن الدولة من العلم');
        
        // إخفاء رقم السؤال والفئة لأنها لا معنى لها مع الأعلام
        var numEl = $('questionNumber');
        var catEl = $('categoryBadge');
        if (numEl) numEl.style.display = 'none';
        if (catEl) catEl.textContent = '🏳️ خمن الدولة';
      }

      // منطقة الاختيارات تصبح تلميحاً بسيطاً
      var grid = $('optionsGrid');
      if (grid) {
        grid.innerHTML = '<div class="think-pill huge-flag-hint">🔍 حدّد الدولة من شكل العلم...</div>';
      }
    } catch (e) {
      console.warn('Smart flag render error:', e);
    }

    return result;
  };
})();

/* ═══ __CDN_FLAG_RENDER_V3__ ═══ */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  
  function getCurrentQuestion() {
    var st = window.state;
    if (!st || !Array.isArray(st.questions)) return null;
    return st.questions[st.currentIndex] || null;
  }

  // التحقق مما إذا كان السؤال رابط صورة خارجي
  function isImageUrl(text) {
    if (!text || typeof text !== 'string') return false;
    var t = text.trim().toLowerCase();
    return (t.startsWith('http://') || t.startsWith('https://')) && 
           (t.includes('.png') || t.includes('.jpg') || t.includes('.jpeg') || t.includes('.svg') || t.includes('.webp'));
  }

  function renderImage(container, src) {
    container.innerHTML = '';
    
    var wrapper = document.createElement('div');
    wrapper.className = 'huge-flag-container cdn-flag-wrap';
    
    var img = document.createElement('img');
    img.src = src;
    img.alt = 'خمن الدولة من العلم';
    img.draggable = false;
    img.loading = 'eager';
    
    // معالجة خطأ التحميل (لو انقطع النت مثلاً)
    img.onerror = function() {
      wrapper.innerHTML = '<div class="smart-flag-error"> تعذر تحميل الصورة<br><small>تحقق من الاتصال</small></div>';
    };
    
    wrapper.appendChild(img);
    container.appendChild(wrapper);
  }

  var originalRenderQuestion = window.renderQuestion;

  window.renderQuestion = function () {
    var result;
    try {
      if (typeof originalRenderQuestion === 'function') {
        result = originalRenderQuestion.apply(this, arguments);
      }
    } catch (e) {}

    try {
      var q = getCurrentQuestion();
      if (!q || !isImageUrl(q.question)) return result;

      var questionEl = $('questionText');
      
      if (questionEl) {
        renderImage(questionEl, q.question);
        
        // إخفاء التفاصيل الثانوية للتركيز على الصورة
        var numEl = $('questionNumber');
        var catEl = $('categoryBadge');
        if (numEl) numEl.style.display = 'none';
        if (catEl) catEl.textContent = '🏳️ خمن الدولة';
      }

      var grid = $('optionsGrid');
      if (grid) {
        grid.innerHTML = '<div class="think-pill huge-flag-hint">🔍 حدّد الدولة من شكل العلم...</div>';
      }
    } catch (e) {
      console.warn('CDN Flag Render Error:', e);
    }

    return result;
  };
})();

/* ═══ __LOCAL_FLAG_RENDER_V4__ ═══ */
(function () {
  'use strict';

  function isLocalFlagPath(text) {
    if (!text || typeof text !== 'string') return false;
    var t = text.trim().toLowerCase();
    return t.startsWith('/flags/') && t.endsWith('.svg');
  }

  function renderLocalFlag(container, src) {
    container.innerHTML = '';
    container.style.cssText =
      'display:flex!important;align-items:center!important;justify-content:center!important;' +
      'min-height:clamp(220px,50vh,400px)!important;padding:15px!important;' +
      'background:rgba(255,255,255,.02)!important;border-radius:16px!important;' +
      'border:2px solid rgba(255,211,110,.2)!important;';

    var img = document.createElement('img');
    img.src = src;
    img.alt = 'خمن الدولة من العلم';
    img.draggable = false;
    img.loading = 'eager';
    img.style.cssText =
      'max-width:85%!important;max-height:85%!important;width:auto!important;height:auto!important;' +
      'object-fit:contain!important;border-radius:8px!important;' +
      'box-shadow:0 15px 50px rgba(0,0,0,.6),0 0 40px rgba(255,211,110,.1)!important;' +
      'filter:drop-shadow(0 4px 12px rgba(0,0,0,.5)) brightness(1.05)!important;';

    img.onerror = function () {
      container.innerHTML =
        '<div style="color:#ff83bd;font-size:18px;font-weight:900;text-align:center;padding:40px;">' +
        '🏳️ تعذر تحميل العلم<br><small style="color:#9298bf;font-size:12px;margin-top:10px;display:block;">' +
        src + '</small></div>';
    };

    container.appendChild(img);
  }

  var originalRenderQuestion = window.renderQuestion;

  window.renderQuestion = function () {
    var result;
    try {
      if (typeof originalRenderQuestion === 'function') {
        result = originalRenderQuestion.apply(this, arguments);
      }
    } catch (e) {}

    try {
      var st = window.state;
      if (!st || !Array.isArray(st.questions)) return result;

      var q = st.questions[st.currentIndex];
      
      // التحقق من المسار المحلي أو الرابط الخارجي
      var isFlag = isLocalFlagPath(q.question) || 
                   (typeof q.question === 'string' && q.question.startsWith('http') && q.question.includes('flag'));
      
      if (!q || !isFlag) return result;

      var questionEl = document.getElementById('questionText');
      if (questionEl) {
        renderLocalFlag(questionEl, q.question);
      }

      var numEl = document.getElementById('questionNumber');
      var catEl = document.getElementById('categoryBadge');
      if (numEl) numEl.style.display = 'none';
      if (catEl) catEl.textContent = '🏳️ خمن الدولة';

      var grid = document.getElementById('optionsGrid');
      if (grid) {
        grid.innerHTML =
          '<div class="think-pill" style="font-size:15px!important;color:#ffd36e!important;font-weight:800!important;">' +
          '🔍 حدّد الدولة من شكل العلم...</div>';
      }
    } catch (e) {
      console.warn('Local flag render error:', e);
    }

    return result;
  };
})();

/* ═══ EMPTY_GAME_GUARD_V1 — يمنع دخول شاشة اللعب بدون أسئلة (أي نسخة app.js) ═══ */
(function () {
  'use strict';
  if (window.__EMPTY_GAME_GUARD_V1__) return;
  window.__EMPTY_GAME_GUARD_V1__ = true;
  var orig = window.showScreen;
  if (typeof orig !== 'function') return;
  window.showScreen = function (id) {
    if (id === 'gameScreen') {
      var st = window.state || null;
      if (!st || !Array.isArray(st.questions) || st.questions.length === 0) {
        if (typeof window.showToast === 'function') {
          window.showToast('لا توجد أسئلة جاهزة — تحقق من السيرفر ثم أعد المحاولة', 'SHOW CONTROL');
        }
        if (typeof window.hideLoading === 'function') window.hideLoading();
        return;
      }
    }
    return orig.apply(this, arguments);
  };
})();
/* ═══ POINT_PICK_V1 — أزرار +5 / +3 / +1 مع اختيار الفريق واحتفال ═══ */
(function () {
  'use strict';
  function injectStyle() {
    if (document.getElementById('pointPickStyle')) return;
    var st = document.createElement('style');
    st.id = 'pointPickStyle';
    st.textContent = '.score-actions{grid-template-columns:repeat(5,1fr)!important}.point-add-control{border-color:rgba(100,236,173,.4);color:var(--green);font-weight:900}.point-add-control.point-big{border-color:rgba(255,211,110,.55);color:var(--gold-hot)}.point-pick-teams{display:flex;gap:8px;margin:12px 0}.point-pick-btn{flex:1;min-height:54px;font-size:15px;font-weight:900;border-radius:12px;border:0;color:#fff;cursor:pointer}@media(max-width:430px){.score-actions{grid-template-columns:repeat(3,1fr)!important}}';
    document.head.appendChild(st);
  }
  function build() {
    injectStyle();
    var host = document.querySelector('.score-actions');
    if (!host || document.getElementById('pointPickOverlay')) return;
    var gp = document.getElementById('girlsPlusBtn');
    var bp = document.getElementById('boysPlusBtn');
    if (gp) gp.style.display = 'none';
    if (bp) bp.style.display = 'none';
    [5, 3, 1].forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'text-control point-add-control' + (v === 5 ? ' point-big' : '');
      b.dataset.points = String(v);
      b.innerHTML = '<span>✦</span> +' + v;
      b.addEventListener('click', function () { openPick(v); });
      host.insertBefore(b, host.firstChild);
    });
    var ov = document.createElement('div');
    ov.id = 'pointPickOverlay';
    ov.className = 'overlay hidden';
    ov.innerHTML = '<div class="overlay-card"><span class="overlay-kicker">POINT TARGET</span><h2>أضف النقاط لفريق</h2><p id="pointPickValue" style="color:var(--gold-hot);font-weight:900;font-size:15px;margin:6px 0 2px">+5</p><div class="point-pick-teams"><button id="pointPickGirls" type="button" class="point-pick-btn" style="background:var(--pink)">👧 البنات</button><button id="pointPickBoys" type="button" class="point-pick-btn" style="background:var(--cyan-deep)">👦 الشباب</button></div><button id="pointPickCancel" type="button" class="deck-button">إلغاء</button></div>';
    document.body.appendChild(ov);
    var pending = 1;
    function openPick(v) {
      pending = v;
      var label = document.getElementById('pointPickValue');
      if (label) label.textContent = '+' + v + ' نقطة';
      ov.classList.remove('hidden');
      if (window.playSound) window.playSound('tick', 0.3);
    }
    function closePick() { ov.classList.add('hidden'); }
    ov.addEventListener('click', function (e) { if (e.target === ov) closePick(); });
    document.getElementById('pointPickGirls').addEventListener('click', function () { closePick(); if (window.applyPoint) window.applyPoint('girls', pending); });
    document.getElementById('pointPickBoys').addEventListener('click', function () { closePick(); if (window.applyPoint) window.applyPoint('boys', pending); });
    document.getElementById('pointPickCancel').addEventListener('click', closePick);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();

/* ═══ AUDIO_FAILSAFE_V2 — أي استثناء في مسار الصوت يسقط فورًا إلى HTMLAudio ═══ */
(function () {
  'use strict';
  if (window.__AUDIO_FAILSAFE_V2__) return;
  window.__AUDIO_FAILSAFE_V2__ = true;
  var orig = window.playSound;
  if (typeof orig !== 'function') return;
  window.playSound = function (key, volume) {
    try { return orig(key, volume); }
    catch (e) {
      try {
        var a = new Audio('/sounds/' + key + '.mp3');
        a.volume = 0.9;
        a.play().catch(function () {});
      } catch (e2) {}
    }
  };
})();
