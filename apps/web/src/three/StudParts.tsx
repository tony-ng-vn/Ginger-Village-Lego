import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BRICK_CATALOG_BY_KIND, getColorVariantSpec,
  type BrickKind, type ColorVariantSpec,
} from '@gingerbread/domain';
import type { StudGroup } from './studGroups';
import { gridToWorldCenter, rotationToRadians } from './coords';

// Share the same lift and fade for both individual decorations and whole roof courses.
export function useRoofLift(ref: RefObject<THREE.Object3D>, lifted: boolean) {
  const progress = useRef(lifted ? 1 : 0);
  const still = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  useFrame(({ gl }, delta) => {
    const obj = ref.current;
    if (!obj) return;
    const goal = lifted ? 1 : 0;
    if (progress.current === goal && obj.visible === !lifted) return;
    const t = still ? goal : THREE.MathUtils.damp(progress.current, goal, 10, Math.min(delta, 0.08));
    const lift = Math.abs(t - goal) < 0.001 ? goal : t;
    gl.shadowMap.needsUpdate = true;
    progress.current = lift;
    obj.position.y = lift * 3.2;
    obj.visible = lift < 0.96;
    obj.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.material.transparent = lift > 0;
        child.material.opacity = Math.max(0, 1 - lift * 1.15);
      }
    });
  });
}

function StudBatch({ group, lifted }: { group: StudGroup; lifted: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useRoofLift(ref, lifted);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    group.bricks.forEach((brick, index) => {
      const def = BRICK_CATALOG_BY_KIND[brick.brickKind];
      const variant = getColorVariantSpec(brick.brickKind, brick.colorVariant) ?? def.colorVariants[0]!;
      matrix.makeRotationY(rotationToRadians(brick.rotation));
      matrix.setPosition(...gridToWorldCenter(brick.grid, def.footprint, brick.rotation));
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color.set(variant.primaryHex));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [group]);

  return (
    <instancedMesh ref={ref} castShadow receiveShadow
      args={[mold(group.width, group.studs), undefined, group.bricks.length]}>
      <meshStandardMaterial vertexColors roughness={0.29} />
    </instancedMesh>
  );
}

export function SettledStuds({ groups, lifted = false }: { groups: StudGroup[]; lifted?: boolean }) {
  return groups.map(group => <StudBatch key={group.key} group={group} lifted={lifted && group.roof} />);
}

// The held piece and the settled course share the same mold.
const molds = new Map<number, THREE.BufferGeometry>();
function mold(width: number, studs = true) {
  const key = studs ? width : -width;
  const existing = molds.get(key);
  if (existing) return existing;
  const body = new RoundedBoxGeometry(width - 0.026, 0.99, 0.974, 1, 0.052);
  const blocks: THREE.BufferGeometry[] = [body];
  for (let i = 0; studs && i < width; i++) {
    const center = i - (width - 1) / 2;
    const stud = new THREE.LatheGeometry([
      new THREE.Vector2(0.41, 0.498), new THREE.Vector2(0.32, 0.499),
      new THREE.Vector2(0.302, 0.506), new THREE.Vector2(0.298, 0.521),
      new THREE.Vector2(0.298, 0.653), new THREE.Vector2(0.276, 0.674),
      new THREE.Vector2(0, 0.674),
    ], 16);
    blocks.push(stud.toNonIndexed().translate(center, 0, 0));
  }
  const geometry = mergeGeometries(blocks);
  // Bake the faint contact ring and the brighter molded lip into each shared shape.
  const points = geometry.getAttribute('position');
  const tint = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    let light = 1;
    if (i < body.getAttribute('position').count) {
      light = y < -0.47 ? 0.66 : y < 0 ? 0.87 : y > 0.47 ? 1.04 : 1;
    } else if (y < 0.52) {
      light = y < 0.4985 ? 1.04 : 0.59;
    } else if (y > 0.65) {
      light = y < 0.67 ? 1.25 : 1.06;
    }
    tint.setXYZ(i, light, light, light);
  }
  geometry.setAttribute('color', tint);
  molds.set(key, geometry);
  return geometry;
}

// Each pane has a straight edge at the seam so either half fits first.
const pane = new THREE.Shape();
pane.moveTo(0, 0.34);
pane.bezierCurveTo(0.42, 0.92, 1.02, 0.6, 1.02, 0.08);
pane.bezierCurveTo(1.02, -0.28, 0.58, -0.6, 0, -1.1);
pane.closePath();
const frame = new THREE.ExtrudeGeometry(pane, {
  depth: 0.055, bevelThickness: 0.02, bevelSize: 0.025, bevelSegments: 2, curveSegments: 9,
});

function HalfWindow({ left, night }: { left: boolean; night: boolean }) {
  return (
    <group position={[left ? 1 : -1, -0.13, 0.5]} scale={[left ? -1 : 1, 1, 1]}>
      <mesh geometry={frame} scale={[0.98, 1, 1]} castShadow>
        <meshStandardMaterial color="#ffefc5" roughness={0.32} />
      </mesh>
      <mesh geometry={frame} scale={[0.85, 0.82, 1]} position={[0, 0, 0.08]}>
        <meshStandardMaterial color="#e42747" roughness={0.18}
          emissive="#fa251a" emissiveIntensity={night ? 1.65 : 0.16} />
      </mesh>
      <mesh position={[0.52, 0.22, 0.16]} rotation={[0, 0, 0.55]}>
        <sphereGeometry args={[0.096, 10, 8]} />
        <meshStandardMaterial color="#fff7da" emissive="#ffdaa3" emissiveIntensity={0.8} />
      </mesh>
    </group>
  );
}

