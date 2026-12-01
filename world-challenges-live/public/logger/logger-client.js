/* ═══ FRONTEND LOGGER CLIENT — Production-Ready v1 ═══ */
(function() {
  'use strict';
  if (window.__LOGGER_CLIENT_V1__) return;
  window.__LOGGER_CLIENT_V1__ = true;

  const LOG_ENDPOINT = '/api/logger/ingest';
  const MAX_LOCAL = 500;
  let localBuffer = [];
  let flushTimer = null;
  let enabled = true;

  function send(entry) {
    if (!enabled) return;
    localBuffer.push(entry);
    if (localBuffer.length > MAX_LOCAL) localBuffer.shift();
    if (!flushTimer) {
      flushTimer = setTimeout(flush, 800);
    }
  }

  function flush() {
    flushTimer = null;
    if (!localBuffer.length) return;
    const batch = localBuffer.slice();
    localBuffer = [];
    try {
      fetch(LOG_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: batch, page: window.__LOGGER_PAGE__ || 'unknown' })
      }).catch(() => {});
    } catch (e) {}
  }

  function createEntry(level, category, message, data) {
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      ts: Date.now(),
      tsISO: new Date().toISOString(),
      level,
      source: 'frontend',
      page: window.__LOGGER_PAGE__ || 'unknown',
      category,
      message,
      data: data || null
    };
  }

  window.__Logger = {
    log: (level, category, message, data) => send(createEntry(level, category, message, data)),
    info: (category, message, data) => send(createEntry('info', category, message, data)),
    warn: (category, message, data) => send(createEntry('warn', category, message, data)),
    error: (category, message, data) => send(createEntry('error', category, message, data)),
    enable: () => { enabled = true; },
    disable: () => { enabled = false; },
    flush,
    getLocal: () => localBuffer.slice()
  };

  window.addEventListener('beforeunload', flush);
  setInterval(flush, 3000);

  console.log('[Logger] Frontend client initialized');
})();
