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
      <meshStandardMaterial roughness={0.32} />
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
  const blocks: THREE.BufferGeometry[] = [new RoundedBoxGeometry(width - 0.026, 0.99, 0.974, 1, 0.045)];
  for (let i = 0; studs && i < width; i++) {
    const center = i - (width - 1) / 2;
    const stud = new THREE.LatheGeometry([
      new THREE.Vector2(0.31, 0.493), new THREE.Vector2(0.298, 0.509),
      new THREE.Vector2(0.298, 0.653), new THREE.Vector2(0.276, 0.674),
      new THREE.Vector2(0, 0.674),
    ], 16);
    blocks.push(stud.toNonIndexed().translate(center, 0, 0));
  }
  const geometry = mergeGeometries(blocks);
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
        <meshStandardMaterial color={glass ? '#fff7da' : variant.primaryHex} roughness={0.32} />
      </mesh>
      {(kind === 'heart_left' || kind === 'heart_right') && (
        <HalfWindow left={kind === 'heart_left'} night={night} />
      )}
      {glass && [-0.455, 0.455].map((x) => (
        <mesh key={x} position={[x, 0, 0.495]}>
          <boxGeometry args={[0.79, 0.85, 0.074]} />
          <meshStandardMaterial color={night ? '#ffb22e' : '#68aeca'} roughness={0.12}
            emissive={night ? variant.emissiveHex : '#80c3e2'} emissiveIntensity={night ? 2.1 : 0.22} />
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

const snowStuds = mergeGeometries(Array.from({ length: 64 }, (_, index) =>
  new THREE.CylinderGeometry(0.286, 0.3, 0.155, 16)
    .translate(index % 8 - 3.5, 0.076, Math.floor(index / 8) - 3.5),
));

export function FloorStuds() {
  return (
    <mesh geometry={snowStuds} castShadow receiveShadow raycast={() => null}>
      <meshStandardMaterial color="#f4f7ff" roughness={0.4} />
    </mesh>
  );
}
