const DEFAULT_ENDPOINT = '/live';
const OPERATOR_KEY_STORAGE_KEY = 'wcq_operator_write_key_v1';

function clean(value, max = 240) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

function writeRequest(endpoint) {
  const url = new URL(endpoint, window.location.href);
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (url.origin === window.location.origin) {
    try {
      const key = window.sessionStorage.getItem(OPERATOR_KEY_STORAGE_KEY);
      if (key) headers['X-Operator-Key'] = key;
    } catch {}
  }
  return { url, headers };
}

export class TikTokLiveClient {
  constructor({ endpoint = DEFAULT_ENDPOINT, onEvent = () => {}, onStatus = () => {} } = {}) {
    this.endpoint = endpoint.replace(/\/$/, '');
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.source = null;
    this.status = 'offline';
    this.username = '';
  }

  async connect({ uniqueId } = {}) {
    const requestedUser = clean(uniqueId, 100).replace(/^@/, '');
    const request = writeRequest(`${this.endpoint}/connect`);
    const response = await fetch(request.url.href, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify({ uniqueId: requestedUser })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'تعذر بدء اتصال TikTok LIVE');
    this.username = requestedUser;
    this.openEvents();
    this.setStatus(this.statusFromPayload(data.status), { ...data, requestedUser });
    return { ...data, requestedUser };
  }

  statusFromPayload(payload = {}) {
    if (payload.connected) return 'connected';
    const states = Array.isArray(payload.accounts) ? payload.accounts.map((account) => account.status) : [];
    if (states.some((status) => ['connecting', 'retry', 'waiting', 'signblocked'].includes(status))) return 'connecting';
    return 'offline';
  }

  openEvents() {
    if (this.source) this.source.close();
    this.source = new EventSource(`${this.endpoint}/events`);
    this.source.onopen = () => {
      if (this.status === 'reconnecting') this.setStatus('connecting');
    };
    this.source.onerror = () => this.setStatus('reconnecting');
    this.source.onmessage = (message) => {
      let envelope = {};
      try { envelope = JSON.parse(message.data); } catch { envelope = { type: 'unknown', payload: { raw: message.data } }; }
      const type = String(envelope.type || 'unknown');
      const payload = envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : {};
      if (type === 'status' || type === 'hello') this.setStatus(this.statusFromPayload(payload), payload);
      else if (type === 'connected') this.setStatus('connected', payload);
      else if (type === 'disconnected' || type === 'liveEnd') this.setStatus('offline', payload);
      else if (type === 'error') this.setStatus('error', payload);
      this.onEvent({ type, ...payload });
    };
  }

  async disconnect({ uniqueId } = {}) {
    const username = clean(uniqueId || this.username, 100).replace(/^@/, '');
    if (this.source) { this.source.close(); this.source = null; }
    if (!username) {
      this.setStatus('offline');
      return { ok: true, mode: 'local-event-stream' };
    }
    const request = writeRequest(`${this.endpoint}/disconnect`);
    const response = await fetch(request.url.href, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify({ username })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      this.setStatus('error', data);
      throw new Error(data.error || 'تعذر فصل اتصال TikTok LIVE على الخادم');
    }
    this.username = '';
    this.setStatus('offline', data);
    return data;
  }

  setStatus(status, data = {}) { this.status = status; this.onStatus({ status, ...data }); }
}

export function createTikTokLiveClient(options) { return new TikTokLiveClient(options); }
