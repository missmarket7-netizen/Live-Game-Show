(() => {
  'use strict';
  const TEAMS = ['girls', 'boys'];
  const safeText = (value, max = 80) => String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  function normalizeSnapshot(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const source = raw.schemaVersion === 1 ? raw : null;
    if (!source) return null;
    const question = source.question && typeof source.question === 'object' ? source.question : {};
    const scores = source.scores && typeof source.scores === 'object' ? source.scores : {};
    const timer = source.timer && typeof source.timer === 'object' ? source.timer : {};
    const captains = source.captains && typeof source.captains === 'object' ? source.captains : {};
    const sentAt = Number(source.sentAt);
    if (!Number.isFinite(sentAt) || sentAt <= 0) return null;
    const answerAllowed = Boolean(source.ready && (question.revealed || (!timer.running && Number(timer.remainingSeconds) <= 0)));
    return {
      sentAt, ready: Boolean(source.ready),
      scores: { girls: Number(scores.girls) || 0, boys: Number(scores.boys) || 0 },
      question: { text: safeText(question.text, 320) || 'ماروو بانتظار السؤال…', category: safeText(question.category, 48) || 'سؤال المواجهة', index: Number(question.index) || 0, total: Number(question.total) || 0, media: safeText(question.media, 240), revealed: Boolean(question.revealed), answer: answerAllowed ? safeText(question.answer, 160) : '' },
      timer: { remainingSeconds: Math.max(0, Number(timer.remainingSeconds) || 0), durationSeconds: Math.max(1, Number(timer.durationSeconds) || 30), running: Boolean(timer.running) },
      captains: { girls: Array.isArray(captains.girls) ? captains.girls.map((x) => safeText(x, 48)).filter(Boolean).slice(0, 5) : [], boys: Array.isArray(captains.boys) ? captains.boys.map((x) => safeText(x, 48)).filter(Boolean).slice(0, 5) : [] },
      roundNumber: Math.max(1, Number(source.roundNumber) || 1)
    };
  }
  function celebration(team, name, duration = 4200) {
    if (!TEAMS.includes(team)) return null;
    const cleanName = safeText(name, 42);
    if (!cleanName) return null;
    return { team, name: cleanName, duration: Math.max(1200, Math.min(10000, Number(duration) || 4200)), startedAt: Date.now() };
  }
  function connectionMode(now, lastLocal, lastServer, ttl = 5500) {
    const fresh = (value) => Number.isFinite(value) && value > 0 && now - value <= ttl;
    if (fresh(lastServer)) return 'server';
    if (fresh(lastLocal)) return 'local';
    return 'offline';
  }
  window.MarooStageState = Object.freeze({ normalizeSnapshot, celebration, connectionMode, safeText });
})();
