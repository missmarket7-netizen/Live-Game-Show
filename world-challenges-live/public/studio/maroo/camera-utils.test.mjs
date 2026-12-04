import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCameraConstraints, listVideoInputs, switchCameraSource } from './camera-utils.js';

test('default camera keeps the user-facing camera and disables microphone capture', () => {
  assert.deepEqual(buildCameraConstraints(), {
    video: {
      width: { ideal: 640, max: 640 },
      height: { ideal: 360, max: 360 },
      frameRate: { ideal: 15, max: 20 },
      facingMode: 'user'
    },
    audio: false
  });
});

test('selected camera uses an exact device id without the user-facing constraint', () => {
  const constraints = buildCameraConstraints('camera-phone-usb');
  assert.deepEqual(constraints.video.deviceId, { exact: 'camera-phone-usb' });
  assert.equal('facingMode' in constraints.video, false);
  assert.equal(constraints.audio, false);
});

test('video inputs are filtered and unnamed devices get a stable Arabic label', () => {
  assert.deepEqual(listVideoInputs([
    { kind: 'audioinput', deviceId: 'mic-1', label: 'Microphone' },
    { kind: 'videoinput', deviceId: 'front-1', label: 'Front camera' },
    { kind: 'videoinput', deviceId: 'rear-1', label: '' },
    { kind: 'videoinput', deviceId: '', label: 'Unavailable camera' },
    { kind: 'audiooutput', deviceId: 'speaker-1', label: 'Speaker' }
  ]), [
    { deviceId: 'front-1', label: 'Front camera' },
    { deviceId: 'rear-1', label: 'كاميرا 2' }
  ]);
});

test('invalid camera identifiers fall back to the user-facing default', () => {
  assert.equal(buildCameraConstraints('   ').video.facingMode, 'user');
  assert.equal(buildCameraConstraints(null).video.facingMode, 'user');
});

test('switching stops the old camera before selecting and starting the replacement', async () => {
  const events = [];
  const result = await switchCameraSource('rear-2', {
    stopCamera: async (showStatus) => { events.push(['stop', showStatus]); },
    selectDevice: (deviceId) => { events.push(['select', deviceId]); },
    startCamera: async () => { events.push(['start']); return 'new-stream'; }
  });
  assert.deepEqual(events, [['stop', false], ['select', 'rear-2'], ['start']]);
  assert.equal(result, 'new-stream');
});

test('failed replacement camera propagates the failure after releasing the previous source', async () => {
  const events = [];
  await assert.rejects(switchCameraSource('missing-device', {
    stopCamera: async () => { events.push('stopped'); },
    selectDevice: (deviceId) => { events.push(`selected:${deviceId}`); },
    startCamera: async () => { events.push('start-failed'); throw new Error('device unavailable'); }
  }), /device unavailable/);
  assert.deepEqual(events, ['stopped', 'selected:missing-device', 'start-failed']);
});
