import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';
import { homecomingPose } from './coords';
import { builderGesture, type LastPress } from './builderGesture';
import { biscuit, clay, type Bead } from './miniatures';
import { wool } from './Mitten';

const dough = '#d77e37';
const cream = '#fff3d9';
const cocoa = '#331328';
const material = new MeshStandardMaterial({
  map: biscuit, bumpMap: biscuit, bumpScale: .014, vertexColors: true, roughness: .71,
});

function outfit(side: number, yarn: string) {
  const head: Bead[] = [
    ['#f19b50', 0, 0, 0, .505, .45, .364],
    [yarn, .015 * side, .305, -.017, .472, .392, .39],
    [cream, 0, .268, .008, .535, .122, .421],
    [cream, side * .17, .714, -.04, .151, .152],
  ];
  const coat: Bead[] = [
    [dough, 0, .56, 0, .349, .378, .263],
    [yarn, 0, .872, 0, .426, .158, .329],
    [yarn, side * .246, .68, .2, .107, .246, .079, side * .21],
    [cream, 0, .662, .252, .054, .051], [cream, 0, .495, .257, .052, .051],
  ];
  // Follow the knitted brim around the back so the turntable has no bare side.
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const x = Math.sin(a), z = Math.cos(a);
    head.push([cream, .491 * x, .27, .393 * z, .062, .12, .06, -.18]);
    head.push([yarn, .392 * x + side * .032, .492, .319 * z, .043, .135, .042, x * .39]);
    coat.push([yarn, .386 * x, .874, .306 * z, .048, .109, .044, .48]);
  }
  for (let i = -6; i <= 6; i++) {
    head.push([cream, .021 * i, -.135 + .0019 * i * i, .347, .023, .024]);
  }
  for (const sign of [-1, 1]) {
    head.push(['#fb7665', sign * .284, -.062, .298, .081, .054, .023]);
    head.push([cream, sign * .31, -.052, .322, .013, .013]);
  }
  const eyes: Bead[] = [];
  for (const s of [-1, 1]) {
    eyes.push([cocoa, s * .181, 0, 0, .059, .075, .041],
      [cream, s * .181 - .012, .025, .038, .018, .018]);
  }
  return {
    head: clay(head),
    eyes: clay(eyes),
    coat: clay(coat),
    arm: clay([
      [dough, 0, -.121, 0, .126, .224],
      [cream, 0, -.24, 0, .143, .066],
      [yarn, 0, -.376, 0, .156, .171],
      [yarn, 0, -.316, .124, .071, .092],
    ]),
  };
}

const clothes = [outfit(-1, wool.A), outfit(1, wool.B)] as const;
const boot = clay([
  [dough, 0, -.103, 0, .143, .21], [cream, 0, -.181, 0, .159, .062],
  ['#914326', 0, -.287, .032, .163, .12, .197], [cream, 0, -.36, .032, .16, .049, .19],
]);

interface BuilderProps {
  side: number;
  finished: boolean;
  beforeGarden: boolean;
  holding: boolean;
  partnerHolding: boolean;
  press: LastPress;
  rear: boolean;
}

export function CookieBuilder({ side, finished, beforeGarden, holding, partnerHolding, press, rear }: BuilderProps) {
  const body = useRef<Group>(null!);
  const head = useRef<Group>(null!);
  const eyes = useRef<Mesh>(null!);
  const hand = useRef<Mesh>(null!);
  const other = useRef<Mesh>(null!);
  const left = useRef<Mesh>(null!);
  const right = useRef<Mesh>(null!);
  const elapsed = useRef(0);
  const reduced = useReducedMotion();
  const beside = useThree(state => state.size.width >= state.size.height * 1.14) && beforeGarden;
  const x = beside ? 5.68 : beforeGarden ? 3.25 : 4.7;
  const z = beside ? -side * 1.68 + 1.24 : beforeGarden ? 6.41 : 6.95;
  const suit = clothes[side < 0 ? 0 : 1];
  const tilt = beforeGarden ? -.55 : -.24;
  const scale = beforeGarden ? 1.47 : finished ? .89 : 1.12;
  const face = rear ? Math.PI : 0;

  useFrame(({ gl, clock }, dt) => {
    const t = reduced ? 0 : clock.elapsedTime;
    const mine = press.slot === (side < 0 ? 'A' : 'B');
    const age = (performance.now() - press.time) / 1000;
    const { turn, cheer, nod, blink } = builderGesture(age, mine, reduced);
    const look = holding ? .25 : partnerHolding ? .51 : .07;
    const toward = -side * (look + turn * .72);
    const damp = (a: number, b: number, rate = 13) =>
      reduced ? b : MathUtils.damp(a, b, rate, Math.min(.08, dt));
    const breath = reduced ? 0 : Math.sin(t * 2.68 + side) * .021;
    const idleBlink = Math.max(0, 1 - Math.abs((t + side * .97) % (4.65 + side * .54) - 2.3) * 12);
    eyes.current.scale.y = 1 - Math.max(blink, idleBlink) * .92;
    eyes.current.position.x = damp(eyes.current.position.x, toward * .032, 33);
    head.current.rotation.y = damp(head.current.rotation.y, toward, 9);
    head.current.rotation.x = tilt + nod * .41 - cheer * .11 + breath;
    head.current.rotation.z = -side * (.08 + cheer * .17) + breath;
    head.current.position.y = 1.28 + breath + cheer * .063 - nod * .081;
    const angle = -side * (holding ? 2.29 : .53 + cheer * 1.57);
    const arm = hand.current.rotation;
    if (!reduced && (Math.abs(arm.z - angle) > .008 || age < 1.28)) gl.shadowMap.needsUpdate = true;
    arm.z = damp(arm.z, angle, 21);
    other.current.rotation.z = side * (.51 + cheer * .56 + breath * 2);
    if (!finished) {
      body.current.rotation.y = face - side * .32;
      body.current.position.y = .02 + .115 * cheer;
      elapsed.current = 0;
      return;
    }
    if (elapsed.current >= 6) return;
    elapsed.current = reduced ? 6 : Math.min(6, elapsed.current + Math.min(dt, .1));
    const pose = homecomingPose(elapsed.current, side);
    left.current.rotation.x = pose.stride * .72;
    right.current.rotation.x = -pose.stride * .72;
    body.current.position.set(pose.x, .02 + Math.abs(pose.stride) * .08, pose.z);
    body.current.rotation.y = pose.yaw;
    gl.shadowMap.needsUpdate = true;
  });

  return (
    <group ref={body} position={[side * x * (rear ? -1 : 1), .02, rear ? -z : z]}
      rotation={[0, face - side * .32, 0]} scale={scale}>
      <mesh geometry={suit.coat} material={material} castShadow />
      <group ref={head} position={[0, 1.28, .03]} rotation={[tilt, 0, -side * .09]}>
        <mesh geometry={suit.head} material={material} castShadow />
        <mesh geometry={suit.eyes} ref={eyes} position={[0, .038, .338]}>
          <meshStandardMaterial vertexColors roughness={.24} />
        </mesh>
      </group>
      {[-1, 1].map(sign => (
        <group key={sign}>
          <mesh ref={sign < 0 ? left : right} geometry={boot} material={material}
            position={[sign * .17, .4, 0]} castShadow />
          <mesh ref={sign === side ? other : hand} geometry={suit.arm} material={material}
            position={[sign * .252, .742, .02]} rotation={[-.33, 0, sign * .59]} castShadow />
        </group>
      ))}
    </group>
  );
}
