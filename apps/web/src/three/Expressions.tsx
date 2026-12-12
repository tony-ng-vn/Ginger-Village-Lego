import { useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, MathUtils, Mesh, MeshStandardMaterial, QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clay, paint, type Bead } from './miniatures';
import { cookieBlink, type builderGesture } from './builderGesture';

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
  glance: number;
  lean: number;
  rest: number;
}

export function Expression({ side, still, pose }: {
  side: number;
  still: boolean;
  pose: MutableRefObject<FacePose>;
}) {
  const focus = useRef<Group>(null!);
  const open = useRef<Mesh>(null!);
  const closed = useRef<Mesh>(null!);
  const smile = useRef<Mesh>(null!);

  useFrame(({ clock }, dt) => {
    const { gesture: { cheer, blink, turn, nod }, glance, lean, rest } = pose.current;
    const yaw = -side * glance;
    focus.current.rotation.y = still ? yaw : MathUtils.damp(focus.current.rotation.y, yaw, 25, dt);
    const closing = Math.max(cookieBlink(clock.elapsedTime, side, still), blink * .73, rest, lean * .9);
    const openness = Math.max(.08, (1 - closing) * (1 - cheer * .18));
    const lid = still ? openness : MathUtils.damp(open.current.scale.y, openness, 56, dt);
    open.current.scale.y = lid;
    open.current.visible = lid > .2;
    closed.current.visible = !open.current.visible;
    smile.current.scale.x = .92 + turn * .08 + cheer * .24;
    smile.current.scale.y = .9 - nod * .29 + cheer * .2;
    smile.current.rotation.z = side * (.09 + cheer * .05);
  });

  return (
    <>
      <mesh geometry={blush} material={chocolate} />
      <group ref={focus}>
        <mesh ref={open} position={[0, -.048, .365]} geometry={buttons} material={chocolate} />
        <mesh ref={closed} position={[0, -.048, .351]} geometry={lids} material={chocolate} visible={false} />
      </group>
      <mesh ref={smile} position={[0, -.106, .383]} geometry={mouth} material={chocolate} />
    </>
  );
}
