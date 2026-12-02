import assert from "node:assert/strict";
import * as api from "tiktok-live-connector";
import { buildEulerWebSocketUrl, decodeEulerFrame, mapEulerMessage } from "../server/euler-live-transport.js";

const url = new URL(buildEulerWebSocketUrl("@creator_live", "test-key+/with?symbols"));
assert.equal(url.protocol, "wss:");
assert.equal(url.hostname, "ws.eulerstream.com");
assert.equal(url.searchParams.get("uniqueId"), "creator_live");
assert.equal(url.searchParams.get("apiKey"), "test-key+/with?symbols");
assert.equal(url.searchParams.get("schemaVersion"), "v1");
assert.equal(url.searchParams.get("features.bundleEvents"), "true");
assert.equal(url.searchParams.get("features.rawMessages"), "false");
assert.equal(url.searchParams.get("features.normalizeUniqueId"), "true");
assert.equal(url.searchParams.has("sessionId"), false, "TikTok session cookies must not be sent to Euler");
assert.throws(() => buildEulerWebSocketUrl("creator_live", ""), /EULER_API_KEY_MISSING/);
assert.throws(() => buildEulerWebSocketUrl("bad username", "test-key"), /INVALID_USERNAME/);

const mapped = (type, data = {}) => mapEulerMessage({ type, data }, api);
for (const [proto, event] of [
  ["WebcastChatMessage", api.WebcastEvent.CHAT],
  ["WebcastGiftMessage", api.WebcastEvent.GIFT],
  ["WebcastLikeMessage", api.WebcastEvent.LIKE],
  ["WebcastMemberMessage", api.WebcastEvent.MEMBER],
  ["WebcastRoomUserSeqMessage", api.WebcastEvent.ROOM_USER]
]) {
  assert.equal(mapped(proto, {}).at(0)?.event, event, `${proto} maps to ${event}`);
}
assert.equal(mapped("WebcastRoomMessage", { totalUser: "527" }).at(0)?.event, api.WebcastEvent.ROOM_USER);
assert.equal(mapped("WebcastRoomMessage", { title: "Room update" }).length, 0, "room updates without a viewer count are ignored");
assert.equal(mapped("WebcastSocialMessage", { common: { displayText: { key: "follow_anchor" } } }).at(0)?.event, api.WebcastEvent.FOLLOW);
assert.equal(mapped("WebcastSocialMessage", { common: { displayText: { key: "share_live" } } }).at(0)?.event, api.WebcastEvent.SHARE);
assert.equal(mapped("WebcastSocialMessage", { common: { displayText: { key: "other" } } }).length, 0);
assert.equal(mapped("WebcastControlMessage", { action: api.ControlAction.CONTROL_ACTION_STREAM_ENDED }).at(0)?.event, api.WebcastEvent.STREAM_END);
assert.equal(mapped("UnknownMessage", {}).length, 0);

function encodeFrame(messages) {
  const protoMessages = messages.map(({ method, payload }) => {
    const message = api.BaseProtoMessage.decode(new Uint8Array());
    message.method = method;
    message.payload = payload;
    return message;
  });
  const result = api.ProtoMessageFetchResult.decode(new Uint8Array());
  result.messages = protoMessages;
  const frame = api.WebcastPushFrame.decode(new Uint8Array());
  frame.payloadEncoding = "pb";
  frame.payload = api.ProtoMessageFetchResult.encode(result).finish();
  return api.WebcastPushFrame.encode(frame).finish();
}

const user = api.User.decode(new Uint8Array());
user.nickname = "مشاهد الاختبار";
user.displayId = "fixture_viewer";
const chat = api.WebcastChatMessage.decode(new Uint8Array());
chat.content = "انضم بنات";
chat.user = user;
const like = api.WebcastLikeMessage.decode(new Uint8Array());
like.user = user;
like.count = 4;
const binaryFrame = encodeFrame([
  { method: "WebcastChatMessage", payload: api.WebcastChatMessage.encode(chat).finish() },
  { method: "WebcastLikeMessage", payload: api.WebcastLikeMessage.encode(like).finish() }
]);
const decoded = await decodeEulerFrame(binaryFrame, api);
assert.deepEqual(decoded.events.map((item) => item.event), [api.WebcastEvent.CHAT, api.WebcastEvent.LIKE]);
assert.equal(decoded.events[0].data.content, "انضم بنات");
assert.equal(decoded.events[0].data.user.displayId, "fixture_viewer");
assert.equal(decoded.events[1].data.count, 4);

console.log("Euler WebSocket URL, event mapping, and offline protobuf fixture checks: OK (no external connection attempted)");
