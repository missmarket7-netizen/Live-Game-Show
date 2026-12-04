/* موصل TikTok LIVE المجاني/ Euler؛ مفاتيح الخدمة خادمية والإدخال اليدوي دائمًا متاح. */
import { EventEmitter } from "node:events";
import WebSocket from "ws";
import { liveChatFromEvent, liveErrorCode, liveGiftFromEvent, liveUserFromEvent, liveViewerCountFromEvent, isIntermediateGiftStreak } from "./live-event-mapper.js";
import { requireOperatorWrite } from "./operator-auth.js";
import { operatorApiWriteRateLimiter } from "./operator-rate-limit.js";
import { buildEulerWebSocketUrl, decodeEulerFrame } from "./euler-live-transport.js";

export { buildEulerWebSocketUrl };

let connectorPromise = null;
const MAX_CONNECTIONS = 2;

async function loadConnector() {
  if (!connectorPromise) {
    connectorPromise = import("tiktok-live-connector").then((mod) => {
      if (typeof mod.TikTokLiveConnection !== "function" || typeof mod.deserializeWebSocketMessage !== "function" || !mod.WebcastEvent || !mod.ControlEvent || !mod.ControlAction) {
        throw new Error("إصدار مكتبة TikTok LIVE غير متوافق مع واجهة المشروع.");
      }
      return mod;
    });
  }
  return connectorPromise;
}

function cleanUsername(value) {
  return String(value || "").trim().replace(/^@/, "").slice(0, 100);
}
function accountKey(value) {
  return cleanUsername(value).toLocaleLowerCase();
}

const ACCOUNTS = [
  { username: cleanUsername(process.env.TIKTOK_USERNAME) },
  { username: cleanUsername(process.env.TIKTOK_USERNAME_2) }
].filter((account, index, all) => account.username && all.findIndex((other) => accountKey(other.username) === accountKey(account.username)) === index);
const EULERSTREAM_API_KEY = String(process.env.EULERSTREAM_API_KEY || "").trim();

function normLiveText(value) {
  return String(value || "")
    .toLocaleLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "ا")
    .replace(/\s+/g, " ")
    .trim();
}

const AUDIENCE_PREFIX = normLiveText(process.env.AUDIENCE_JOIN_PREFIX || "انضم");
const AUDIENCE_GIRLS_COMMENT = normLiveText(process.env.AUDIENCE_GIRLS_COMMENT || "ملكة");
const AUDIENCE_BOYS_COMMENT = normLiveText(process.env.AUDIENCE_BOYS_COMMENT || "ملك");
const AUDIENCE_GIRLS_GIFT = normLiveText(process.env.AUDIENCE_GIRLS_GIFT || "");
const AUDIENCE_BOYS_GIFT = normLiveText(process.env.AUDIENCE_BOYS_GIFT || "");
const LOUNGE_JOIN_COMMENTS = new Set(["good live", "عالم التحديات", "تحدي مروان", "قدها"].map(normLiveText));
const LOUNGE_GIFT_ACTIONS = [
  { action: "CHEER", duration: 2600, names: ["قلب صغير", "small heart", "heart me"] },
  { action: "COMEDY", duration: 3200, names: ["كرة بتدور", "كرة تدور", "spinning ball", "ball"] },
  { action: "DANCE", duration: 6200, names: ["قلب", "heart"] },
  { action: "RUN_CHAOS", duration: 7200, names: ["العطر", "عطر", "perfume"] },
  { action: "FLIP_DANCE", duration: 7800, names: ["الدونتس", "دونتس", "donut", "doughnut"] },
  { action: "SOLO_DANCE", duration: 9000, names: ["قلب بايدي", "قلب بيدي", "heart hands", "hands heart"] },
  { action: "ZERO_GRAVITY", duration: 11000, names: ["كورجي", "corgi"] }
].map((rule) => ({ ...rule, names: rule.names.map(normLiveText) }));
const COMMUNITY_GIFTS = new Set(["love you", "love me", "أحبك", "أحبني", "love"].map(normLiveText));

