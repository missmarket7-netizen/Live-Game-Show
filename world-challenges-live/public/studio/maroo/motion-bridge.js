const DEFAULT_LATENCY_MS = 50;
const DEFAULT_MAX_SAMPLES = 8;

function finiteTimestamp(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function cloneSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  return typeof structuredClone === 'function' ? structuredClone(snapshot) : JSON.parse(JSON.stringify(snapshot));
}

export function createMotionBridge({ latencyMs = DEFAULT_LATENCY_MS, maxSamples = DEFAULT_MAX_SAMPLES } = {}) {
  const queue = [];
  const stats = { pushed: 0, sampled: 0, dropped: 0, lastAgeMs: null, lastSampleAt: null };
  const targetLatency = Math.max(0, finiteTimestamp(latencyMs, DEFAULT_LATENCY_MS));
  const capacity = Math.max(2, Math.floor(finiteTimestamp(maxSamples, DEFAULT_MAX_SAMPLES)));

  function push(snapshot, timestamp = 0) {
    const item = { timestamp: finiteTimestamp(timestamp), snapshot: cloneSnapshot(snapshot) };
    if (!item.snapshot) return false;
    const previous = queue.at(-1);
    if (previous && item.timestamp < previous.timestamp) return false;
    queue.push(item);
    stats.pushed += 1;
    while (queue.length > capacity) {
      queue.shift();
      stats.dropped += 1;
    }
    return true;
  }

  function sample(now = 0) {
    if (!queue.length) return null;
    const current = finiteTimestamp(now);
    const target = current - targetLatency;
    let selected = queue[0];
    for (const item of queue) {
      if (item.timestamp <= target) selected = item;
      else break;
    }
    while (queue.length > 1 && queue[1].timestamp <= target) queue.shift();
    stats.sampled += 1;
    stats.lastSampleAt = current;
    stats.lastAgeMs = Math.max(0, current - selected.timestamp);
    return { snapshot: cloneSnapshot(selected.snapshot), timestamp: selected.timestamp, ageMs: stats.lastAgeMs };
  }

  function reset() {
    queue.length = 0;
    stats.pushed = 0;
    stats.sampled = 0;
    stats.dropped = 0;
    stats.lastAgeMs = null;
    stats.lastSampleAt = null;
  }

  return { push, sample, reset, stats, get size() { return queue.length; }, latencyMs: targetLatency };
}
