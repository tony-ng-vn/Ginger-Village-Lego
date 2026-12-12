import { useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Group, MathUtils, Mesh, MeshStandardMaterial, QuadraticBezierCurve3, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clay, paint, type Bead } from './miniatures';
import { cookieBlink, type builderGesture } from './builderGesture';

const cocoa = '#3f1b20';
const chocolate = new MeshStandardMaterial({ vertexColors: true, roughness: .73 });
const eyes: Bead[] = [];

function curve(x: number, z: number, width: number, bend: number, radius: number) {
  const line = new TubeGeometry(new QuadraticBezierCurve3(
    new Vector3(x - width, 0, z), new Vector3(x, bend, z + .007), new Vector3(x + width, 0, z),
  ), 12, radius, 9);
  return paint(mergeGeometries([
    line,
    new SphereGeometry(radius, 8, 6).translate(x - width, 0, z),
    new SphereGeometry(radius, 8, 6).translate(x + width, 0, z),
  ]), cocoa);
}

for (const eye of [-1, 1]) {
  const x = eye * .204;
  eyes.push(
    [cocoa, x, 0, 0, .081, .083, .032, eye * .07],
    ['#fff0cf', x - .022, .027, .03, .022, .018, .009],
  );
}

function cheeks(builder: number) {
  const icing: Bead[] = [];
  for (const cheek of [-1, 1]) {
    icing.push(
      [builder < 0 ? '#ed8267' : '#ed9671', cheek * .295, -.138, .31, .088, .043, .029, cheek * .14],
      ['#ffe0b5', cheek * .269, -.131, .336, .017, .013, .008],
      ['#ffe0b5', cheek * .309, -.139, .336, .011, .01, .007],
    );
  }
  icing.push(['#ffe0b5', -builder * .337, -.118, .328, .012, .01, .007]);
  return clay(icing);
}

const buttons = clay(eyes);
const blush = [cheeks(-1), cheeks(1)];
const lids = mergeGeometries([-1, 1].map(side => curve(side * .204, .027, .068, .068, .017)));
const mouth = curve(0, 0, .062, -.057, .015);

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
      <mesh geometry={blush[side < 0 ? 0 : 1]} material={chocolate} />
      <group ref={focus}>
        <mesh ref={open} position={[0, -.048, .365]} geometry={buttons} material={chocolate} />
        <mesh ref={closed} position={[0, -.048, .351]} geometry={lids} material={chocolate} visible={false} />
      </group>
      <mesh ref={smile} position={[0, -.106, .383]} geometry={mouth} material={chocolate} />
    </>
  );
}
