import type { LastPress } from './builderGesture';
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CookieBuilder } from './CookieBuilder';
import { DioramaCamera } from './DioramaCamera';

const snow = '#fff9ed';
const pine = '#204649';
const cocoa = '#633323';
function Block({
  at,
  size,
  color,
  glow = 0,
}: {
  at: [number, number, number];
  size: [number, number, number];
  color: string;
  glow?: number;
}) {
  return (
    <mesh position={at} castShadow={!glow} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} />
    </mesh>
  );
}

// One soft falloff shared by the lantern glass and the tiny bulbs on the string.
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

function Glow({ color, size }: { color: string; size: number }) {
  return (
    <sprite scale={[size, size, 1]} raycast={() => null}>
      <spriteMaterial map={glowMap} color={color} transparent blending={THREE.AdditiveBlending}
        depthWrite={false} toneMapped={false} opacity={0.68} />
    </sprite>
  );
}

function Lamp({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, -0.67, z]}>
      <Block at={[0, 1.4, 0]} size={[0.17, 2.8, 0.17]} color={pine} />
      <Block at={[0, 0.25, 0]} size={[0.48, 0.5, 0.48]} color={cocoa} />
      <Block at={[0, 2.63, 0]} size={[0.68, 0.15, 0.68]} color={pine} />
      <Block at={[0, 3.04, 0]} size={[0.51, 0.7, 0.51]} color="#ffb53d" glow={1.6} />
      <Block at={[0, 3.44, 0]} size={[0.81, 0.15, 0.81]} color={pine} />
      <Block at={[0, 3.59, 0]} size={[0.63, 0.16, 0.63]} color={snow} />
      <group position={[0, 3.04, 0.3]}><Glow size={2.2} color="#ffb43f" /></group>
      <pointLight position={[0, 2.42, 0]} color="#ffac45" intensity={23} distance={5} />
    </group>
  );
}

// Bake the evergreen rings into one static mesh to keep the clearing cheap on phones.
export function Pines({ lane = false }: { lane?: boolean }) {
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    function cone(x: number, y: number, z: number, radius: number, height: number, color: string) {
      const part = new THREE.CylinderGeometry(radius * 0.08, radius, height, 7);
      part.translate(x, y, z);
      const tint = new THREE.Color(color);
      const colors = new THREE.BufferAttribute(new Float32Array(part.attributes.position!.count * 3), 3);
      for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
      part.setAttribute('color', colors);
      parts.push(part);
    }
    for (let i = 0; i < 70; i++) {
      const angle = i * 2.4;
      const radius = 14 + (i % 4) * 4.2;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      if (lane && z > -12) continue;
      if (z > 0 && (Math.abs(x) < 13 || radius < 18)) continue;
      if (z < 0 && Math.abs(x) < 8 && radius > 17) continue;
      const scale = 0.78 + ((i * 31) % 13) / 14;
      for (let j = 0; j < 4; j++) {
        const y = (0.84 + j * 0.99) * scale - 0.6;
        cone(x, y, z, (1.58 - j * 0.29) * scale, 1.72 * scale, j % 2 ? '#316262' : pine);
        cone(x, y + 0.44 * scale, z, (1.29 - j * 0.21) * scale, 1.44 * scale, '#ecf6ff');
      }
    }
    for (let i = 0; i < 16; i++) {
      const x = (i - 7.5) * 6;
      const height = 4.9 + 1.6 * Math.sin(i * 2.6) + 1.6 * Math.cos(i * 0.72);
      cone(x, height * 0.5 - 1.4, -26 - i % 3, 10, height + 1, '#b4cfeb');
      cone(x, height * 0.84 - 0.68, -26 - i % 3, 4.5, height * 0.41, '#fff9f1');
    }
    const merged = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    return merged;
  }, [lane]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors />
    </mesh>
  );
}

