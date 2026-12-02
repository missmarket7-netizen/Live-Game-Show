import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isIntermediateGiftStreak,
  liveChatFromEvent,
  liveErrorCode,
  liveGiftFromEvent,
  liveUserFromEvent,
  liveViewerCountFromEvent
} from '../server/live-event-mapper.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

const protoUser = {
  idStr: '12345',
  displayId: 'viewer_one',
  nickname: 'المشاهد الأول',
  avatarLarge: { urlList: ['https://example.invalid/avatar.jpg'] }
};
const mappedUser = liveUserFromEvent({ user: protoUser });
assert.equal(mappedUser.name, 'المشاهد الأول');
assert.equal(mappedUser.uniqueId, 'viewer_one');
assert.equal(mappedUser.avatar, 'https://example.invalid/avatar.jpg');
assert.deepEqual(liveChatFromEvent({ user: protoUser, content: 'انضم بنات' }), {
  ...mappedUser,
  comment: 'انضم بنات'
});
assert.deepEqual(liveChatFromEvent({ nickname: 'قديم', uniqueId: 'legacy_user', comment: 'قدها' }), {
  name: 'قديم', uniqueId: 'legacy_user', avatar: '', comment: 'قدها'
});

const gift = liveGiftFromEvent({
  user: protoUser,
  giftId: 5655,
  giftDetails: { name: 'Rose', giftType: 1, diamondCount: 1 },
  repeatCount: 3,
  repeatEnd: true
});
assert.equal(gift.gift, 'Rose');
assert.equal(gift.giftKey, 'rose');
assert.equal(gift.count, 3);
assert.equal(gift.diamonds, 3);
assert.equal(isIntermediateGiftStreak({ giftDetails: { giftType: 1 }, repeatEnd: false }), true);
assert.equal(isIntermediateGiftStreak({ giftDetails: { giftType: 1 }, repeatEnd: true }), false);
assert.equal(isIntermediateGiftStreak({ giftDetails: { giftType: 0 }, repeatEnd: false }), false);
assert.equal(liveViewerCountFromEvent({ totalUser: '527' }), 527);
assert.equal(liveViewerCountFromEvent({ totalUser: 'not-a-count' }), null);
assert.equal(liveErrorCode(new Error('UserOffline')), 'LIVE_OFFLINE');
assert.equal(liveErrorCode(new Error('HTTP 429 too many requests')), 'FREE_SIGN_RATE_LIMIT');
assert.equal(liveErrorCode(new Error('Invalid Euler API key')), 'EULER_AUTH_ERROR');
assert.equal(liveErrorCode(new Error('Euler quota limit')), 'EULER_LIMIT');

