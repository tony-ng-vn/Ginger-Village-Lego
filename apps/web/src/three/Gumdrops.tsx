import { useEffect, useMemo } from 'react';
import { CANDY_COLOR_VARIANTS } from '@gingerbread/domain';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Kind = 'rooftop_gumdrop' | 'gumdrop_cluster' | 'gumdrop_garden_border';

interface GumdropsProps {
  kind: Kind;
  color: string;
  night: boolean;
  raycast: THREE.Mesh['raycast'];
}

const RED = '#d9383a';
const HONEY = '#ffbe55';

interface Drop {
  x: number;
  z: number;
  bottom: number;
  radius: number;
  height: number;
  turn: number;
  tint?: string;
  frosted?: boolean;
}

const DROPS: Record<Kind, Drop[]> = {
  rooftop_gumdrop: [
    { x: 0, z: 0, bottom: -.44, radius: .418, height: .687, turn: .23, frosted: true },
  ],
  gumdrop_cluster: [
    { x: .035, z: -.165, bottom: -.35, radius: .283, height: .597, turn: -.38, frosted: true },
    { x: -.273, z: .176, bottom: -.35, radius: .198, height: .4, turn: .5, tint: RED },
    { x: .256, z: .23, bottom: -.35, radius: .18, height: .352, turn: 1.2, tint: HONEY },
  ],
  gumdrop_garden_border: [
    { x: -.95, z: -.023, bottom: -.226, radius: .327, height: .546, turn: .2 },
    { x: 0, z: .018, bottom: -.226, radius: .332, height: .531, turn: -.45, tint: RED },
    { x: .95, z: -.005, bottom: -.226, radius: .319, height: .518, turn: .83, tint: HONEY },
  ],
};

// A flat sole and full shoulder give way to a low, rounded crown.
const PROFILE = [
  [0, 0], [.8, 0], [.93, .022], [.986, .068], [1, .15], [.993, .29],
  [.953, .45], [.883, .6], [.775, .74], [.632, .855], [.468, .936],
  [.285, .982], [.13, .997], [0, 1],
] as const;

const UP = new THREE.Vector3(0, 1, 0);
const GLOSS = new THREE.Vector3(-.26, .57, .78).normalize();
const PEARL = new THREE.Color('#fff6e9');
const SNOW_SHADOW = new THREE.Color('#a8b7cc');
const AMBER = new THREE.Color('#ffc16d');
const CRYSTAL = mergeVertices(new THREE.OctahedronGeometry(1));
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const { lerp, smoothstep } = THREE.MathUtils;