function Garland() {
  const cord = useMemo(() => new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-7.3, 2.18, -9.2), new THREE.Vector3(0, -.94, -9.2),
    new THREE.Vector3(7.3, 2.18, -9.2),
  ), []);
  const lanterns = useMemo(() => {
    const colors = ['#fa4740', '#ffbf38', '#0ee5b8', '#ffb02f'];
    return Array.from({ length: 17 }, (_, i) => ({
      position: cord.getPoint((i + 1) / 18), color: colors[i % 4]!,
    }));
  }, [cord]);
  const bulbs = useMemo(() => mergeGeometries(lanterns.map(({ position, color }) => {
    const bulb = new THREE.SphereGeometry(.124, 10, 8);
    const tint = new THREE.Color(color).multiplyScalar(1.9);
    const count = bulb.getAttribute('position').count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    bulb.setAttribute('color', colors);
    return bulb.scale(1, 1.4, 1).translate(position.x, position.y - .16, position.z);
  })), [lanterns]);

  return (
    <group>
      <mesh>
        <tubeGeometry args={[cord, 24, .025, 6, false]} />
        <meshStandardMaterial color={pine} />
      </mesh>
      <mesh geometry={bulbs}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      {lanterns.map(({ position, color }) => (
        <group key={position.x} position={[position.x, position.y - .16, position.z + .11]}>
          <Glow size={1.24} color={color} />
        </group>
      ))}
    </group>
  );
}

export function WinterClearing({
  press,
  rear,
  redHolding,
  tealHolding,
  finished = false,
  paired = false,
  beforeGarden = false,
  isNight,
}: {
  press: LastPress;
  rear: boolean;
  redHolding: boolean;
  tealHolding: boolean;
  finished?: boolean;
  paired?: boolean;
  beforeGarden?: boolean;
  isNight: boolean;
}) {
  return (
    <>
      <mesh position={[0, -0.68, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[70, 64]} />
        <meshStandardMaterial color={isNight ? '#c2dbff' : '#9cbddb'} />
      </mesh>
      <Pines />
      <Garland />
      {finished && isNight && (
        <>
          <pointLight position={[0, 2.3, 6.9]} color="#ffa144" intensity={35} distance={7.5} />
          <pointLight position={[0, 5.4, 7.2]} color="#ffbd75" intensity={49} distance={11} />
          <directionalLight position={[5, 7, 5]} color="#ffdeb0" intensity={0.57} />
        </>
      )}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Lamp x={9.35 * side} z={4.5} />
          <Lamp x={7.3 * side} z={-9.2} />
          {(side < 0 || paired) && (
            <CookieBuilder side={side} holding={side < 0 ? redHolding : tealHolding}
              press={press} rear={rear} partnerHolding={side < 0 ? tealHolding : redHolding}
              finished={finished} beforeGarden={beforeGarden} />
          )}
        </group>
      ))}
    </>
  );
}

// Keep the active studs between the header and the book, including after a phone turns.
export function BookCamera({ section, rear = false, heart = false }: { section: number; rear?: boolean; heart?: boolean }) {
  const { camera, size } = useThree();
  const height = section === 1 ? 0.65 : section === 2 ? 1.85 : section === 3 ? 4.35 : 2.62;
  const aspect = size.width / size.height;
  const distance = Math.max(
    section === 1 ? 17 : section === 2 ? 19 : section === 3 ? 22 : 29,
    (section <= 2 ? 15 : section === 3 ? 19 : 23.5) / aspect,
    (section > 3 ? 20 : 11) / (1 - Math.min(0.54, (size.height <= 560 ? 135 : 232) / size.height)),
  );
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const pitch = section === 1 ? .83 : section === 2 ? .76 : section === 3 ? .64 : .42;
    const yaw = (section === 1 ? .075 : section === 2 ? .22 : .35) + (rear ? Math.PI : 0);
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw);
    camera.position.y += height;
    camera.setViewOffset(
      size.width,
      size.height,
      0,
      Math.min(52, size.height * 0.065),
      size.width,
      size.height,
    );
    camera.lookAt(0, height, 0);
    camera.updateProjectionMatrix();
  }, [camera, distance, height, rear, section, size.width, size.height]);

  return (
    <DioramaCamera
      key={section}
      heart={heart}
      target={[0, height, 0]}
      minDistance={distance * 0.75}
      maxDistance={distance * 1.45}
    />
  );
}