const clients = new Set();
const connections = new Map();
const stats = { likes: new Map(), shares: new Map(), follows: new Map(), chats: new Map(), gifts: new Map() };
const recent = { follows: [], gifts: [], joins: [], chats: [] };
const profiles = new Map();
const recentLikeKeys = [];
const recentShareKeys = [];
let followerCount = 0;
let latestFollower = null;
let lastEventAt = null;
let leaderboardTimer = null;

const diagnostics = {
  processStartedAt: new Date().toISOString(),
  sse: { opened: 0, closed: 0, writeErrors: 0 },
  events: { broadcasts: 0, lastType: null, lastAt: null, counts: Object.create(null) },
  connector: {
    attempts: 0, successfulConnections: 0, failures: 0, errors: 0,
    disconnects: 0, reconnectsScheduled: 0,
    lastErrorAt: null, lastErrorClass: null, lastReconnectScheduledAt: null
  }
};

function noteProfile(rawEvent) {
  const user = liveUserFromEvent(rawEvent);
  const key = String(user.uniqueId || user.name || "").trim();
  if (!key) return "";
  const previous = profiles.get(key) || {};
  profiles.set(key, {
    name: user.name || previous.name || key,
    uniqueId: user.uniqueId || previous.uniqueId || "",
    avatar: user.avatar || previous.avatar || ""
  });
  return key;
}
function profileOf(key) { return profiles.get(key) || { name: key, uniqueId: "", avatar: "" }; }
function push(list, item, max) { list.unshift(item); if (list.length > max) list.pop(); }
function bump(map, key, amount) {
  if (!key) return;
  const parsed = Number(amount);
  const increment = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  map.set(key, (map.get(key) || 0) + increment);
}
function pushRecentKey(list, key) {
  if (!key) return;
  const index = list.indexOf(key);
  if (index >= 0) list.splice(index, 1);
  list.unshift(key);
  if (list.length > 12) list.pop();
}

function getLeaderboard() {
  const top = (map) => [...map.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 10)
    .map(([key, count]) => Object.assign({ count }, profileOf(key)));
  return {
    likes: top(stats.likes),
    shares: top(stats.shares),
    followers: top(stats.follows),
    followerCount,
    latestFollower,
    chats: top(stats.chats),
    gifts: top(stats.gifts),
    recentLikes: recentLikeKeys.slice(0, 3).map(profileOf),
    recentShares: recentShareKeys.slice(0, 3).map(profileOf)
  };
}

function overallStatus() {
  const accounts = Array.from(connections.values()).map((state) => ({
    username: state.account.username,
    status: state.status,
    connected: state.status === "live",
    errorCode: state.errorCode,
    lastEventAt: state.lastEventAt
  }));
  return {
    connected: accounts.some((account) => account.connected),
    accounts,
    lastEventAt,
    connector: EULERSTREAM_API_KEY ? "eulerstream-websocket" : "tiktok-live-connector",
    signMode: EULERSTREAM_API_KEY ? "euler-api-key" : "euler-community-free",
    apiKeyConfigured: Boolean(EULERSTREAM_API_KEY),
    sessionUsed: false,
    authenticatedWebsocketEnabled: false,
    audienceImport: {
      commentPrefix: Boolean(AUDIENCE_PREFIX),
      girlsComment: Boolean(AUDIENCE_GIRLS_COMMENT),
      boysComment: Boolean(AUDIENCE_BOYS_COMMENT),
      girlsGift: Boolean(AUDIENCE_GIRLS_GIFT),
      boysGift: Boolean(AUDIENCE_BOYS_GIFT)
    }
  };
}

function broadcast(type, payload = {}) {
  lastEventAt = new Date().toISOString();
  diagnostics.events.broadcasts += 1;
  diagnostics.events.lastType = String(type || "unknown").slice(0, 64);
  diagnostics.events.lastAt = lastEventAt;
  diagnostics.events.counts[diagnostics.events.lastType] = (diagnostics.events.counts[diagnostics.events.lastType] || 0) + 1;
  const data = JSON.stringify({ type, payload: Object.assign({}, payload, { ts: Date.now() }) });
  for (const response of clients) {
    try { response.write(`data: ${data}\n\n`); }
    catch { diagnostics.sse.writeErrors += 1; clients.delete(response); }
  }
}
function broadcastLeaderboardSoon() {
  if (leaderboardTimer) return;
  leaderboardTimer = setTimeout(() => {
    leaderboardTimer = null;
    broadcast("leaderboard-update", getLeaderboard());
  }, 3000);
  leaderboardTimer.unref?.();
}

