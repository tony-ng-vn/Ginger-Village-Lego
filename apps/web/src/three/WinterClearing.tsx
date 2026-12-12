import { useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BRICK_CATALOG_BY_KIND } from '@gingerbread/domain';
import { FloorStuds, StudBrick } from './StudParts';
import { LightingRig } from './LightingRig';
import { homecomingPose } from './coords';
import { Snowfall } from './Snowfall';
import { DioramaCamera } from './DioramaCamera';

const snow = '#fff9ed';
const pine = '#204649';
const cocoa = '#633323';
const biscuit = '#c66c35';
const scarlet = '#b32137';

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

function Lamp({ x, z, tall = false }: { x: number; z: number; tall?: boolean }) {
  return (
    <group position={[x, tall ? 0 : -0.67, z]} scale={[1, tall ? 1.23 : 1, 1]}>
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

function Builder({
  side,
  finished,
  cover,
  beforeGarden,
}: {
  side: number;
  finished: boolean;
  cover: boolean;
  beforeGarden: boolean;
}) {
  const body = useRef<THREE.Group>(null);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const elapsed = useRef(0);
  const scarf = side < 0 ? scarlet : '#097b78';
  const wide = useThree(state => state.size.width >= state.size.height * 1.22);
  const beside = wide && beforeGarden && !cover;
  const start = cover ? 1.37 : beside ? 6.65 : beforeGarden ? 2.65 : 4.7;
  const front = cover ? 1.5 : beside ? -side * 2.1 : beforeGarden ? 5.05 : 6.95;
  const reduced = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);

  useFrame(({ gl }, dt) => {
    if (!body.current || !left.current || !right.current || !finished) return;
    if (elapsed.current < 6) gl.shadowMap.needsUpdate = true;
    elapsed.current = reduced ? 6 : Math.min(6, elapsed.current + Math.min(dt, 0.1));
    const { x, z, yaw, stride } = homecomingPose(elapsed.current, side);
    left.current.rotation.x = stride * 0.72;
    right.current.rotation.x = -stride * 0.72;
    body.current.position.set(x, 0.04 + Math.abs(stride) * 0.1, z);
    body.current.rotation.y = yaw;
  });

  return (
    <group
      ref={body}
      position={[side * start, cover ? 0.14 : 0.04, front]}
      rotation={[0, -side * (cover ? 0.29 : 0.55), 0]}
      scale={cover ? 1.85 : 1}
    >
      {[-1, 1].map((sign) => (
        <group key={sign}>
          <group ref={sign < 0 ? left : right} position={[sign * 0.15, 0.39, 0]}>
            <Block at={[0, -0.18, 0]} size={[0.24, 0.37, 0.29]} color={biscuit} />
            <Block at={[0, -0.24, 0.02]} size={[0.25, 0.067, 0.3]} color={snow} />
          </group>
          <group
            position={[sign * 0.345, 0.62, cover && sign !== side ? 0.18 : 0]}
            rotation={[cover && sign !== side ? -0.52 : 0, 0, sign * (cover && sign !== side ? 1.44 : 0.59)]}
          >
            <Block at={[0, 0, 0]} size={[0.19, 0.45, 0.23]} color={biscuit} />
            <Block at={[0, -0.13, 0]} size={[0.21, 0.062, 0.24]} color={snow} />
          </group>
          <Block at={[sign * 0.145, 1.18, 0.17]} size={[0.075, 0.1, 0.05]} color="#341820" />
          {cover && (
            <>
              <Block at={[sign * 0.145 - 0.012, 1.205, 0.197]} size={[0.021, 0.026, 0.01]} color={snow} />
              <Block at={[sign * 0.066, 1.055, 0.18]} size={[0.038, 0.04, 0.04]} color={snow} />
              <Block at={[sign * 0.27, 1.53, 0.196]} size={[0.027, 0.11, 0.02]} color={snow} />
            </>
          )}
          <Block at={[sign * 0.19, 1.085, 0.17]} size={[0.11, 0.055, 0.05]} color="#ff9177" />
        </group>
      ))}
      <Block at={[0, 0.56, 0]} size={[0.53, 0.52, 0.38]} color={biscuit} />
      <Block at={[0, 0.84, 0]} size={[0.62, 0.15, 0.44]} color={scarf} />
      <Block at={[side * 0.17, 0.65, 0.21]} size={[0.13, 0.37, 0.08]} color={scarf} />
      <Block at={[0, 0.57, 0.2]} size={[0.086, 0.086, 0.05]} color={snow} />
      <mesh position={[0, 1.165, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.365, 0.365, 0.34, 14]} />
        <meshStandardMaterial color="#da8545" />
      </mesh>
      <Block at={[0, 1.032, 0.18]} size={[0.13, 0.035, 0.04]} color={snow} />
      <Block at={[0, 1.39, 0]} size={[0.73, 0.13, 0.42]} color={snow} />
      <Block at={[0, 1.555, 0]} size={[0.57, 0.22, 0.38]} color={scarf} />
      <Block at={[side * 0.08, 1.72, 0]} size={[0.37, 0.15, 0.34]} color={scarf} />
      <Block at={[side * 0.18, 1.885, 0]} size={[0.18, 0.18, 0.19]} color={snow} />
    </group>
  );
}

// These are the two halves the players will fit over the door on page 91.
function FirstMeeting() {
  const { width, height } = useThree(state => state.size);
  const span = Math.min(5.8, 2.75 + width / height * 1.85);
  const wire = useMemo(() => new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-span, 4.26, -4.4), new THREE.Vector3(0, 2.86, -4.4),
    new THREE.Vector3(span, 4.26, -4.4),
  ), [span]);
  const bulbs = ['#ff6256', '#ffca50', '#41debb', '#ffca50', '#ff6256', '#ffca50', '#41debb', '#ffca50', '#ff6256'];
  return (
    <>
      <group position={[0, 1.29, 1.92]} scale={0.39}>
        {(['heart_left', 'heart_right'] as const).map((kind, i) => (
          <group key={kind} position={[i ? 1 : -1, 0, 0]}>
            <StudBrick kind={kind} width={2} variant={BRICK_CATALOG_BY_KIND[kind].colorVariants[0]!} night={false} />
          </group>
        ))}
      </group>
      <FloorStuds />
      <Lamp x={-span} z={-4.4} tall />
      <Lamp x={span} z={-4.4} tall />
      <mesh>
        <tubeGeometry args={[wire, 24, 0.025, 6, false]} />
        <meshStandardMaterial color={pine} />
      </mesh>
      {bulbs.map((color, i) => (
        <group key={i} position={wire.getPoint((i + 1) / (bulbs.length + 1))}>
          <mesh position={[0, -0.135, 0]}>
            <sphereGeometry args={[0.132, 12, 10]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
          <group position={[0, -0.135, 0.14]}><Glow size={0.94} color={color} /></group>
        </group>
      ))}
    </>
  );
}

