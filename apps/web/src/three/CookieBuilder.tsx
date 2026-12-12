import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';
import { homecomingPose } from './coords';
import { builderGesture, type LastPress } from './builderGesture';
import { Expression, type FacePose } from './Expressions';
import { biscuit, clay, flour, type Bead } from './miniatures';
import { wool } from './Mitten';

const dough = '#d77e37';
const cream = '#fff3d9';
const material = new MeshStandardMaterial({
  map: flour, bumpMap: biscuit, bumpScale: .0055, vertexColors: true, roughness: .71,
});

function outfit(side: number, yarn: string) {
  const head: Bead[] = [
    ['#e69349', 0, 0, 0, .576, .468, .389],
    [yarn, .032 * side, .307, -.019, .514, .413, .425],
    [cream, 0, .25, .008, .574, .103, .448],
    [cream, side * .205, .718, -.04, .166, .171],
  ];
  const coat: Bead[] = [
    [dough, 0, .565, 0, .376, .369, .282],
    [yarn, 0, .872, 0, .426, .158, .329],
    [yarn, side * .246, .641, .234, .121, .246, .07, side * .2],
    [cream, 0, .61, .277, .05, .049], [cream, 0, .458, .264, .045, .046],
  ];
  // Follow the knitted brim around the back so the turntable has no bare side.
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const x = Math.sin(a), z = Math.cos(a);
    head.push([cream, .529 * x, .24 + x * .037 * side, .424 * z, .07, .111, .062, -.17]);
    const row = .461 + x * .042 * side;
    head.push([yarn, .428 * x + side * .05, row, .338 * z, .047, .148, .048, x * .54]);
    if (i % 3 === 0) head.push([cream, .444 * x + side * .05, row, .386 * z, .029, .031]);
    const tuft = .14 * Math.cos(a * 5);
    head.push([cream, side * .205 + x * tuft, .718 + Math.sin(a * 5) * .129,
      -.043 + z * tuft, .061, .061]);
    coat.push([yarn, .386 * x, .874, .306 * z, .048, .109, .044, .48]);
  }
  for (let i = 0; i < 4; i++) {
    coat.push([yarn, side * (.16 + .058 * i), .413, .237, .031, .077, .043, side * .21]);
  }
  return {
    head: clay(head),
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
  const pose = useRef<FacePose>({ gesture: builderGesture(0, false, true), lean: 0 });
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
  const scale = beforeGarden ? 1.43 : finished ? .88 : 1.12;
  const face = rear ? Math.PI : 0;

  useFrame(({ gl, clock }, dt) => {
    const t = reduced ? 0 : clock.elapsedTime;
    const mine = press.slot === (side < 0 ? 'A' : 'B');
    const age = (performance.now() - press.time) / 1000;
    pose.current.gesture = builderGesture(age, mine, reduced);
    const { turn, cheer, nod } = pose.current.gesture;
    const look = holding ? .25 : partnerHolding ? .51 : .07;
    const toward = -side * (look + turn * .72);
    const damp = (a: number, b: number, rate = 13) =>
      reduced ? b : MathUtils.damp(a, b, rate, Math.min(.08, dt));
    const breath = reduced ? 0 : Math.sin(t * 2.68 + side) * .021;
    const lean = finished ? MathUtils.smoothstep(elapsed.current, 5.4, 6.6) : 0;
    pose.current.lean = lean;
    head.current.rotation.y = damp(head.current.rotation.y, toward - side * lean * .12, 9);
    head.current.rotation.x = tilt + nod * .34 - cheer * .11 + breath + .13 * lean;
    head.current.rotation.z = -side * (.09 + cheer * .17 - lean * .33) + breath;
    head.current.position.x = -side * .035 * lean;
    head.current.position.y = 1.235 + breath + cheer * .063 - nod * .081;
    const angle = -side * (holding ? 2.19 : .43 + cheer * 1.57 + lean * .24);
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
    if (elapsed.current >= 6.65) return;
    elapsed.current = reduced ? 6.65 : Math.min(6.65, elapsed.current + Math.min(dt, .1));
    const walk = homecomingPose(elapsed.current, side);
    left.current.rotation.x = walk.stride * .72;
    right.current.rotation.x = -walk.stride * .72;
    body.current.position.set(walk.x, .02 + Math.abs(walk.stride) * .08, walk.z);
    body.current.rotation.y = walk.yaw;
    gl.shadowMap.needsUpdate = true;
  }, -1);

  return (
    <group ref={body} position={[side * x * (rear ? -1 : 1), .02, rear ? -z : z]}
      rotation={[0, face - side * .32, 0]} scale={scale}>
      <mesh geometry={suit.coat} material={material} castShadow />
      <group ref={head} position={[0, 1.235, .03]} rotation={[tilt, 0, -side * .09]}>
        <mesh geometry={suit.head} material={material} castShadow />
        <Expression side={side} still={reduced} pose={pose} looking={holding || partnerHolding} />
      </group>
      {[-1, 1].map(sign => (
        <group key={sign}>
          <mesh ref={sign < 0 ? left : right} geometry={boot} material={material}
            position={[sign * .17, .4, 0]} castShadow />
          <mesh ref={sign === side ? other : hand} geometry={suit.arm} material={material}
            position={[sign * .252, .742, .02]} rotation={[-.64, 0, sign * .41]} castShadow />
        </group>
      ))}
    </group>
  );
}