function audienceTeamFromComment(comment) {
  const text = normLiveText(comment);
  if (!text) return null;
  if (text === "ملكة" || (AUDIENCE_GIRLS_COMMENT && text === AUDIENCE_GIRLS_COMMENT)) return "girls";
  if (text === "ملك" || (AUDIENCE_BOYS_COMMENT && text === AUDIENCE_BOYS_COMMENT)) return "boys";
  const parts = text.split(" ");
  if (AUDIENCE_PREFIX && parts[0] === AUDIENCE_PREFIX) {
    const team = parts.slice(1).join(" ");
    if (["بنات", "بناتنا", "girls", "girl"].includes(team)) return "girls";
    if (["شباب", "الشباب", "boys", "boy"].includes(team)) return "boys";
  }
  return null;
}
function audienceTeamFromGift(giftKey) {
  const key = normLiveText(giftKey);
  if (AUDIENCE_GIRLS_GIFT && key === AUDIENCE_GIRLS_GIFT) return "girls";
  if (AUDIENCE_BOYS_GIFT && key === AUDIENCE_BOYS_GIFT) return "boys";
  return null;
}
function loungeActionFromGift(giftKey) {
  const key = normLiveText(giftKey);
  return LOUNGE_GIFT_ACTIONS.find((rule) => rule.names.includes(key)) || null;
}
function broadcastJoin(team, payload) {
  if (!team || !payload || !payload.name) return;
  const item = Object.assign({}, payload, { team });
  push(recent.joins, item, 12);
  broadcast("audience-join", item);
}
function attachConnectionEvents(connection, account, state, api) {
  const { WebcastEvent, ControlEvent } = api;

  connection.on(WebcastEvent.FOLLOW, (event = {}) => {
    const key = noteProfile(event);
    const user = profileOf(key);
    const item = { account: account.username, ...user };
    followerCount += 1;
    if (key) bump(stats.follows, key, 1);
    latestFollower = { name: user.name || "متابع", uniqueId: user.uniqueId || "", ts: Date.now() };
    push(recent.follows, item, 12);
    broadcast("follow", item);
    broadcastLeaderboardSoon();
  });

  connection.on(WebcastEvent.GIFT, (event = {}) => {
    if (isIntermediateGiftStreak(event)) return;
    const giftData = liveGiftFromEvent(event);
    const giftKey = normLiveText(giftData.giftKey);
    if (!giftKey) return;
    const key = noteProfile(event);
    const item = Object.assign({ account: account.username }, giftData, { giftKey });
    if (key) bump(stats.gifts, key, item.diamonds || item.count);
    push(recent.gifts, item, 12);
    broadcast("gift", item);
    broadcastLeaderboardSoon();
    const loungeRule = loungeActionFromGift(giftKey);
    if (loungeRule) broadcast("lounge-gift", Object.assign({}, item, { action: loungeRule.action, duration: loungeRule.duration }));
    broadcastJoin(audienceTeamFromGift(giftKey), Object.assign({}, item, { source: "gift" }));
    if (COMMUNITY_GIFTS.has(giftKey)) broadcast("community", item);
  });

  connection.on(WebcastEvent.LIKE, (event = {}) => {
    const key = noteProfile(event);
    const count = Number(event.likeCount ?? event.count ?? 1) || 1;
    if (key) bump(stats.likes, key, count);
    pushRecentKey(recentLikeKeys, key);
    broadcast("like", Object.assign({ count }, profileOf(key)));
    broadcastLeaderboardSoon();
  });

  connection.on(WebcastEvent.SHARE, (event = {}) => {
    const key = noteProfile(event);
    const count = Number(event.shareCount ?? event.count ?? 1) || 1;
    if (key) bump(stats.shares, key, count);
    pushRecentKey(recentShareKeys, key);
    broadcast("share", Object.assign({ count }, profileOf(key)));
    broadcastLeaderboardSoon();
  });

  connection.on(WebcastEvent.CHAT, (event = {}) => {
    const chat = liveChatFromEvent(event);
    if (!chat.comment) return;
    const key = noteProfile(event);
    if (key) bump(stats.chats, key, 1);
    const item = Object.assign({ account: account.username }, chat);
    push(recent.chats, item, 30);
    broadcast("chat", item);
    broadcastLeaderboardSoon();
    if (LOUNGE_JOIN_COMMENTS.has(normLiveText(chat.comment))) broadcast("lounge-join", Object.assign({}, item, { source: "comment" }));
    broadcastJoin(audienceTeamFromComment(chat.comment), Object.assign({}, item, { source: "comment" }));
  });

  connection.on(WebcastEvent.MEMBER, (event = {}) => {
    broadcast("member", Object.assign({ account: account.username }, liveUserFromEvent(event)));
  });

  connection.on(WebcastEvent.ROOM_USER, (event = {}) => {
    const count = liveViewerCountFromEvent(event);
    if (count !== null) broadcast("viewerCount", { count });
  });

  connection.on(WebcastEvent.STREAM_END, () => {
    if (state.stopped) return;
    state.status = "waiting";
    state.errorCode = "LIVE_OFFLINE";
    broadcast("status", overallStatus());
    state.retry(20000);
  });

  connection.on(ControlEvent.DISCONNECTED, () => {
    if (state.stopped) return;
    state.status = "waiting";
    state.errorCode = "DISCONNECTED";
    diagnostics.connector.disconnects += 1;
    broadcast("status", overallStatus());
    state.retry(10000);
  });

  connection.on(ControlEvent.ERROR, (error) => {
    state.errorCode = liveErrorCode(error);
    diagnostics.connector.errors += 1;
    diagnostics.connector.lastErrorAt = new Date().toISOString();
    diagnostics.connector.lastErrorClass = state.errorCode;
    if (state.status !== "live") broadcast("status", overallStatus());
  });
}

