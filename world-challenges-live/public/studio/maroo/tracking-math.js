export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));
}

export function smoothValue(previous, next, alpha = 0.35) {
  const target = Number.isFinite(next) ? next : 0;
  if (!Number.isFinite(previous)) return target;
  const weight = clamp(alpha, 0, 1);
  return previous + (target - previous) * weight;
}

export function smoothLandmarks(previous, next, alpha = 0.4) {
  if (!Array.isArray(next)) return [];
  return next.map((point, index) => {
    const before = previous?.[index];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return before || null;
    return {
      ...point,
      x: smoothValue(before?.x, point.x, alpha),
      y: smoothValue(before?.y, point.y, alpha),
      z: smoothValue(before?.z, Number.isFinite(point.z) ? point.z : 0, alpha)
    };
  });
}

export function landmarkToAvatarPoint(landmark, mirror = true) {
  if (!landmark || !Number.isFinite(landmark.x) || !Number.isFinite(landmark.y)) return null;
  const x = clamp(landmark.x, -2, 2);
  const y = clamp(landmark.y, -2, 2);
  const z = Number.isFinite(landmark.z) ? landmark.z : 0;
  return {
    x: clamp((mirror ? 0.5 - x : x - 0.5) * 2, -1, 1),
    y: clamp((0.5 - y) * 2, -1, 1),
    z: clamp(-z * 2, -1, 1)
  };
}

export function calibrateNeutral(sample) {
  return {
    headYaw: clamp(sample?.headYaw, -1.2, 1.2),
    headPitch: clamp(sample?.headPitch, -1.0, 1.0),
    leftArm: clamp(sample?.leftArm, -1.5, 1.5),
    rightArm: clamp(sample?.rightArm, -1.5, 1.5)
  };
}

export function applyNeutral(sample, neutral, limits = {}) {
  const head = limits.head ?? 0.65;
  const arm = limits.arm ?? 1.25;
  return {
    headYaw: clamp((sample?.headYaw || 0) - (neutral?.headYaw || 0), -head, head),
    headPitch: clamp((sample?.headPitch || 0) - (neutral?.headPitch || 0), -head, head),
    leftArm: clamp((sample?.leftArm || 0) - (neutral?.leftArm || 0), -arm, arm),
    rightArm: clamp((sample?.rightArm || 0) - (neutral?.rightArm || 0), -arm, arm)
  };
}

export function angle2D(a, b) {
  if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return 0;
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export function armSample(points, side) {
  if (!Array.isArray(points) || points.length < 17) return null;
  const indices = side === 'left' ? [11, 13, 15] : [12, 14, 16];
  const a = points[indices[0]], b = points[indices[1]], c = points[indices[2]];
  if (!a || !b || !c || Math.min(a.visibility ?? 1, b.visibility ?? 1, c.visibility ?? 1) < 0.25) return null;
  const upper = angle2D(a, b) + Math.PI / 2;
  const forearm = angle2D(b, c) - angle2D(a, b);
  return { upper: clamp(upper, -2.4, 2.4), forearm: clamp(forearm, -2.4, 2.4) };
}

export function bodyArmRotations(points, neutral = null, limit = 0.7) {
  const targets = {};
  for (const side of ['left', 'right']) {
    const angles = armSample(points, side);
    targets[side] = angles ? {
      upper: (angles.upper - (neutral?.[`${side}UpperArm`] || 0)) * limit,
      forearm: (angles.forearm - (neutral?.[`${side}LowerArm`] || 0)) * limit
    } : { upper: 0, forearm: 0 };
  }
  return targets;
}

export function legSample(points, side) {
  if (!Array.isArray(points) || points.length < 33) return null;
  const indices = side === 'left' ? [23, 25, 27, 29, 31] : [24, 26, 28, 30, 32];
  const [hip, knee, ankle, heel, toe] = indices.map((index) => points[index]);
  const joints = [hip, knee, ankle];
  if (!joints.every((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))) return null;
  if (Math.min(...joints.map((point) => point.visibility ?? 1)) < 0.25) return null;
  const thighLine = angle2D(hip, knee);
  const shinLine = angle2D(knee, ankle);
  const upper = thighLine + Math.PI / 2;
  const lower = shinLine - thighLine;
  const foot = heel && toe && Math.min(heel.visibility ?? 1, toe.visibility ?? 1) >= 0.2
    ? angle2D(heel, toe) - shinLine
    : 0;
  return {
    upper: clamp(upper, -2.4, 2.4),
    lower: clamp(lower, -2.4, 2.4),
    foot: clamp(foot, -1.4, 1.4)
  };
}

export function bodyLegRotations(points, neutral = null, limit = 0.7) {
  const targets = {};
  for (const side of ['left', 'right']) {
    const angles = legSample(points, side);
    targets[side] = angles ? {
      upper: (angles.upper - (neutral?.[`${side}UpperLeg`] || 0)) * limit,
      lower: (angles.lower - (neutral?.[`${side}LowerLeg`] || 0)) * limit,
      foot: (angles.foot - (neutral?.[`${side}Foot`] || 0)) * limit
    } : { upper: 0, lower: 0, foot: 0 };
  }
  return targets;
}

export function fingerFlexion(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  const [tip, joint, base] = points;
  if (![tip, joint, base].every((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))) return 0;
  if (Math.hypot(tip.x - joint.x, tip.y - joint.y) < 1e-6 || Math.hypot(base.x - joint.x, base.y - joint.y) < 1e-6) return 0;
  const a = angle2D(joint, tip);
  const b = angle2D(joint, base);
  const delta = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  return clamp((Math.PI - delta) / 2.2, 0, 1);
}
