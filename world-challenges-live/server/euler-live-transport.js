import { Buffer } from "node:buffer";

export function buildEulerWebSocketUrl(uniqueId, apiKey) {
  const username = String(uniqueId || "").trim().replace(/^@/, "");
  const key = String(apiKey || "").trim();
  if (!/^[A-Za-z0-9._-]{2,100}$/.test(username)) throw new Error("INVALID_USERNAME");
  if (!key) throw new Error("EULER_API_KEY_MISSING");

  const url = new URL("wss://ws.eulerstream.com");
  url.searchParams.set("uniqueId", username);
  url.searchParams.set("apiKey", key);
  url.searchParams.set("schemaVersion", "v1");
  url.searchParams.set("features.bundleEvents", "true");
  url.searchParams.set("features.rawMessages", "false");
  url.searchParams.set("features.normalizeUniqueId", "true");
  return url.toString();
}

function event(api, name, data) {
  const value = api?.WebcastEvent?.[name];
  return value ? [{ event: value, data: data || {} }] : [];
}

export function mapEulerMessage(message, api) {
  const type = String(message?.type || "");
  const data = message?.data && typeof message.data === "object" ? message.data : {};
  const events = api?.WebcastEvent || {};

  switch (type) {
    case "WebcastChatMessage":
    case "WebcastEmoteChatMessage":
      return event(api, "CHAT", data);
    case "WebcastGiftMessage":
      return event(api, "GIFT", data);
    case "WebcastLikeMessage":
      return event(api, "LIKE", data);
    case "WebcastMemberMessage":
      return event(api, "MEMBER", data);
    case "WebcastRoomUserSeqMessage":
      return event(api, "ROOM_USER", data);
    case "WebcastRoomMessage": {
      const count = Number(data.totalUser ?? data.totalUserCount ?? data.viewerCount ?? data.count);
      return Number.isFinite(count) && count >= 0 ? event(api, "ROOM_USER", data) : [];
    }
    case "WebcastSocialMessage": {
      const displayKey = String(data.common?.displayText?.key || "").toLowerCase();
      if (displayKey.includes("follow")) return event(api, "FOLLOW", data);
      if (displayKey.includes("share")) return event(api, "SHARE", data);
      return [];
    }
    case "WebcastControlMessage":
      if (Number(data.action) === Number(api?.ControlAction?.CONTROL_ACTION_STREAM_ENDED)) {
        return event(api, "STREAM_END", data);
      }
      return [];
    default:
      return [];
  }
}

export async function decodeEulerFrame(frameBytes, api) {
  const bytes = Buffer.isBuffer(frameBytes) ? frameBytes : Buffer.from(frameBytes || []);
  const frame = await api.deserializeWebSocketMessage(bytes);
  const messages = frame?.protoMessageFetchResult?.messages || [];
  const events = [];
  for (const item of messages) {
    if (!item?.decodedData) continue;
    events.push(...mapEulerMessage(item.decodedData, api));
  }
  return { frame, events };
}