function startConnection(account) {
  const key = accountKey(account.username);
  if (!key) return null;
  const existing = connections.get(key);
  if (existing) return existing;

  const state = {
    key, account, status: "idle", errorCode: null, fails: 0, lastEventAt: null,
    connection: null, socket: null, timer: null, stopped: false, connecting: false, retry: null
  };
  connections.set(key, state);

  state.retry = (delay) => {
    if (state.stopped || state.timer) return;
    diagnostics.connector.reconnectsScheduled += 1;
    diagnostics.connector.lastReconnectScheduledAt = new Date().toISOString();
    state.timer = setTimeout(() => {
      state.timer = null;
      void connect();
    }, delay);
    state.timer.unref?.();
  };

  const fail = (error) => {
    if (state.stopped) return;
    state.errorCode = liveErrorCode(error);
    state.fails += 1;
    state.status = state.errorCode === "LIVE_OFFLINE" ? "waiting" : "retry";
    diagnostics.connector.failures += 1;
    diagnostics.connector.lastErrorAt = new Date().toISOString();
    diagnostics.connector.lastErrorClass = state.errorCode;
    if (state.fails === 1 || state.fails % 10 === 0) console.warn(`[TikTok LIVE] اتصال ${state.errorCode}; إعادة المحاولة بهدوء.`);
    broadcast("status", overallStatus());
    state.retry(state.errorCode === "LIVE_OFFLINE" ? 20000 : Math.min(60000, 8000 * state.fails));
  };

  async function connect() {
    if (state.stopped || state.connecting || state.status === "live") return;
    state.connecting = true;
    state.status = "connecting";
    diagnostics.connector.attempts += 1;
    broadcast("status", overallStatus());
    try {
      const api = await loadConnector();
      if (!EULERSTREAM_API_KEY) {
        const connection = new api.TikTokLiveConnection(account.username, {
          enableExtendedGiftInfo: true,
          fetchRoomInfoOnConnect: true
        });
        state.connection = connection;
        attachConnectionEvents(connection, account, state, api);
        await connection.connect();
        if (state.stopped) {
          await connection.disconnect();
          return;
        }
        state.status = "live";
        state.errorCode = null;
        state.fails = 0;
        state.lastEventAt = new Date().toISOString();
        diagnostics.connector.successfulConnections += 1;
        console.info(`[TikTok LIVE] تم فتح الاتصال المجاني للحساب ${account.username}.`);
        broadcast("status", overallStatus());
        return;
      }
      const eventBus = new EventEmitter();
      const socket = new WebSocket(buildEulerWebSocketUrl(account.username, EULERSTREAM_API_KEY), {
        handshakeTimeout: 15000,
        maxPayload: 8 * 1024 * 1024
      });
      state.socket = socket;
      state.connection = {
        disconnect: () => new Promise((resolve) => {
          if (socket.readyState === WebSocket.CLOSED) return resolve();
          const timeout = setTimeout(() => { socket.terminate(); resolve(); }, 2500);
          socket.once("close", () => { clearTimeout(timeout); resolve(); });
          try { socket.close(1000, "operator disconnect"); } catch { clearTimeout(timeout); resolve(); }
        })
      };
      attachConnectionEvents(eventBus, account, state, api);

      socket.on("open", () => {
        if (state.stopped) {
          void state.connection?.disconnect();
          return;
        }
        state.status = "live";
        state.errorCode = null;
        state.fails = 0;
        state.lastEventAt = new Date().toISOString();
        diagnostics.connector.successfulConnections += 1;
        console.info(`[Euler LIVE] تم فتح WebSocket للحساب ${account.username}.`);
        broadcast("status", overallStatus());
      });

      socket.on("message", (data) => {
        void decodeEulerFrame(data, api).then(({ events }) => {
          for (const item of events) {
            eventBus.emit(item.event, item.data);
            if (item.event === api.WebcastEvent.STREAM_END) {
              state.status = "waiting";
              state.errorCode = "LIVE_OFFLINE";
              broadcast("status", overallStatus());
              state.retry(20000);
              try { socket.close(1000, "stream ended"); } catch {}
            }
          }
        }).catch((error) => {
          diagnostics.connector.errors += 1;
          diagnostics.connector.lastErrorAt = new Date().toISOString();
          diagnostics.connector.lastErrorClass = "EULER_DECODE_ERROR";
          if (state.status !== "live") broadcast("status", overallStatus());
          void error;
        });
      });

      socket.on("error", (error) => {
        state.errorCode = liveErrorCode(error);
        diagnostics.connector.errors += 1;
        diagnostics.connector.lastErrorAt = new Date().toISOString();
        diagnostics.connector.lastErrorClass = state.errorCode;
        if (state.status !== "live") broadcast("status", overallStatus());
      });

      socket.on("close", (code, reason) => {
        state.socket = null;
        state.connection = null;
        if (state.stopped) return;
        const text = Buffer.from(reason || []).toString("utf8").slice(0, 160);
        const closeError = text ? new Error(text) : new Error(`Euler WebSocket closed (${code})`);
        state.status = "waiting";
        state.errorCode = liveErrorCode(closeError);
        diagnostics.connector.disconnects += 1;
        broadcast("status", overallStatus());
        state.retry(state.errorCode === "LIVE_OFFLINE" ? 20000 : Math.min(60000, 8000 * Math.max(1, state.fails + 1)));
      });
    } catch (error) {
      try { await state.connection?.disconnect(); } catch {}
      fail(error);
    } finally {
      state.connecting = false;
    }
  }

  void connect();
  return state;
}

