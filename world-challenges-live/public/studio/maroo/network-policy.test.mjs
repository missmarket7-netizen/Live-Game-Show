import assert from 'node:assert/strict';
import test from 'node:test';
import { installSameOriginFetch, isLocalRequest } from './network-policy.js';

const base = 'https://game.example/studio/maroo/';
test('same-origin and embedded resources are local; MediaPipe metrics and other origins are rejected', () => {
  assert.equal(isLocalRequest('/studio/maroo/models/face_landmarker.task', base), true);
  assert.equal(isLocalRequest('data:application/octet-stream;base64,AA==', base), true);
  assert.equal(isLocalRequest('blob:https://game.example/123', base), true);
  assert.equal(isLocalRequest('https://odml.pa.googleapis.com/v1/log', base), false);
  assert.equal(isLocalRequest('https://storage.googleapis.com/model.task', base), false);
});

test('fetch fence delegates only local fetches and rejects outbound attempts before transport', async () => {
  const calls = [];
  const target = { location: { href: base }, fetch: async (url) => { calls.push(String(url)); return { ok: true }; } };
  const restore = installSameOriginFetch(target, base);
  try {
    await target.fetch('/studio/maroo/models/hand_landmarker.task');
    await assert.rejects(target.fetch('https://odml.pa.googleapis.com/v1/log'), /Cross-origin network requests are disabled/);
    assert.deepEqual(calls, ['/studio/maroo/models/hand_landmarker.task']);
  } finally { restore(); }
  assert.equal(target.fetch === undefined, false);
});
