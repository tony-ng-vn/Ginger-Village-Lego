import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BRICK_CATALOG_BY_KIND, getColorVariantSpec,
  type BrickKind, type ColorVariantSpec,
} from '@gingerbread/domain';
import { glowMap } from './Lanterns';
import { brickMold, studKnob, studMaterials } from './brickMold';
import { candlelight, daylight, sashBrick, sugarGlass } from './cottageGlazing';
import { heartGlass, heartGlazing, heartTrim } from './heartGlass';
import { DoorTrim } from './Confections';
import { useReducedMotion } from '../lib/useReducedMotion';
import { biscuit } from './miniatures';
import { studFinish, type StudGroup } from './studGroups';
import { gridToWorldCenter, rotationToRadians } from './coords';

// Share the same lift and fade for both individual decorations and whole roof courses.
export function useRoofLift(ref: RefObject<THREE.Object3D>, lifted: boolean, still: boolean) {
  const progress = useRef(lifted ? 1 : 0);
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
  const still = useReducedMotion();
  useRoofLift(ref, lifted, still);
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
      args={[brickMold(group.width, group.studs, group.finish), undefined, group.bricks.length]}>
      <meshStandardMaterial {...studMaterials[group.finish]} />
    </instancedMesh>
  );
}

export function SettledStuds({ groups, lifted = false }: { groups: StudGroup[]; lifted?: boolean }) {
  return groups.map(group => <StudBatch key={group.key} group={group} lifted={lifted && group.roof} />);
}

function CandleGlow({ size, power }: { size: number; power: number }) {
  const light = useRef<THREE.SpriteMaterial>(null!);
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    light.current.opacity = power * (still ? 1 : 1 + .085 * Math.sin(t * 3) + .042 * Math.cos(t * 10.2));
  });
  return (
    <sprite scale={[size, size, 1]} position={[0, 0, .71]} raycast={() => null}>
      <spriteMaterial ref={light} map={glowMap} transparent color="#ff8a24" blending={THREE.AdditiveBlending}
        toneMapped={false} depthWrite={false} />
    </sprite>
  );
}

function HalfWindow({ left, night }: { left: boolean; night: boolean }) {
  const glaze = night ? heartGlazing.honey : heartGlazing.ruby;
  return (
    <group position={[left ? 1 : -1, -.12, .5]} scale={[left ? -1 : 1, 1, 1]}>
      <mesh geometry={heartTrim} castShadow>
        <meshStandardMaterial vertexColors bumpMap={biscuit} bumpScale={.012} roughness={.53} />
      </mesh>
      <mesh geometry={heartGlass}>
        <meshStandardMaterial map={glaze} emissiveMap={glaze} color={night ? '#a69685' : '#ffffff'}
          emissive="#ffffff" emissiveIntensity={night ? 1.06 : .25} roughness={.23} />
      </mesh>
      {night && <group position={[.34, -.121, -.37]}><CandleGlow size={4.65} power={.316} /></group>}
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
  const finish = studFinish(kind);
  return (
    <>
      <mesh castShadow receiveShadow geometry={glass ? sashBrick : brickMold(width, true, finish)}>
        <meshStandardMaterial {...studMaterials[finish]} color={glass ? '#fff7da' : variant.primaryHex} />
      </mesh>
      {(kind === 'heart_left' || kind === 'heart_right') && (
        <HalfWindow left={kind === 'heart_left'} night={night} />
      )}
      {glass && (
        <mesh geometry={sugarGlass}>
          <meshStandardMaterial key={night ? 'lit' : 'glass'} map={night ? candlelight : daylight}
            emissiveMap={night ? candlelight : null}
            color={night ? '#ffce67' : '#ffffff'} roughness={.23}
            emissive={night ? variant.emissiveHex : '#80c3e2'} emissiveIntensity={night ? 1.22 : .05} />
        </mesh>
      )}
      {glass && night && <CandleGlow size={3.15} power={.19} />}
      {door && <DoorTrim color={variant.primaryHex} latch={kind === 'door_latch'} />}
    </>
  );
}

// Every bulb on every lot has the same silhouette. Only its material changes.
const lightBoard = new THREE.BoxGeometry(1.99, .21, .34);
const bulb = new THREE.SphereGeometry(.184, 12, 8);

export function LightStrip({ variant, night }: { variant: ColorVariantSpec; night: boolean }) {
  const colors = variant.key === 'festive_multicolor'
    ? ['#ff3833', '#ffb72b', '#41f3b1']
    : [variant.accentHex, variant.emissiveHex!, variant.accentHex];
  return (
    <group position={[0, 0, -0.34]}>
      <mesh geometry={lightBoard} castShadow>
        <meshStandardMaterial color={variant.primaryHex} />
      </mesh>
      {night && <group position={[0, -.26, -.37]}><CandleGlow size={2.76} power={.52} /></group>}
      {colors.map((color, i) => (
        <mesh key={i} geometry={bulb} position={[(i - 1) * 0.67, -0.2, 0.15]}>
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={night ? 1.7 : 0.14} />
        </mesh>
      ))}
    </group>
  );
}

const stud = studKnob(.166);
const sockets = mergeGeometries(Array.from({ length: 64 }, (_, index) =>
  stud.clone().translate(index % 8 - 3.5, 0, Math.floor(index / 8) - 3.5),
));
const pad = new RoundedBoxGeometry(8.14, .19, 8.14, 2, .088);
const edge = new RoundedBoxGeometry(8.48, .24, 8.48, 2, .117);
const shadow = new RoundedBoxGeometry(8.66, .23, 8.66, 2, .11);
const icing = '#fff0ca';

export function FloorStuds() {
  return (
    <group>
      <mesh geometry={shadow} position={[0, -.075, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color="#713723" />
      </mesh>
      <mesh geometry={edge} position={[0, -.073, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color="#cd8041" roughness={.43} />
      </mesh>
      <mesh geometry={pad} position={[0, -.041, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color={icing} bumpMap={biscuit} bumpScale={.04} roughness={.44} />
      </mesh>
      <mesh geometry={sockets} position={[0, .054, 0]} castShadow receiveShadow raycast={() => null}>
        <meshStandardMaterial color={icing} vertexColors roughness={.37} />
      </mesh>
    </group>
  );
}
