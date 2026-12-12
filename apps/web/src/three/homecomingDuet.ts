import { MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import type { Stance } from './builderWalk';

const { clamp, lerp, smoothstep } = MathUtils;
const down = new Vector3(0, -1, 0);
const aim = new Vector3();
const rotation = new Quaternion();

export const mittenCenterY = -.376;

export function duetPose(t: number, side: number, chord: number) {
  const fromChord = t - chord;
  const glance = fromChord + (side < 0 ? .08 : -.08);
  return {
    firstGrip: smoothstep(t, 3.02, 3.35) * (1 - smoothstep(t, 5.44, 5.70)),
    finalGrip: smoothstep(t, 5.20, 5.44),
    look: smoothstep(glance, -.23, .02) * (1 - smoothstep(glance, .02, .27)),
    squeeze: smoothstep(fromChord, -.14, 0) * (1 - smoothstep(fromChord, 0, .21)),
  };
}

export function poseDuetArm(arm: Object3D, feet: Stance, side: number, sign: number, grip: number, squeeze: number) {
  if (!grip || !arm.parent) return;

  // The mirrored shoulders pass each other in depth as the builders turn.
  // Give their outgoing and incoming grips different spots along that turn.
  const depth = .31 * Math.cos(feet.yaw) - sign * .22 * Math.sin(feet.yaw);
  const gap = .135 - .009 * squeeze;
  aim.set(side * gap, feet.y + .525 + .055 * squeeze, feet.z + depth);
  reachFor(arm, aim, grip, 1.22);
}

export function reachFor(arm: Object3D, target: Vector3, grip: number, extension: number) {
  if (!arm.parent) return;
  aim.copy(target);
  // Inverting the coat's transform accounts for this frame's bob and roll.
  arm.parent.worldToLocal(aim).sub(arm.position);
  const length = clamp(aim.length() / -mittenCenterY, .74, extension);
  rotation.setFromUnitVectors(down, aim.normalize());
  arm.quaternion.slerp(rotation, grip);
  arm.scale.y = lerp(arm.scale.y, length, grip);
}
