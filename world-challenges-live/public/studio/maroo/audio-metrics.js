export function measureAudioFrame(timeDomain, previousLevel = 0, { floor = 0.012, gain = 10, alpha = 0.24 } = {}) {
  if (!timeDomain?.length) return { rms: 0, peak: 0, level: 0, mouthOpen: 0 };
  let sum = 0;
  let peak = 0;
  for (const value of timeDomain) {
    const normalized = (Number(value) - 128) / 128;
    sum += normalized * normalized;
    peak = Math.max(peak, Math.abs(normalized));
  }
  const rms = Math.sqrt(sum / timeDomain.length);
  const rawLevel = Math.min(1, Math.max(0, (rms - floor) * gain));
  const level = Number.isFinite(previousLevel) ? previousLevel + (rawLevel - previousLevel) * Math.min(1, Math.max(0, alpha)) : rawLevel;
  return { rms, peak, level, mouthOpen: Math.min(1, level * 1.25) };
}
