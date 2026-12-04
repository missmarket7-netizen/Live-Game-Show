export function buildCameraConstraints(deviceId = '') {
  const video = {
    width: { ideal: 640, max: 640 },
    height: { ideal: 360, max: 360 },
    frameRate: { ideal: 15, max: 20 }
  };
  const selectedId = typeof deviceId === 'string' ? deviceId.trim() : '';
  if (selectedId) video.deviceId = { exact: selectedId };
  else video.facingMode = 'user';
  return { video, audio: false };
}

export function listVideoInputs(devices = []) {
  return devices
    .filter((device) => device?.kind === 'videoinput')
    .map((device, index) => ({
      deviceId: typeof device.deviceId === 'string' ? device.deviceId : '',
      label: typeof device.label === 'string' && device.label.trim() ? device.label.trim() : `كاميرا ${index + 1}`
    }))
    .filter((device) => device.deviceId);
}

export async function switchCameraSource(deviceId, { stopCamera, selectDevice, startCamera }) {
  await stopCamera(false);
  selectDevice(deviceId);
  return startCamera();
}
