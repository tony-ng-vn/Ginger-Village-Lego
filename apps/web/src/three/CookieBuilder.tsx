import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferAttribute, Color, Group, MathUtils, Mesh, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useReducedMotion } from '../lib/useReducedMotion';
import { homecomingPose } from './coords';
import { wool } from './Mitten';

const dough = '#c37237';
const cream = '#ffefcd';
const cocoa = '#421d14';
const shoe = '#974626';

type Bead = [string, number, number, number, number, number, number?];

// One mesh per moving part keeps the piping, bobble and buttons cheap to draw.
function bake(beads: Bead[]) {
  const parts = beads.map(([tint, x, y, z, w, h, d = w]) => {
    const shape = new SphereGeometry(1, w > 0.25 ? 20 : 10, w > 0.25 ? 12 : 7);
    shape.scale(w, h, d).translate(x, y, z);
    const color = new Color(tint);
    const colors = new BufferAttribute(new Float32Array(shape.getAttribute('position').count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    return shape.setAttribute('color', colors);
  });
  return mergeGeometries(parts);
}

function outfit(side: number, yarn: string) {
  const face: Bead[] = [
    ['#db8944', 0, 0, 0, .46, .4, .285],
    [yarn, 0, .285, -.024, .422, .34, .32],
    [cream, 0, .246, .018, .472, .113, .348],
    [cream, side * .104, .625, -.04, .127, .124],
  ];
  for (let i = -4; i <= 4; i++) {
    face.push([cream, .025 * i, -.126 + .0038 * i * i, .269, .024, .026]);
  }
  for (const sign of [-1, 1]) {
    face.push(['#f57763', sign * .258, -.072, .23, .067, .04, .019]);
    if (side === 1) {
      for (let i = -2; i <= 2; i++) {
        face.push([cocoa, sign * .171 + .022 * i, .056 - .009 * i * i, .263, .021, .024]);
      }
    } else {
      face.push([cocoa, sign * .168, .036, .262, .049, .059, .03],
        [cream, sign * .168 - .009, .056, .29, .015, .015]);
    }
  }
  return {
    head: bake(face),
    coat: bake([
      [dough, 0, .57, 0, .324, .366, .23],
      [yarn, 0, .863, 0, .402, .122, .289],
      [yarn, side * .204, .71, .17, .09, .222, .071],
      [cream, 0, .661, .231, .043, .041], [cream, 0, .505, .23, .043, .041],
    ]),
    arm: bake([
      [dough, 0, -.114, 0, .107, .218],
      [cream, 0, -.232, 0, .127, .064],
      [yarn, 0, -.35, 0, .131, .155],
      [yarn, 0, -.32, .111, .064, .074],
    ]),
  };
}

const clothes = [outfit(-1, wool.A), outfit(1, wool.B)] as const;
const boot = bake([
  [dough, 0, -.103, 0, .14, .21], [cream, 0, -.181, 0, .151, .062],
  [shoe, 0, -.287, .032, .156, .12, .188], [cream, 0, -.36, .032, .155, .049, .182],
]);

interface BuilderProps {
  side: number;
  finished: boolean;
  beforeGarden: boolean;
  holding: boolean;
}

export function CookieBuilder({ side, finished, beforeGarden, holding }: BuilderProps) {
  const body = useRef<Group>(null);
  const hand = useRef<Mesh>(null);
  const left = useRef<Mesh>(null);
  const right = useRef<Mesh>(null);
  const elapsed = useRef(0);
  const reduced = useReducedMotion();
  const beside = useThree(state => state.size.width >= state.size.height * 1.22) && beforeGarden;
  const x = beside ? 6.45 : beforeGarden ? 2.88 : 4.7;
  const z = beside ? -side * 2.1 : beforeGarden ? 5.27 : 6.95;
  const suit = clothes[side < 0 ? 0 : 1];
  const tilt = beforeGarden ? -.43 : -.17;

  useFrame(({ gl }, dt) => {
    if (!body.current || !hand.current || !left.current || !right.current) return;
    const arm = hand.current.rotation;
    const angle = -side * (holding ? 2.32 : .59);
    if (Math.abs(arm.z - angle) > .001) {
      arm.z = reduced ? angle : MathUtils.damp(arm.z, angle, 19, dt);
      gl.shadowMap.needsUpdate = true;
    }
    if (!finished || elapsed.current >= 6) return;
    elapsed.current = reduced ? 6 : Math.min(6, elapsed.current + Math.min(dt, .1));
    const pose = homecomingPose(elapsed.current, side);
    left.current.rotation.x = pose.stride * .72;
    right.current.rotation.x = -pose.stride * .72;
    body.current.position.set(pose.x, .02 + Math.abs(pose.stride) * .08, pose.z);
    body.current.rotation.y = pose.yaw;
    gl.shadowMap.needsUpdate = true;
  });

  return (
    <group ref={body} position={[side * x, .02, z]} rotation={[0, -side * .32, 0]}
      scale={beforeGarden ? 1.16 : .86}>
      <mesh geometry={suit.coat} castShadow><meshStandardMaterial vertexColors /></mesh>
      <mesh geometry={suit.head} position={[0, 1.22, .03]} rotation={[tilt, 0, -side * .09]} castShadow>
        <meshStandardMaterial vertexColors roughness={.64} />
      </mesh>
      {[-1, 1].map(sign => (
        <group key={sign}>
          <mesh ref={sign < 0 ? left : right} geometry={boot} position={[sign * .17, .4, 0]} castShadow>
            <meshStandardMaterial vertexColors />
          </mesh>
          <mesh ref={sign === side ? undefined : hand} geometry={suit.arm} position={[sign * .233, .704, .02]}
            rotation={[-.33, 0, sign * .59]} castShadow>
            <meshStandardMaterial vertexColors />
          </mesh>
        </group>
      ))}
    </group>
  );
}