function tintVertices(geometry: THREE.BufferGeometry, tintAt: (i: number) => THREE.Color) {
  const count = geometry.getAttribute('position').count;
  const colors = new THREE.BufferAttribute(new Float32Array(3 * count), 3);
  for (let i = 0; i < count; i++) {
    const tint = tintAt(i);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', colors);
  return geometry;
}

function candy(drop: Drop, tint: THREE.Color, night: boolean) {
  const profile = PROFILE.map(([r, y]) => new THREE.Vector2(r * drop.radius, y * drop.height));
  const shape = new THREE.LatheGeometry(profile, 24);
  const position = shape.getAttribute('position');
  const normals = shape.getAttribute('normal');
  const normal = new THREE.Vector3();
  const shade = new THREE.Color();
  return tintVertices(shape, i => {
    const height = position.getY(i) / drop.height;
    const core = Math.sin(Math.PI * height) ** 2;
    normal.fromBufferAttribute(normals, i).normalize();
    const glint = Math.max(0, normal.dot(GLOSS)) ** 24;
    shade.copy(tint).multiplyScalar(lerp(.53, 1.05, smoothstep(height, .03, .78)) + core * .15);
    if (night) shade.lerp(AMBER, .105 * core);
    return shade.lerp(PEARL, .07 * smoothstep(height, .65, 1) + .32 * glint);
  });
}

function sandingSugar(drop: Drop, tint: THREE.Color) {
  const count = Math.round(17 + 35 * drop.radius);
  const parts: THREE.BufferGeometry[] = [];
  const normal = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const tintMix = [.29, .77, .43, .58, .36];
  const sizes = [.054, .091, .05, .069, .044];
  let ring = 4;

  // A fixed spiral puts grains around the whole dome without seams or random offsets.
  for (let i = 0; i < count; i++) {
    const y = lerp(.18, drop.frosted ? .917 : .967, (i + .5) / count);
    while (PROFILE[ring + 1]![1] < y) ring++;
    const [lowerR, lowerY] = PROFILE[ring]!;
    const [upperR, upperY] = PROFILE[ring + 1]!;
    const r = lerp(lowerR, upperR, (y - lowerY) / (upperY - lowerY)) * drop.radius;
    const angle = i * GOLDEN_ANGLE + drop.turn;
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    normal.set(x, (lowerR - upperR) * drop.radius / ((upperY - lowerY) * drop.height), z).normalize();
    tilt.setFromUnitVectors(UP, normal);

    const variation = i % sizes.length;
    const size = Math.max(.012, drop.radius * sizes[variation]!);
    const sugarTint = tint.clone().lerp(PEARL, tintMix[variation]!);
    const crystal = CRYSTAL.clone()
      .scale(size, size * .72, size * .81)
      .rotateY(angle * .47)
      .applyQuaternion(tilt)
      .translate(r * x - normal.x * size * .12, y * drop.height - normal.y * size * .12, r * z - normal.z * size * .12);
    parts.push(tintVertices(crystal, () => sugarTint));
  }
  return parts;
}

function frosting(radius: number, height: number, icing: THREE.Color) {
  const shape = new THREE.LatheGeometry([
    new THREE.Vector2(0, -.12), new THREE.Vector2(.82, -.12), new THREE.Vector2(1, -.025),
    new THREE.Vector2(.94, .06), new THREE.Vector2(.66, .15), new THREE.Vector2(.37, .29),
    new THREE.Vector2(.18, .43), new THREE.Vector2(0, .46),
  ], 20);
  const position = shape.getAttribute('position');
  const shade = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const angle = Math.atan2(position.getX(i), position.getZ(i));
    const ripple = 1 + .08 * Math.cos(5 * angle);
    position.setX(i, position.getX(i) * ripple);
    position.setZ(i, position.getZ(i) * ripple);
  }
  return tintVertices(shape, i => shade.copy(icing).lerp(SNOW_SHADOW, .17 * (1 - smoothstep(position.getY(i), -.12, .16))))
    .scale(radius, radius, radius)
    .translate(0, height, 0);
}

function snowBase(width: number, depth: number, bottom: number, top: number, icing: THREE.Color) {
  const shape = mergeVertices(new RoundedBoxGeometry(width, top - bottom, depth, 1, .048))
    .translate(0, (top + bottom) / 2, 0);
  const position = shape.getAttribute('position');
  const shade = new THREE.Color();
  return tintVertices(shape, i => shade.copy(icing).lerp(SNOW_SHADOW, .32 * (1 - smoothstep(position.getY(i), bottom, top))));
}

function mergeParts(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function gumdropGeometry(kind: Kind, color: string, night: boolean) {
  const icing = new THREE.Color(
    CANDY_COLOR_VARIANTS.find(variant => variant.primaryHex === color.toUpperCase())?.icingHex ?? '#fff8ec',
  );
  const jellies: THREE.BufferGeometry[] = [];
  const sugar: THREE.BufferGeometry[] = [];
  for (const drop of DROPS[kind]) {
    const tint = new THREE.Color(drop.tint ?? color);
    const pose = new THREE.Matrix4().makeRotationY(drop.turn)
      .scale(new THREE.Vector3(1, 1, .94))
      .setPosition(drop.x, drop.bottom, drop.z);
    jellies.push(candy(drop, tint, night).applyMatrix4(pose));
    const coat = sandingSugar(drop, tint);
    if (drop.frosted) coat.push(frosting(drop.radius * .36, drop.height, icing));
    for (const part of coat) sugar.push(part.applyMatrix4(pose));
  }
  if (kind === 'gumdrop_garden_border') sugar.push(snowBase(3, .72, -.47, -.21, icing));
  if (kind === 'gumdrop_cluster') sugar.push(snowBase(.98, .92, -.47, -.331, icing));
  return { jelly: mergeParts(jellies), sugar: mergeParts(sugar) };
}

export function Gumdrops({ kind, color, night, raycast }: GumdropsProps) {
  const { jelly, sugar } = useMemo(() => gumdropGeometry(kind, color, night), [kind, color, night]);
  useEffect(() => () => {
    jelly.dispose();
    sugar.dispose();
  }, [jelly, sugar]);

  return (
    <>
      <mesh geometry={jelly} castShadow receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.31} emissive="#bd6125" emissiveIntensity={night ? .065 : 0} />
      </mesh>
      <mesh geometry={sugar} castShadow={kind !== 'rooftop_gumdrop'} receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.57} />
      </mesh>
    </>
  );
}
