import { catalogMold } from './catalogMold';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { biscuit, clay, paint, type Bead } from './miniatures';

// Carry the stripe around the bend with the tube rather than stacking colored rings.
function twist(curve: THREE.Curve<THREE.Vector3>, radius: number, wraps: number, color: string, steps = Math.ceil(wraps * 16)) {
  const tube = new THREE.TubeGeometry(curve, steps, radius, 16);
  const uv = tube.getAttribute('uv');
  const tint = new THREE.BufferAttribute(new Float32Array(uv.count * 3), 3);
  const stripe = new THREE.Color(color);
  const cream = new THREE.Color('#fff3da');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) * wraps + uv.getY(i);
    const color = u % 1 < .47 ? cream : stripe;
    tint.setXYZ(i, color.r, color.g, color.b);
  }
  return tube.setAttribute('color', tint);
}

const post = new THREE.LineCurve3(new THREE.Vector3(0, -.474, 0), new THREE.Vector3(0, .474, 0));
const postCap = paint(new THREE.LatheGeometry([
  new THREE.Vector2(.153, .474), new THREE.Vector2(.148, .486),
  new THREE.Vector2(.129, .497), new THREE.Vector2(0, .497),
], 16), '#fff3da');
const doorSeat = mergeVertices(new RoundedBoxGeometry(1.25, .79, .09, 1, .043).translate(0, 0, .498));
const doorTile = mergeVertices(new RoundedBoxGeometry(1.09, .64, .062, 1, .03).translate(0, 0, .524));
const escutcheon = paint(new THREE.LatheGeometry([
  new THREE.Vector2(.128, -.009), new THREE.Vector2(.146, .006),
  new THREE.Vector2(.143, .032), new THREE.Vector2(.116, .05), new THREE.Vector2(0, .05),
], 16).rotateX(Math.PI / 2).translate(.39, 0, .548), '#ad6425');
const handle = paint(new THREE.LatheGeometry([
  new THREE.Vector2(.063, .039), new THREE.Vector2(.07, .065), new THREE.Vector2(.112, .082),
  new THREE.Vector2(.128, .108), new THREE.Vector2(.121, .137), new THREE.Vector2(.094, .159),
  new THREE.Vector2(0, .166),
], 16).rotateX(Math.PI / 2).translate(.39, 0, .548), '#ffc24d');

const useDoor = catalogMold((color: string, latch: boolean) => {
  const tube = twist(post, .153, 2, color, 24);
  const parts = [-.802, .802].flatMap(x => [
    tube.clone().translate(x, 0, .501),
    postCap.clone().translate(x, 0, .501),
    postCap.clone().rotateZ(Math.PI).translate(x, 0, .501),
  ]);
  const tone = new THREE.Color(color);
  const seat = '#' + tone.clone().multiplyScalar(.57).getHexString();
  const tile = '#' + tone.lerp(new THREE.Color('#fff3da'), .025).getHexString();
  parts.push(paint(doorSeat.clone(), seat), paint(doorTile.clone(), tile));
  if (latch) parts.push(escutcheon, handle);
  return mergeGeometries(parts);
});

export function DoorTrim({ color, latch }: { color: string; latch: boolean }) {
  const geometry = useDoor(color, latch);
  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial vertexColors roughness={.3} />
    </mesh>
  );
}

const curve = new THREE.CurvePath<THREE.Vector3>();
curve.add(new THREE.LineCurve3(new THREE.Vector3(0, -1.5, 0), new THREE.Vector3(0, .92, 0)));
curve.add(new THREE.CubicBezierCurve3(
  new THREE.Vector3(0, .92, 0), new THREE.Vector3(0, 1.43, 0),
  new THREE.Vector3(.63, 1.43, 0), new THREE.Vector3(.63, .92, 0),
));
curve.add(new THREE.LineCurve3(new THREE.Vector3(.63, .92, 0), new THREE.Vector3(.63, .82, 0)));

const useCane = catalogMold((color: string) => mergeGeometries([
  twist(curve, .177, 6, color),
  paint(new THREE.SphereGeometry(.177, 14, 8).translate(.63, .82, 0), '#fff3da'),
]));

export function CandyCane({ color }: { color: string }) {
  const cane = useCane(color);
  return (
    <mesh geometry={cane} castShadow>
      <meshStandardMaterial vertexColors roughness={.23} />
    </mesh>
  );
}

const red = '#d60e30';
const leaf = '#147148';
function greenery(ring: boolean, color: string) {
  const parts: Bead[] = [];
  const count = ring ? 26 : 17;
  for (let i = 0; i < count; i++) {
    const a = ring ? Math.PI * 2 * i / count : 0;
    const x = ring ? .446 * Math.cos(a) : (i - 8) * .099;
    const y = ring ? .446 * Math.sin(a) : .014 * Math.cos(i);
    parts.push([i % 2 ? leaf : color, x, y, -.115, .139, .199, .167, a + .58]);
    if (i % 4 === 1) {
      parts.push([red, x, y - .018, .031, .089, .084], ['#ffad36', x + .08, y + .079, .048, .049, .049]);
    }
  }
  if (ring) {
    for (const sign of [-1, 1]) {
      parts.push([red, sign * .151, -.41, .071, .187, .126, .092, sign * .32]);
      parts.push([red, sign * .115, -.537, .053, .074, .162, .065, sign * .49]);
    }
    parts.push(['#ffc550', 0, -.432, .14, .094, .093]);
  }
  return clay(parts);
}

const useHolly = catalogMold(greenery);

export function Holly({ wreath = false, color }: { wreath?: boolean; color: string }) {
  const geometry = useHolly(wreath, color);
  return (
    <mesh geometry={geometry} position={[0, wreath ? -.063 : .335, -.157]} castShadow>
      <meshStandardMaterial vertexColors roughness={.39} />
    </mesh>
  );
}

const coal = '#251f33';
const snow = '#fffaff';
function snowman(scarf: string) {
  return mergeGeometries([
    clay([
      [snow, 0, -.827, 0, .703, .719], [snow, 0, -.011, 0, .565, .537],
      [snow, 0, .756, 0, .476, .443], [coal, -.18, .796, .442, .052, .061],
      [coal, .18, .796, .442, .052, .061], [coal, 0, .036, .561, .068, .073],
      [coal, 0, -.21, .513, .068, .073], [scarf, 0, .394, 0, .508, .144],
      [scarf, .282, .169, .47, .112, .33, .076, .34],
    ]),
    paint(new THREE.CylinderGeometry(.526, .526, .084, 24).translate(0, 1.128, 0), coal),
    paint(new THREE.CylinderGeometry(.319, .349, .417, 24).translate(0, 1.353, 0), coal),
    paint(new THREE.CylinderGeometry(.36, .36, .106, 24).translate(0, 1.233, 0), scarf),
    paint(new THREE.ConeGeometry(.102, .41, 12).rotateX(1.7).translate(0, .716, .601), '#ff7b12'),
  ]);
}

const useFriend = catalogMold(snowman);

export function SnowFriend({ color }: { color: string }) {
  const friend = useFriend(color);
  return (
    <mesh geometry={friend} castShadow receiveShadow>
      <meshStandardMaterial vertexColors bumpMap={biscuit} bumpScale={.009} roughness={.69} />
    </mesh>
  );
}