const connector = read('server/live-connector.js');
const eulerTransport = read('server/euler-live-transport.js');
const client = read('public/space-station/tiktok-live-client.js');
const scene = read('public/space-station/space-station-3d.js');
const mainApp = read('public/app.js');
const spaceStation = read('public/space-station/index.html');
assert.match(connector, /EULERSTREAM_API_KEY/);
assert.match(connector, /sessionUsed:\s*false/);
assert.doesNotMatch(connector, /TIKTOK_SESSION_ID/);
assert.match(eulerTransport, /features\.bundleEvents/);
assert.match(eulerTransport, /apiKey/);
assert.doesNotMatch(eulerTransport, /sessionId|ttTargetIdc/);
assert.match(client, /X-Operator-Key/);
assert.match(client, /url\.origin === window\.location\.origin/);
for (const event of ['FOLLOW', 'GIFT', 'LIKE', 'SHARE', 'CHAT', 'ROOM_USER']) {
  assert.ok(connector.includes(`WebcastEvent.${event}`), `backend must consume ${event}`);
}
assert.match(connector, /app\.post\("\/live\/disconnect"/);
assert.match(connector, /followerCount/);
assert.match(client, /\/disconnect/);
assert.match(scene, /event\.type === 'chat' \|\| event\.type === 'comment'/);
assert.match(scene, /'audience-join'/);
assert.match(mainApp, /متابعون جدد هذه الجلسة/);
assert.match(spaceStation, /manualName/);
assert.match(spaceStation, /addBtn/);

// Route checks run with no configured TikTok accounts, so they never initiate external connections.
delete process.env.TIKTOK_USERNAME;
delete process.env.TIKTOK_USERNAME_2;
delete process.env.EULERSTREAM_API_KEY;
process.env.OPERATOR_WRITE_KEY = 'test-only-operator-key-0123456789abcdef';
const expressModule = await import('express');
const express = expressModule.default;
const { attachLiveRoutes } = await import('../server/live-connector.js');
const app = express();
app.use(express.json());
attachLiveRoutes(app);
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

try {
  const statusResponse = await fetch(`${baseUrl}/live/status`);
  assert.equal(statusResponse.status, 200);
  const status = await statusResponse.json();
  assert.equal(status.connected, false);
  assert.deepEqual(status.accounts, []);
  assert.equal(status.signMode, 'euler-community');
  assert.equal(status.apiKeyConfigured, false);
  assert.equal(status.sessionUsed, false);
  assert.equal(status.authenticatedWebsocketEnabled, false);

  const leaderboardResponse = await fetch(`${baseUrl}/live/leaderboard`);
  const leaderboard = await leaderboardResponse.json();
  assert.equal(leaderboard.enabled, true);
  assert.equal(leaderboard.followerCount, 0);
  assert.deepEqual(leaderboard.followers, []);

  const invalidConnect = await fetch(`${baseUrl}/live/connect`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ roomId: '12345678' })
  });
  assert.equal(invalidConnect.status, 401, 'unauthorized visitor must not control a TikTok connection');

  const wrongKeyConnect = await fetch(`${baseUrl}/live/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-operator-key': 'wrong-test-key' },
    body: JSON.stringify({ roomId: '12345678' })
  });
  assert.equal(wrongKeyConnect.status, 401, 'an incorrect operator key must not control a TikTok connection');

  const authenticatedInvalidConnect = await fetch(`${baseUrl}/live/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-operator-key': process.env.OPERATOR_WRITE_KEY },
    body: JSON.stringify({ roomId: '12345678' })
  });
  assert.equal(authenticatedInvalidConnect.status, 400, 'Room ID alone must not start an ambiguous connection');

  const missingEulerKey = await fetch(`${baseUrl}/live/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-operator-key': process.env.OPERATOR_WRITE_KEY },
    body: JSON.stringify({ uniqueId: 'creator_live' })
  });
  assert.equal(missingEulerKey.status, 503, 'connection must fail closed when the Euler API key is absent');
  assert.match((await missingEulerKey.json()).error, /EULERSTREAM_API_KEY/);
  const diagnosticsResponse = await fetch(`${baseUrl}/live/diagnostics`);
  const diagnostics = await diagnosticsResponse.json();
  assert.equal(diagnostics.connector.attempts, 0, 'missing credentials must not open an external WebSocket');

  const unknownDisconnect = await fetch(`${baseUrl}/live/disconnect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-operator-key': process.env.OPERATOR_WRITE_KEY },
    body: JSON.stringify({ username: 'unknown_creator' })
  });
  assert.equal(unknownDisconnect.status, 404);

  const controller = new AbortController();
  const eventResponse = await fetch(`${baseUrl}/live/events`, { signal: controller.signal });
  assert.equal(eventResponse.status, 200);
  assert.match(eventResponse.headers.get('content-type'), /text\/event-stream/);
  const reader = eventResponse.body.getReader();
  const firstChunk = await reader.read();
  const initialEvents = new TextDecoder().decode(firstChunk.value);
  assert.match(initialEvents, /"type":"hello"/);
  assert.match(initialEvents, /"type":"leaderboard-update"/);
  assert.match(initialEvents, /"followerCount":0/);
  await reader.cancel();
  controller.abort();
} finally {
  await new Promise((resolve) => server.close(resolve));
}

console.log('TikTok LIVE event mapping and local route checks: OK (no external TikTok connection attempted)');
