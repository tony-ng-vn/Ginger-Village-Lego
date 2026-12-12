import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useReducedMotion } from '../lib/useReducedMotion';
import type { LastPress } from './builderGesture';
import { paint } from './miniatures';

export const glowMap = (() => {
  const pixels = new Uint8Array(64 * 64 * 4).fill(255);
  for (let i = 0; i < 64 * 64; i++) {
    const radius = Math.hypot(i % 64 - 31.5, Math.floor(i / 64) - 31.5) / 32;
    pixels[i * 4 + 3] = 255 * Math.max(0, 1 - radius) ** 2;
  }
  const map = new THREE.DataTexture(pixels, 64, 64);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
})();

const pine = '#213446';
const lamp = mergeGeometries([
  paint(new THREE.CylinderGeometry(.075, .133, 1.84, 10).translate(0, .92, 0), pine),
  paint(new THREE.CylinderGeometry(.185, .25, .49, 10).translate(0, .245, 0), pine),
  paint(new THREE.CylinderGeometry(.225, .225, .056, 12).translate(0, .43, 0), '#e59e38'),
  paint(new THREE.CylinderGeometry(.39, .23, .16, 6).translate(0, 1.83, 0), pine),
  paint(new THREE.CylinderGeometry(.063, .46, .33, 6).translate(0, 2.73, 0), pine),
  paint(new THREE.CylinderGeometry(.09, .459, .26, 6).translate(0, 2.806, 0), '#fffcf0'),
  paint(new THREE.SphereGeometry(.105, 12, 8).translate(0, 3, 0), '#ffa726'),
  ...Array.from({ length: 6 }, (_, i) =>
    paint(new THREE.CylinderGeometry(.035, .035, .72, 7)
      .translate(0, 2.23, .354).rotateY(i * Math.PI / 3), pine)),
]);

export function Lantern({ glow = '#ff952c' }: { glow?: string }) {
  return (
    <>
      <mesh geometry={lamp} castShadow><meshStandardMaterial vertexColors roughness={.44} /></mesh>
      <mesh position={[0, 2.23, 0]}>
        <cylinderGeometry args={[.35, .33, .7, 6]} />
        <meshBasicMaterial color="#ffeca2" toneMapped={false} />
      </mesh>
      <sprite scale={[3.9, 3.9, 1]} position={[0, 2.23, .34]} raycast={() => null}>
        <spriteMaterial map={glowMap} color={glow} transparent blending={THREE.AdditiveBlending}
          depthWrite={false} toneMapped={false} opacity={.82} />
      </sprite>
    </>
  );
}

const cord = new THREE.QuadraticBezierCurve3(
  new THREE.Vector3(-4.98, 1.84, -5.8), new THREE.Vector3(0, .34, -6.4),
  new THREE.Vector3(4.98, 1.84, -5.8),
);

// One draw for the moving light, regardless of how many bulbs are on the wire.
export function Garland({ press }: { press: LastPress }) {
  const still = useReducedMotion();
  const lights = useMemo(() => {
    const positions = [];
    const bulbs = [];
    const count = 21;
    for (let i = 0; i < count; i++) {
      const point = cord.getPoint((i + 1) / (count + 1));
      const { x, y, z } = point;
      positions.push(x, y - .12, z + .09);
      bulbs.push(paint(new THREE.SphereGeometry(.083, 10, 6)
        .scale(1, 1.4, 1).translate(x, y - .12, z), i % 4 ? '#fff1bd' : '#ff7951'));
    }
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    points.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    return { bulbs: mergeGeometries(bulbs), points };
  }, []);
  const glow = useRef<THREE.PointsMaterial>(null!);
  useFrame(({ clock, camera, size }) => {
    const c = lights.points.getAttribute('color');
    const travel = (performance.now() - press.time) / 580;
    for (let i = 0; i < c.count; i++) {
      const u = i / (c.count - 1);
      const offset = (press.slot === 'A' ? u : 1 - u) - travel;
      const wave = Math.max(0, 1 - Math.abs(offset) * 3.6);
      const strength = still ? .51 : .51 + .12 * Math.sin(i * 2 + clock.elapsedTime * 2) + wave * .82;
      c.setXYZ(i, strength, strength * (i % 4 ? .38 : .1), strength * .083);
    }
    c.needsUpdate = true;
    glow.current.size = size.height * 1.09 / camera.position.length();
  });
  return (
    <group>
      <mesh>
        <tubeGeometry args={[cord, 24, .021, 6, false]} />
        <meshStandardMaterial color={pine} />
      </mesh>
      <mesh geometry={lights.bulbs}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <points geometry={lights.points} raycast={() => null}>
        <pointsMaterial ref={glow} map={glowMap} transparent vertexColors sizeAttenuation={false}
          toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}
