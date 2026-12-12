import { expect, it } from 'vitest';
import { Group, MathUtils, Object3D, Vector3 } from 'three';
import { homecomingPose } from '../three/coords';
import { duetPose, poseDuetArm } from '../three/homecomingDuet';

const chord = 5.98;

function builder(t: number, side: number, stride: number) {
  const feet = homecomingPose(t, side);
  const root = new Group();
  root.position.set(feet.x, feet.y + .02, feet.z);
  root.rotation.y = feet.yaw;
  root.scale.setScalar(.88);
  const coat = new Group();
  coat.position.set(.042 * stride, .084 * Math.abs(stride), 0);
  coat.rotation.set(Math.abs(stride) * .064, 0, -.046 * stride);
  root.add(coat);
  const beat = duetPose(t, side, chord);
  function makeArm(sign: number, grip: number) {
    const arm = new Object3D();
    coat.add(arm);
    arm.position.set(sign * .252, .742, .02);
    arm.rotation.set(-.64 - sign * stride * .79, 0, sign * (sign === side ? .51 : .43));
    poseDuetArm(arm, feet, side, sign, grip, beat.squeeze);
    return arm;
  }
  const arms = [makeArm(side, beat.firstGrip), makeArm(-side, beat.finalGrip)] as const;
  return { root, arms };
}

function palm(arm: Object3D) {
  return arm.localToWorld(new Vector3(0, -.376, 0));
}

it('reaches the other mitten at the gate, holds through the walk and finds the grip after turning', () => {
  for (const [t, grip, stride] of [[3.35, 0, .6], [3.8, 0, .9], [4.3, 0, -.9], [4.9, 0, .5],
    [5.44, 0, 0], [5.44, 1, 0], [5.9, 1, 0], [6.65, 1, 0]] as const) {
    const ruby = palm(builder(t, -1, stride).arms[grip]);
    const mint = palm(builder(t, 1, -stride * .7).arms[grip]);
    const label = `${t}s, grip ${grip}`;
    // The two palm centers sit about one mitten diameter apart, across the path.
    expect(mint.x - ruby.x, label).toBeGreaterThan(.24);
    expect(mint.x - ruby.x, label).toBeLessThan(.31);
    expect(Math.abs(ruby.y - mint.y), label).toBeLessThan(.025);
    expect(Math.abs(ruby.z - mint.z), label).toBeLessThan(.025);
  }
});

it('keeps the mittens below the cheeks and apart during the turn', () => {
  for (let tick = 0; tick <= 40; tick++) {
    const t = MathUtils.lerp(5.15, 5.75, tick / 40);
    for (const side of [-1, 1]) {
      const { arms } = builder(t, side, 0);
      const first = palm(arms[0]);
      const second = palm(arms[1]);
      expect(first.distanceTo(second), `${t}s, side ${side}`).toBeGreaterThan(.29);
      expect(Math.max(first.y, second.y)).toBeLessThan(.66);
      expect(arms.every(arm => arm.scale.y <= 1.23)).toBe(true);
    }
  }
});

it('leaves clearance between the reaching mitten and the boots across the last strides', () => {
  const boot = new Object3D();
  const sample = new Vector3();
  for (const side of [-1, 1]) {
    for (let t = 3.15; t <= 5.05; t += .1) {
      for (let phase = 0; phase < Math.PI * 2; phase += Math.PI / 4) {
        const stride = Math.sin(phase);
        const { root, arms: [hand] } = builder(t, side, stride);
        for (const sign of [-1, 1]) {
          root.add(boot);
          boot.position.set(sign * .17, .4 + Math.max(0, sign * Math.cos(phase)) * .116, 0);
          boot.rotation.x = stride * sign * .75;
          // Sample the underside of the palm against the toe and upper boot beads.
          for (const [x, y, z] of [[0, -.547, 0], [.105, -.5, 0], [-.105, -.5, 0],
            [0, -.5, .105], [0, -.5, -.105], [0, -.376, .156]] as const) {
            boot.worldToLocal(hand.localToWorld(sample.set(x, y, z)));
            const toe = Math.hypot(sample.x / .163, (sample.y + .287) / .12, (sample.z - .032) / .197);
            const upper = Math.hypot(sample.x / .143, (sample.y + .103) / .21, sample.z / .143);
            expect(Math.min(toe, upper), `${t.toFixed(2)}s, side ${side}, phase ${phase}`).toBeGreaterThan(1);
          }
        }
      }
    }
  }
});

it('stages two glances around one shared squeeze and leaves a held postcard pose', () => {
  expect(duetPose(3, -1, chord).firstGrip).toBe(0);
  expect(duetPose(3.35, -1, chord).firstGrip).toBe(1);
  expect(duetPose(5.86, -1, chord).look).toBeGreaterThan(duetPose(5.86, 1, chord).look);
  expect(duetPose(6.1, 1, chord).look).toBeGreaterThan(duetPose(6.1, -1, chord).look);
  expect(duetPose(chord, -1, chord).squeeze).toBe(1);
  expect(duetPose(chord, 1, chord).squeeze).toBe(1);
  const held = duetPose(6.65, -1, chord);
  expect(held).toMatchObject({ firstGrip: 0, finalGrip: 1, look: 0, squeeze: 0 });
  expect(duetPose(10, -1, chord)).toEqual(held);
});