export function WinterClearing({
  cover = false,
  finished = false,
  paired = false,
  beforeGarden = false,
  isNight,
}: {
  cover?: boolean;
  finished?: boolean;
  paired?: boolean;
  beforeGarden?: boolean;
  isNight: boolean;
}) {
  return (
    <>
      <mesh position={[0, -0.68, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[70, 64]} />
        <meshStandardMaterial color={isNight ? '#d3ebff' : '#c5ddef'} />
      </mesh>
      <Pines />
      {finished && isNight && (
        <>
          <pointLight position={[0, 2.3, 6.9]} color="#ffa144" intensity={35} distance={7.5} />
          <pointLight position={[0, 5.4, 7.2]} color="#ffbd75" intensity={49} distance={11} />
          <directionalLight position={[5, 7, 5]} color="#ffdeb0" intensity={0.57} />
        </>
      )}
      {[-1, 1].map((side) => (
        <group key={side}>
          {!cover && <Lamp x={9.35 * side} z={4.5} />}
          {!cover && <Lamp x={7.3 * side} z={-9.2} />}
          {(side < 0 || paired) && (
            <Builder side={side} cover={cover} finished={finished} beforeGarden={beforeGarden} />
          )}
        </group>
      ))}
    </>
  );
}

// Keep the active studs between the header and the book, including after a phone turns.
export function BookCamera({ section, rear = false, heart = false }: { section: number; rear?: boolean; heart?: boolean }) {
  const { camera, size } = useThree();
  const cover = section === 0;
  const height = cover ? 2.12 : section === 1 ? 0.65 : section === 2 ? 1.85 : section === 3 ? 4.35 : 2.62;
  const aspect = size.width / size.height;
  const distance = cover
    ? Math.max(16.5, 10.4 / aspect)
    : Math.max(
        section === 1 ? 17 : section === 2 ? 19 : section === 3 ? 22 : 29,
        (section <= 2 ? 15 : section === 3 ? 19 : 23.5) / aspect,
        (section > 3 ? 20 : 11) / (1 - Math.min(0.54, (size.height <= 560 ? 135 : 232) / size.height)),
      );
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const pitch = cover
      ? 0.23
      : section === 1
        ? 0.83
        : section === 2
          ? 0.76
          : section === 3
            ? 0.64
            : 0.42;
    const yaw = (cover ? 0.045 : section <= 2 ? 0.22 : 0.35) + (rear ? Math.PI : 0);
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw);
    camera.position.y += height;
    camera.setViewOffset(
      size.width,
      size.height,
      0,
      cover ? -size.height * 0.012 : Math.min(52, size.height * 0.065),
      size.width,
      size.height,
    );
    camera.lookAt(0, height, 0);
    camera.updateProjectionMatrix();
  }, [camera, cover, distance, height, rear, section, size.width, size.height]);

  return cover ? null : (
    <DioramaCamera
      key={section}
      heart={heart}
      target={[0, height, 0]}
      minDistance={distance * 0.75}
      maxDistance={distance * 1.45}
    />
  );
}

export function ClearingScene() {
  return (
    <Canvas shadows dpr={[1, 1.6]} camera={{ fov: 40, near: 0.4, far: 180 }}>
      <LightingRig isNight={false} />
      <BookCamera section={0} />
      <WinterClearing cover paired isNight={false} />
      <Snowfall count={220} spreadX={34} spreadZ={32} height={18} />
      <mesh position={[0, -0.37, 0]} receiveShadow>
        <boxGeometry args={[16, 0.74, 16]} />
        <meshStandardMaterial color="#fffdf4" />
      </mesh>
      <mesh position={[0, -0.52, 0]}>
        <boxGeometry args={[16.16, 0.3, 16.16]} />
        <meshStandardMaterial color="#995431" />
      </mesh>
      <FirstMeeting />
    </Canvas>
  );
}
