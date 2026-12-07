import assert from "node:assert/strict";
import test from "node:test";
import { applyNeutral, bodyArmRotations, bodyLegRotations, calibrateNeutral, clamp, fingerFlexion, landmarkToAvatarPoint, legSample, smoothLandmarks, smoothValue } from "./tracking-math.js";

test("smoothValue clamps alpha and initializes from first valid sample", () => {
  assert.equal(smoothValue(undefined, 10, 0.2), 10);
  assert.equal(smoothValue(0, 10, 0.25), 2.5);
  assert.equal(smoothValue(0, 10, 4), 10);
  assert.equal(smoothValue(2, Number.NaN, 0.5), 1);
});

test("smoothLandmarks smooths valid coordinates and tolerates missing landmarks", () => {
  const result = smoothLandmarks([{ x: 0, y: 0, z: 0 }, null], [{ x: 1, y: 0.5, z: -1 }, { x: 0.2, y: 0.4 }], 0.5);
  assert.deepEqual(result[0], { x: 0.5, y: 0.25, z: -0.5 });
  assert.deepEqual(result[1], { x: 0.2, y: 0.4, z: 0 });
});

test("neutral calibration makes the rest pose zero and bounds extreme movement", () => {
  const neutral = calibrateNeutral({ headYaw: 0.25, headPitch: -0.1, leftArm: 0.5, rightArm: -0.4 });
  assert.deepEqual(applyNeutral({ headYaw: 0.25, headPitch: -0.1, leftArm: 0.5, rightArm: -0.4 }, neutral), {
    headYaw: 0, headPitch: 0, leftArm: 0, rightArm: 0
  });
  assert.equal(applyNeutral({ headYaw: 100, leftArm: -100 }, neutral).headYaw, 0.65);
  assert.equal(applyNeutral({ headYaw: 100, leftArm: -100 }, neutral).leftArm, -1.25);
  assert.equal(clamp(Infinity, -1, 1), 0);
});

test("normalized image landmarks map to mirrored avatar coordinates and clamp outliers", () => {
  assert.deepEqual(landmarkToAvatarPoint({ x: 0.75, y: 0.25, z: 0.1 }), { x: -0.5, y: 0.5, z: -0.2 });
  assert.deepEqual(landmarkToAvatarPoint({ x: 0.75, y: 0.25 }, false), { x: 0.5, y: 0.5, z: -0 });
  assert.equal(landmarkToAvatarPoint(null), null);
  assert.deepEqual(landmarkToAvatarPoint({ x: 9, y: -9 }), { x: -1, y: 1, z: -0 });
});

test("finger flexion is bounded and reports a straight finger near zero", () => {
  assert.ok(fingerFlexion([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }]) < 0.1);
  assert.ok(fingerFlexion([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1.4, y: 0.6 }]) > 0.2);
  assert.equal(fingerFlexion([]), 0);
  assert.equal(fingerFlexion([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]), 0);
  assert.equal(fingerFlexion([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }]), 0);
  assert.equal(fingerFlexion([{ x: 0, y: 0 }, { x: Number.NaN, y: 0 }, { x: 1, y: 0 }]), 0);
});

test("body arm targets return to rest when pose or either arm is lost", () => {
  const rest = { left: { upper: 0, forearm: 0 }, right: { upper: 0, forearm: 0 } };
  assert.deepEqual(bodyArmRotations(null), rest);
  assert.deepEqual(bodyArmRotations([]), rest);

  const pose = Array.from({ length: 17 }, () => ({ x: 0, y: 0, visibility: 1 }));
  pose[11] = { x: 0, y: 0, visibility: 1 };
  pose[13] = { x: 1, y: 0, visibility: 1 };
  pose[15] = { x: 1, y: 1, visibility: 1 };
  pose[12] = { x: 0, y: 0, visibility: 0.1 };
  const result = bodyArmRotations(pose, null, 0.5);
  assert.ok(Math.abs(result.left.upper - Math.PI / 4) < 1e-9);
  assert.ok(Math.abs(result.left.forearm - Math.PI / 4) < 1e-9);
  assert.deepEqual(result.right, rest.right);
});

test("leg targets cover thighs, shins, and feet while failing closed for missing landmarks", () => {
  const rest = { left: { upper: 0, lower: 0, foot: 0 }, right: { upper: 0, lower: 0, foot: 0 } };
  assert.equal(legSample(null, "left"), null);
  assert.deepEqual(bodyLegRotations(null), rest);

  const pose = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  pose[23] = { x: 0, y: 0, visibility: 1 };
  pose[25] = { x: 0.5, y: 0.5, visibility: 1 };
  pose[27] = { x: 0.7, y: 1, visibility: 1 };
  pose[29] = { x: 0.7, y: 1.05, visibility: 1 };
  pose[31] = { x: 0.95, y: 1.05, visibility: 1 };
  pose[24] = { x: 0, y: 0, visibility: 0.1 };
  const result = bodyLegRotations(pose, null, 0.5);
  assert.ok(Number.isFinite(result.left.upper));
  assert.ok(Number.isFinite(result.left.lower));
  assert.ok(Number.isFinite(result.left.foot));
  assert.deepEqual(result.right, rest.right);
});
