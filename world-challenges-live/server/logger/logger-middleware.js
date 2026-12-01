/* ═══ VISUAL LOGGER MIDDLEWARE — Production-Ready v1 ═══ */
import { EventEmitter } from "node:events";

const MAX_EVENTS = 5000;
const MAX_SSE_CLIENTS = 20;

export class LoggerService extends EventEmitter {
  constructor() {
    super();
    this.events = [];
    this.stats = {
      total: 0,
      errors: 0,
      aiCalls: 0,
      apiCalls: 0,
      sseConnections: 0,
      startTime: Date.now()
    };
    this.sseClients = new Set();
    this.enabled = true;
  }

  log(event) {
    if (!this.enabled) return;
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      ts: Date.now(),
      tsISO: new Date().toISOString(),
      level: event.level || "info",
      source: event.source || "unknown",
      category: event.category || "general",
      message: event.message || "",
      data: event.data || null,
      duration: event.duration || null,
      stack: event.stack || null
    };
    this.events.unshift(entry);
    if (this.events.length > MAX_EVENTS) this.events.length = MAX_EVENTS;
    this.stats.total += 1;
    if (entry.level === "error") this.stats.errors += 1;
    if (entry.category === "ai") this.stats.aiCalls += 1;
    if (entry.category === "api") this.stats.apiCalls += 1;
    this.emit("event", entry);
    this.broadcast(entry);
  }

  broadcast(entry) {
    const data = `data: ${JSON.stringify({ type: "log", event: entry })}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(data);
      } catch (e) {
        this.sseClients.delete(client);
        this.stats.sseConnections = this.sseClients.size;
      }
    }
  }

  addSSEClient(res) {
    if (this.sseClients.size >= MAX_SSE_CLIENTS) {
      res.status(429).json({ error: "too_many_logger_clients" });
      return false;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write(`data: ${JSON.stringify({ type: "hello", stats: this.stats, count: this.events.length })}\n\n`);
    for (const entry of this.events.slice(0, 100).reverse()) {
      res.write(`data: ${JSON.stringify({ type: "log", event: entry })}\n\n`);
    }
    this.sseClients.add(res);
    this.stats.sseConnections = this.sseClients.size;
    res.on("close", () => {
      this.sseClients.delete(res);
      this.stats.sseConnections = this.sseClients.size;
    });
    return true;
  }

  getEvents(filters = {}) {
    let filtered = this.events;
    if (filters.level) filtered = filtered.filter(e => e.level === filters.level);
    if (filters.category) filtered = filtered.filter(e => e.category === filters.category);
    if (filters.source) filtered = filtered.filter(e => e.source === filters.source);
    if (filters.search) {
      const s = filters.search.toLowerCase();
      filtered = filtered.filter(e => 
        e.message.toLowerCase().includes(s) || 
        (e.data && JSON.stringify(e.data).toLowerCase().includes(s))
      );
    }
    if (filters.limit) filtered = filtered.slice(0, filters.limit);
    return filtered;
  }

  getStats() {
    return {
      ...this.stats,
      uptime: Date.now() - this.stats.startTime,
      eventsInMemory: this.events.length,
      sseClients: this.stats.sseConnections
    };
  }

  clear() {
    this.events = [];
    this.stats = { total: 0, errors: 0, aiCalls: 0, apiCalls: 0, sseConnections: this.stats.sseConnections, startTime: Date.now() };
  }
}

export const loggerService = new LoggerService();

export function createLoggerMiddleware(service) {
  return function loggerMiddleware(req, res, next) {
    const start = Date.now();
    const originalEnd = res.end;
    res.end = function(...args) {
      const duration = Date.now() - start;
      const level = res.statusCode >= 400 ? "error" : res.statusCode >= 300 ? "warn" : "info";
      service.log({
        level,
        source: "http",
        category: "api",
        message: `${req.method} ${req.path} → ${res.statusCode}`,
        data: {
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          duration,
          ip: req.ip
        },
        duration
      });
      originalEnd.apply(res, args);
    };
    next();
  };
}

export function trackAI(provider, duration, success, error = null) {
  loggerService.log({
    level: success ? "info" : "error",
    source: "ai",
    category: "ai",
    message: success ? `AI ${provider} succeeded` : `AI ${provider} failed`,
    data: { provider, duration, success, error: error?.message || null },
    duration
  });
}

export function trackEvent(category, message, data = null, level = "info") {
  loggerService.log({ level, source: "server", category, message, data });
}
