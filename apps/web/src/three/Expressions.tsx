import { useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, MathUtils, Mesh, MeshStandardMaterial, QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clay, paint, type Bead } from './miniatures';
import type { builderGesture } from './builderGesture';

const cocoa = '#35161c';
const chocolate = new MeshStandardMaterial({ vertexColors: true, roughness: .49 });
const eyes: Bead[] = [];
const cheeks: Bead[] = [];

function curve(x: number, z: number, width: number, bend: number, radius: number) {
  return paint(new TubeGeometry(new QuadraticBezierCurve3(
    new Vector3(x - width, 0, z), new Vector3(x, bend, z + .007), new Vector3(x + width, 0, z),
  ), 12, radius, 9), cocoa);
}

for (const side of [-1, 1]) {
  const x = side * .204;
  eyes.push(
    [cocoa, x, 0, 0, .078, .089, .039],
    ['#fff8e9', x - .021, .03, .038, .021, .023, .01],
    ['#eba875', x + .03, -.032, .035, .009, .009, .007],
  );
  cheeks.push(
    ['#ff8572', side * .295, -.138, .311, .091, .047, .029, side * .09],
    ['#ffdebb', side * .275, -.13, .341, .013, .01, .006],
    ['#ffdebb', side * .312, -.128, .34, .009, .008, .005],
  );
}
const buttons = clay(eyes);
const blush = clay(cheeks);
const lids = mergeGeometries([-1, 1].map(side => curve(side * .204, .02, .072, .115, .021)));
const mouth = curve(0, 0, .055, -.067, .015);

export interface FacePose {
  gesture: ReturnType<typeof builderGesture>;
  lean: number;
  rest: number;
}

export function Expression({ side, still, pose, looking }: {
  side: number;
  still: boolean;
  pose: MutableRefObject<FacePose>;
  looking: boolean;
}) {
  const focus = useRef<Group>(null!);
  const open = useRef<Mesh>(null!);
  const happy = useRef<Mesh>(null!);
  const smile = useRef<Mesh>(null!);

  useFrame(({ clock }, dt) => {
    const t = still ? 0 : clock.elapsedTime;
    const { gesture: { cheer, blink, turn, nod }, lean } = pose.current;
    const glance = -side * (looking ? .048 : .009) - side * turn * .035;
    focus.current.rotation.y = still ? glance : MathUtils.damp(focus.current.rotation.y, glance, 29, dt);
    const slowBlink = Math.max(0, 1 - Math.abs((t + side * .79) % (4.65 + side * .54) - 2.3) * 10);
    const beaming = cheer > .18;
    const eyesClosed = pose.current.rest > .45 || beaming || lean > .55 || (side === 1 && !looking && turn === 0 && (still || t % 7 < 1.7));
    const openness = eyesClosed ? 0 : 1 - Math.max(blink, slowBlink) * .94;
    const lid = still ? openness : MathUtils.damp(open.current.scale.y, openness, 35, dt);
    open.current.scale.y = lid;
    open.current.visible = !eyesClosed || lid > .21;
    happy.current.visible = !open.current.visible;
    smile.current.scale.x = (looking ? .76 : 1) + turn * .26 + cheer * .34;
    smile.current.scale.y = 1 - nod * .62 + cheer * .4;
  });

  return (
    <>
      <mesh geometry={blush} material={chocolate} />
      <group ref={focus}>
        <mesh ref={open} position={[0, -.048, .365]} geometry={buttons} material={chocolate} />
        <mesh ref={happy} position={[0, -.081, .351]} geometry={lids} material={chocolate} />
      </group>
      <mesh ref={smile} position={[0, -.106, .383]} geometry={mouth} material={chocolate} />
    </>
  );
}
