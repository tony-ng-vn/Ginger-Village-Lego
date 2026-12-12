import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { BRICK_CATALOG_BY_KIND, type BuilderSlot } from '@gingerbread/domain';
import { cozyAudio } from '../lib/audio';
import { pressDelay, type HeartFrame } from '../lib/useHeartPage';
import { useReducedMotion } from '../lib/useReducedMotion';
import { glowMap } from './WinterClearing';
import type { Hand } from './CarriedBrick';
import { StudBrick } from './StudParts';

const { smoothstep, lerp } = THREE.MathUtils;
const approachMs = 440;
const lightAt = 385;
type Clock = MutableRefObject<{ elapsed: number; lock: number; seated: number }>;

function Mitt({ color }: { color: string }) {
  return (
    <group rotation={[0, -0.18, -0.12]}>
      <RoundedBox args={[1.01, 0.84, 0.83]} radius={0.21} smoothness={2} castShadow>
        <meshStandardMaterial color={color} roughness={0.75} />
      </RoundedBox>
      <RoundedBox args={[0.58, 0.39, 0.38]} radius={0.16} smoothness={2}
        position={[-0.4, 0.04, 0.33]} rotation={[0, -0.27, -0.41]} castShadow>
        <meshStandardMaterial color={color} roughness={0.75} />
      </RoundedBox>
      <RoundedBox args={[0.38, 0.93, 0.89]} radius={0.09} smoothness={2} position={[0.48, 0, 0]}>
        <meshStandardMaterial color="#fff3d6" />
      </RoundedBox>
      {[-1, 1].map(side => (
        <mesh key={side} position={[0.09 + side * 0.075, 0.04, 0.423]} rotation={[0, 0, side * -0.56]}>
          <boxGeometry args={[0.065, 0.22, 0.025]} />
          <meshStandardMaterial color="#ffdd94" />
        </mesh>
      ))}
    </group>
  );
}

function Half({ slot, grip, name, clock, hand, joining, lit, still }: {
  slot: BuilderSlot;
  grip: HeartFrame[BuilderSlot];
  name: string;
  clock: Clock;
  hand?: Hand;
  joining: boolean;
  lit: boolean;
  still: boolean;
}) {
  const side = slot === 'A' ? -1 : 1;
  const kind = slot === 'A' ? 'heart_left' : 'heart_right';
  const body = useRef<THREE.Group>(null);
  const mitt = useRef<THREE.Group>(null);
  const point = useMemo(() => new THREE.Vector3(), []);
  const rest = useRef(0);
  const lift = useRef(0);

  useEffect(() => {
    if (grip === 'held') cozyAudio.playWindowNote(slot === 'A');
  }, [grip, slot]);

  useFrame(({ camera, size }, dt) => {
    const piece = body.current;
    const glove = mitt.current;
    if (!piece || !glove) return;
    const { elapsed, lock, seated } = clock.current;
    const pointer = hand?.current;
    const parked = grip === 'ready' || pointer?.aligned;
    const blend = still ? 1 : 1 - Math.exp(-dt * 15);
    lift.current = lerp(lift.current, 1, blend);
    rest.current = lerp(rest.current, parked ? 1 : 0, blend);
    const drawn = smoothstep(elapsed, 90, approachMs - 40);
    const fall = smoothstep(elapsed, 215, approachMs);
    const press = lock ? Math.min(1, (elapsed - approachMs) / lock) ** 2 : 0;
    const spread = (1 - drawn) * (1.56 - rest.current * 1.21) + drawn * (1 - press) * 0.095;
    const hover = (1 - fall) * (1.49 - rest.current * 0.68);
    const depth = (1 - drawn) * (1.81 - rest.current * 0.94);
    point.set(side * (1 + spread), 6.5 + hover + 0.18 * (fall - press), 3.5 + depth);
    point.y -= (1 - lift.current) * 1.6;
    // Local drags stay under the finger, in front of the house, until they catch the socket.
    const dragging = !parked && pointer?.releasedAt === null;
    if (dragging) {
      const depth = point.project(camera).z;
      point.set(
        2 * (pointer.x - size.left) / size.width - 1,
        1 - 2 * (Math.min(pointer.y - 42, pointer.bookTop - 51) - size.top) / size.height,
        depth,
      ).unproject(camera);
      point.z = Math.max(5.4, point.z);
    }
    piece.position.lerp(point, still || elapsed >= 110 ? 1 : 1 - Math.exp(-dt * (dragging ? 42 : 23)));
    piece.rotation.z = still ? 0 : side * spread * 0.065;
    piece.rotation.y = still ? 0 : -side * spread * 0.072;
    const release = still && lock ? 1 : smoothstep(seated, 55, 475);
    glove.visible = release < 1;
    glove.position.set(side * (1.21 + release * 1.22), -0.18 - release * 0.72, 0.69 + release);
    glove.scale.setScalar(1 - release);
  });

  const color = side < 0 ? '#b32137' : '#087973';
  return (
    <group ref={body} position={[side * 2.6, 6.7, 5.3]}>
      <StudBrick kind={kind} width={2} variant={BRICK_CATALOG_BY_KIND[kind].colorVariants[0]!}
        night={lit} />
      <group ref={mitt}>
        <group scale={[side, 1, 1]}><Mitt color={color} /></group>
      </group>
      {!joining && (
        <Html center position={[side * 0.35, 1.09, 0]} zIndexRange={[4, 3]} style={{ pointerEvents: 'none' }}>
          <span className="heart-name" data-testid={'heart-' + slot} data-grip={grip}
            style={{ backgroundColor: color }}>{name}</span>
        </Html>
      )}
    </group>
  );
}