// The panes share a single reflection so there are no extra transparent layers.
function glazing(warm = false) {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  const bottom = new THREE.Color('#86d7e7');
  const top = new THREE.Color('#34759e');
  const sky = new THREE.Color('#ffffff');
  const pane = new THREE.Color();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = y / size;
      const diagonal = y - 1.3 * x;
      const glint = diagonal > 8 && diagonal < 19 ? 0.58 : diagonal > 1 && diagonal < 4 ? 0.42 : 0;
      if (warm) {
        // Light falls off under the sash, with the diagonal sky reflection still visible.
        const distance = Math.hypot((x - 31.5) / 43, (y - 28) / 50);
        const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
        const light = (1 - 0.67 * distance ** 2) * (0.6 + 0.4 * Math.min(1, edge / 6));
        pane.setRGB(light, light ** 1.45, light ** 2).lerp(sky, glint * 0.37);
      } else {
        pane.copy(bottom).lerp(top, t).lerp(sky, glint);
      }
      pixels.set([pane.r * 255, pane.g * 255, pane.b * 255, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const daylight = glazing();
const candlelight = glazing(true);

export function StudBrick({ kind, width, variant, night }: {
  kind: BrickKind;
  width: number;
  variant: ColorVariantSpec;
  night: boolean;
}) {
  const glass = kind === 'sugar_pane';
  const door = kind === 'door_panel' || kind === 'door_latch';
  return (
    <>
      <mesh castShadow receiveShadow geometry={mold(width)}>
        <meshStandardMaterial color={glass ? '#fff7da' : variant.primaryHex} vertexColors roughness={0.29} />
      </mesh>
      {(kind === 'heart_left' || kind === 'heart_right') && (
        <HalfWindow left={kind === 'heart_left'} night={night} />
      )}
      {glass && [-0.455, 0.455].map((x) => (
        <mesh key={x} position={[x, 0, 0.495]}>
          <boxGeometry args={[0.79, 0.85, 0.074]} />
          <meshStandardMaterial key={night ? 'lit' : 'glass'} map={night ? candlelight : daylight}
            emissiveMap={night ? candlelight : null}
            color={night ? '#ffb22e' : '#ffffff'} roughness={0.17}
            emissive={night ? variant.emissiveHex : '#80c3e2'} emissiveIntensity={night ? 1.58 : 0.05} />
        </mesh>
      ))}
      {door && [-0.805, 0.805].map((x) => (
        <group key={x} position={[x, 0, 0.5]}>
          <mesh>
            <boxGeometry args={[0.25, 0.98, 0.14]} />
            <meshStandardMaterial color="#fff3cf" roughness={0.33} />
          </mesh>
          {[-0.235, 0.235].map((y) => (
            <mesh key={y} position={[0, y, 0.08]} rotation={[0, 0, -0.45]}>
              <boxGeometry args={[0.29, 0.21, 0.04]} />
              <meshStandardMaterial color={variant.primaryHex} />
            </mesh>
          ))}
        </group>
      ))}
      {kind === 'door_latch' && (
        <mesh position={[0.39, 0, 0.55]} castShadow>
          <sphereGeometry args={[0.17, 16, 10]} />
          <meshStandardMaterial color="#ffbd2b" roughness={0.22} />
        </mesh>
      )}
    </>
  );
}

export function LightStrip({ variant, night }: { variant: ColorVariantSpec; night: boolean }) {
  const colors = variant.key === 'festive_multicolor'
    ? ['#ff3833', '#ffb72b', '#41f3b1']
    : [variant.accentHex, variant.emissiveHex!, variant.accentHex];
  return (
    <group position={[0, 0, -0.34]}>
      <mesh castShadow>
        <boxGeometry args={[1.99, 0.21, 0.34]} />
        <meshStandardMaterial color={variant.primaryHex} />
      </mesh>
      {colors.map((color, i) => (
        <mesh key={i} position={[(i - 1) * 0.67, -0.2, 0.15]}>
          <sphereGeometry args={[0.184, 12, 8]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={night ? 1.7 : 0.14} />
        </mesh>
      ))}
    </group>
  );
}

// Bake a little occlusion at the base of each stud and a highlight along its lip.
const stud = new THREE.LatheGeometry([
  new THREE.Vector2(.46, .006), new THREE.Vector2(.315, .007),
  new THREE.Vector2(.3, .018), new THREE.Vector2(.3, .145),
  new THREE.Vector2(.277, .166), new THREE.Vector2(0, .166),
], 20);
const points = stud.getAttribute('position');
const tints = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
for (let i = 0; i < points.count; i++) {
  const shade = [1, .59, .66, .9, 1.17, 1][i % 6]!;
  tints.setXYZ(i, shade, shade, shade);
}
stud.setAttribute('color', tints);
const sockets = mergeGeometries(Array.from({ length: 64 }, (_, index) =>
  stud.clone().translate(index % 8 - 3.5, 0, Math.floor(index / 8) - 3.5),
));
const pad = new RoundedBoxGeometry(8.14, .19, 8.14, 2, .088);
const edge = new RoundedBoxGeometry(8.4, .2, 8.4, 2, .097);
const shadow = new RoundedBoxGeometry(8.52, .2, 8.52, 2, .1);
const icing = '#fff0ca';

export function FloorStuds() {
  return (
    <group>
      <mesh geometry={shadow} position={[0, -.075, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color="#713723" />
      </mesh>
      <mesh geometry={edge} position={[0, -.056, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color="#cd8041" roughness={.43} />
      </mesh>
      <mesh geometry={pad} position={[0, -.041, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color={icing} roughness={.44} />
      </mesh>
      <mesh geometry={sockets} position={[0, .054, 0]} castShadow receiveShadow raycast={() => null}>
        <meshStandardMaterial color={icing} vertexColors roughness={.37} />
      </mesh>
    </group>
  );
}