async function stopConnection(username) {
  const key = accountKey(username);
  const state = connections.get(key);
  if (!state) return false;
  state.stopped = true;
  if (state.timer) clearTimeout(state.timer);
  state.timer = null;
  try { await state.connection?.disconnect(); } catch {}
  state.status = "offline";
  connections.delete(key);
  broadcast("status", overallStatus());
  return true;
}

export function attachLiveRoutes(app) {
  app.post("/live/connect", operatorApiWriteRateLimiter, requireOperatorWrite, (req, res) => {
    const username = cleanUsername(req.body?.uniqueId || req.body?.username);
    if (!/^[A-Za-z0-9._-]{2,100}$/.test(username)) {
      return res.status(400).json({ error: "أدخل username صالحًا للبث؛ Room ID وحده لا يكفي." });
    }
    const key = accountKey(username);
    const configured = ACCOUNTS.find((account) => accountKey(account.username) === key);
    let state = connections.get(key);
    if (!state) {
      if (connections.size >= MAX_CONNECTIONS) {
        return res.status(429).json({ error: "وصل المشروع إلى حد الاتصال المجاني بحسابين. افصل حسابًا أولًا." });
      }
      state = startConnection(configured || { username });
    }
    return res.json({ ok: true, username: state.account.username, status: overallStatus() });
  });

  app.post("/live/disconnect", operatorApiWriteRateLimiter, requireOperatorWrite, async (req, res) => {
    const username = cleanUsername(req.body?.uniqueId || req.body?.username);
    if (!/^[A-Za-z0-9._-]{2,100}$/.test(username)) {
      return res.status(400).json({ error: "أدخل username صالحًا للفصل." });
    }
    const stopped = await stopConnection(username);
    if (!stopped) return res.status(404).json({ error: "لا يوجد اتصال بهذا الحساب." });
    return res.json({ ok: true, status: overallStatus() });
  });

  app.get("/live/events", (req, res) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write(`data: ${JSON.stringify({ type: "hello", payload: overallStatus() })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "leaderboard-update", payload: getLeaderboard() })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "recent-follows", payload: { follows: recent.follows } })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "recent-gifts", payload: { gifts: recent.gifts } })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "recent-joins", payload: { joins: recent.joins } })}\n\n`);
    clients.add(res);
    diagnostics.sse.opened += 1;
    const heartbeat = setInterval(() => {
      try { res.write(": keepalive\n\n"); }
      catch { clients.delete(res); clearInterval(heartbeat); }
    }, 15000);
    heartbeat.unref?.();
    req.on("close", () => {
      clearInterval(heartbeat);
      if (clients.delete(res)) diagnostics.sse.closed += 1;
    });
  });

  app.get("/live/status", (_req, res) => res.json(overallStatus()));
  app.get("/live/diagnostics", (_req, res) => {
    res.set("Cache-Control", "no-store");
    return res.json({
      status: "ok",
      processStartedAt: diagnostics.processStartedAt,
      sampledAt: new Date().toISOString(),
      sse: { activeClients: clients.size, opened: diagnostics.sse.opened, closed: diagnostics.sse.closed, writeErrors: diagnostics.sse.writeErrors },
      events: {
        broadcasts: diagnostics.events.broadcasts,
        lastType: diagnostics.events.lastType,
        lastAt: diagnostics.events.lastAt,
        counts: Object.assign({}, diagnostics.events.counts)
      },
      connector: {
        configuredAccounts: ACCOUNTS.length,
        activeAccounts: connections.size,
        accountStates: Array.from(connections.values()).map((state) => state.status),
        attempts: diagnostics.connector.attempts,
        successfulConnections: diagnostics.connector.successfulConnections,
        failures: diagnostics.connector.failures,
        errors: diagnostics.connector.errors,
        disconnects: diagnostics.connector.disconnects,
        reconnectsScheduled: diagnostics.connector.reconnectsScheduled,
        lastErrorAt: diagnostics.connector.lastErrorAt,
        lastErrorClass: diagnostics.connector.lastErrorClass,
        lastReconnectScheduledAt: diagnostics.connector.lastReconnectScheduledAt
      },
      retention: "process-memory-only; counters reset when the server restarts"
    });
  });
  app.get("/live/leaderboard", (_req, res) => res.json({ enabled: true, ...getLeaderboard() }));
  app.get("/live/recent-follows", (_req, res) => res.json({ follows: recent.follows }));
  app.get("/live/recent-gifts", (_req, res) => res.json({ gifts: recent.gifts }));
  app.get("/live/recent-chats", (_req, res) => res.json({ chats: recent.chats }));
  app.get("/live/audience", (_req, res) => res.json({ joins: recent.joins }));

  if (!EULERSTREAM_API_KEY) console.warn("[TikTok LIVE] يعمل بوضع Community المجاني؛ قد يتأثر عند تغيّر بروتوكول TikTok.");
  ACCOUNTS.forEach((account) => startConnection(account));
}