// Each half sends a small trail of light into its own window.
function Warmth({ clock, still }: { clock: Clock; still: boolean }) {
  const rays = useRef<THREE.Group>(null);
  const lamp = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const t = clock.current.seated;
    if (!rays.current || !lamp.current) return;
    rays.current.visible = t > 0;
    const finish = still ? 1 : 1 - smoothstep(t, 1180, 1970);
    lamp.current.position.y = still ? 3.1 : 6.1 - 3 * smoothstep(t, 0, lightAt);
    lamp.current.intensity = t <= 0 ? 0 : (still ? 13 : 24 - 11 * smoothstep(t, 0, lightAt)) * finish;
    rays.current.children.forEach((child, i) => {
      const spark = child as THREE.Sprite;
      const side = i % 2 ? 1 : -1;
      const index = Math.floor(i / 2);
      const tail = index - 2;
      if (index === 0) {
        spark.position.set(side * 0.3, 6.2, 4.5);
        spark.scale.setScalar(4.7);
        spark.material.opacity = (still ? 0.22 : 0.7 - smoothstep(t, 0, 500) * 0.48) * finish;
      } else if (index === 1) {
        spark.position.set(side * 2, 3, 4.65);
        spark.scale.setScalar(5.1);
        spark.material.opacity = 0.43 * (still ? 1 : smoothstep(t, 230, lightAt)) * finish;
      } else {
        const u = smoothstep(t - tail * 17, 0, lightAt);
        spark.visible = !still && u > 0 && u < 1;
        spark.position.set(side * (0.12 + 1.88 * u + Math.sin(Math.PI * u) * 0.68), 6 - 3 * u, 4.69);
        spark.scale.setScalar((1 - tail / 9) * 0.71);
      }
    });
  });
  return (
    <>
      <pointLight ref={lamp} position={[0, 6.1, 5.9]} distance={8} color="#ffaf51" intensity={0} />
      <group ref={rays} visible={false}>
        {Array.from({ length: 20 }, (_, i) => (
          <sprite key={i} raycast={() => null}>
            <spriteMaterial map={glowMap} color={i < 4 ? '#ffad3d' : '#fff3a0'} transparent
              blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </sprite>
        ))}
      </group>
    </>
  );
}

export function HeartWindow({ frame, viewer, hand, names }: {
  frame: HeartFrame;
  viewer: BuilderSlot;
  hand: Hand;
  names: Record<BuilderSlot, string>;
}) {
  const clock = useRef({ elapsed: 0, lock: 0, seated: 0, rang: false });
  const still = useReducedMotion();
  const approach = useRef<{ start: number; duration: number } | null>(null);

  // Advance both halves on one clock. Start the press on the frame that plays the recording.
  useFrame((_, delta) => {
    const time = clock.current;
    if (!frame.joining) {
      if (approach.current) {
        approach.current = null;
        clock.current = { elapsed: 0, lock: 0, seated: 0, rang: false };
      }
      return;
    }
    const before = time.seated;
    if (!time.lock) {
      const now = performance.now();
      approach.current ??= { start: now, duration: pressDelay(frame.savedAt, Date.now()) };
      const progress = (now - approach.current.start) / approach.current.duration;
      if (progress < 1) {
        time.elapsed = still ? 0 : approachMs * progress;
        return;
      }
      time.lock = cozyAudio.playContact('join', 4);
      time.elapsed = approachMs + (still ? time.lock + 1 : 0);
    } else {
      time.elapsed += Math.min(delta * 1000, 80);
    }
    time.seated = Math.max(0, time.elapsed - approachMs - time.lock);
    const light = still ? 1 : lightAt;
    if (before === 0 && time.seated > 0 && !still && !cozyAudio.isMuted() && !document.hidden) {
      navigator.vibrate?.(16);
    }
    if (!time.rang && time.seated >= light) {
      time.rang = true;
      cozyAudio.playWindowChord();
      frame.onLight();
    }
    const finish = still ? 1200 : 1980;
    if (time.seated >= finish) frame.onFinish();
  }, -2);

  return (
    <>
      {(['A', 'B'] as const).map(slot => frame[slot] !== 'empty' && (
        <Half key={slot} slot={slot} grip={frame[slot]} name={names[slot]} clock={clock}
          hand={viewer === slot ? hand : undefined} joining={frame.joining} lit={frame.lit} still={still} />
      ))}
      {frame.joining && <Warmth clock={clock} still={still} />}
    </>
  );
}
