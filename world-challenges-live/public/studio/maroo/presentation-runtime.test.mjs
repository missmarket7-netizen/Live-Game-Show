import assert from 'node:assert/strict';
import test from 'node:test';
import { createMotionBridge } from './motion-bridge.js';
import { measureAudioFrame } from './audio-metrics.js';
import { MAROO_FEATURE_FLAG, readMarooFeatureFlag, writeMarooFeatureFlag } from './feature-flag.js';

test('motion bridge keeps a bounded local queue and reports sample age', () => {
  const bridge = createMotionBridge({ latencyMs: 20, maxSamples: 3 });
  assert.equal(bridge.push({ pose: 1 }, 100), true);
  assert.equal(bridge.push({ pose: 2 }, 120), true);
  assert.equal(bridge.push({ pose: 3 }, 140), true);
  assert.equal(bridge.push({ pose: 4 }, 160), true);
  assert.equal(bridge.size, 3);
  assert.equal(bridge.stats.dropped, 1);
  assert.deepEqual(bridge.sample(175), { snapshot: { pose: 3 }, timestamp: 140, ageMs: 35 });
});

test('motion bridge rejects out-of-order samples and resets safely', () => {
  const bridge = createMotionBridge();
  assert.equal(bridge.push({ ok: true }, 10), true);
  assert.equal(bridge.push({ ok: false }, 9), false);
  bridge.reset();
  assert.equal(bridge.sample(20), null);
});

test('audio metrics exposes RMS, peak and smoothed mouth level', () => {
  const silent = measureAudioFrame(new Uint8Array(8).fill(128));
  assert.equal(silent.rms, 0);
  assert.equal(silent.peak, 0);
  const loud = measureAudioFrame(new Uint8Array([0, 255, 0, 255]), 0, { alpha: 1 });
  assert.ok(loud.rms > 0.9);
  assert.equal(loud.peak, 1);
  assert.equal(loud.level, 1);
  assert.equal(loud.mouthOpen, 1);
});

test('Maroo presentation flag is opt-in and query override is explicit', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  assert.equal(readMarooFeatureFlag(storage, ''), false);
  assert.equal(writeMarooFeatureFlag(true, storage), true);
  assert.equal(storage.getItem(MAROO_FEATURE_FLAG), 'enabled');
  assert.equal(readMarooFeatureFlag(storage, ''), true);
  assert.equal(readMarooFeatureFlag(storage, '?maroo=0'), true);
  assert.equal(readMarooFeatureFlag(storage, '?maroo=1'), true);
  writeMarooFeatureFlag(false, storage);
  assert.equal(readMarooFeatureFlag(storage, ''), false);
});
