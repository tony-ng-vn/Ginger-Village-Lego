import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { biscuit, clay, paint, type Bead } from './miniatures';

// Carry the stripe around the bend with the tube rather than stacking colored rings.
function twist(curve: THREE.Curve<THREE.Vector3>, radius: number, wraps: number, color: string) {
  const steps = Math.ceil(wraps * 16);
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

const post = new THREE.LineCurve3(new THREE.Vector3(0, -.5, 0), new THREE.Vector3(0, .5, 0));

export function DoorPosts({ color }: { color: string }) {
  const geometry = useMemo(() => twist(post, .153, 2, color), [color]);
  return [-.802, .802].map(x => (
    <mesh key={x} geometry={geometry} position={[x, 0, .501]} castShadow>
      <meshStandardMaterial vertexColors roughness={.25} />
    </mesh>
  ));
}

const curve = new THREE.CurvePath<THREE.Vector3>();
curve.add(new THREE.LineCurve3(new THREE.Vector3(0, -1.5, 0), new THREE.Vector3(0, .92, 0)));
curve.add(new THREE.CubicBezierCurve3(
  new THREE.Vector3(0, .92, 0), new THREE.Vector3(0, 1.43, 0),
  new THREE.Vector3(.63, 1.43, 0), new THREE.Vector3(.63, .92, 0),
));
curve.add(new THREE.LineCurve3(new THREE.Vector3(.63, .92, 0), new THREE.Vector3(.63, .82, 0)));
export function CandyCane({ color }: { color: string }) {
  const cane = useMemo(() => mergeGeometries([
    twist(curve, .177, 6, color),
    paint(new THREE.SphereGeometry(.177, 14, 8).translate(.63, .82, 0), '#fff3da'),
  ]), [color]);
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

export function Holly({ wreath = false, color }: { wreath?: boolean; color: string }) {
  const geometry = useMemo(() => greenery(wreath, color), [wreath, color]);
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

export function SnowFriend({ color }: { color: string }) {
  const friend = useMemo(() => snowman(color), [color]);
  return (
    <mesh geometry={friend} castShadow receiveShadow>
      <meshStandardMaterial vertexColors bumpMap={biscuit} bumpScale={.009} roughness={.69} />
    </mesh>
  );
}
