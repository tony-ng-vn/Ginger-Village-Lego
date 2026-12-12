import type { PartnerHand } from '../lib/usePartnerHand';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { EmoteKind, GridCoord } from '@gingerbread/domain';
import { useReducedMotion } from '../lib/useReducedMotion';
import { studToWorldCenter } from './coords';

export interface ActiveSpotPing {
  readonly pingId: string;
  readonly grid: GridCoord;
  readonly label?: string;
  readonly createdAtMs: number;
}

export interface ActiveFloatingEmote {
  readonly emoteId: string;
  readonly emote: EmoteKind;
  readonly actorName: string;
  readonly createdAtMs: number;
}

const EMOTE_META: Record<EmoteKind, { label: string; bg: string }> = {
  wave: { label: 'Hi!', bg: '#ffd166' },
  sparkle: { label: 'Sparkle!', bg: '#a0e7e5' },
  cheer: { label: 'Yay!', bg: '#ff9ebb' },
  heart: { label: 'Love it!', bg: '#ff758f' },
  cocoa: { label: 'Cocoa!', bg: '#d4a373' },
};

interface PartnerMittensProps {
  cursor: PartnerHand;
  partnerName: string;
  activeEmotes: readonly ActiveFloatingEmote[];
}

export function PartnerMittens({ cursor, partnerName, activeEmotes }: PartnerMittensProps) {
  const groupRef = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();
  const targetPos = useMemo(() => new THREE.Vector3(0, 3.2, 0), []);
  const desired = useMemo(() => new THREE.Vector3(), []);

  if (cursor.grid) {
    const [wx, wy, wz] = studToWorldCenter(cursor.grid);
    targetPos.set(wx, wy + 1.9, wz);
  }

  useFrame(({ clock }, rawDelta) => {
    if (!groupRef.current) return;
    const delta = Math.min(rawDelta, 0.08);
    const t = reducedMotion ? 0 : clock.getElapsedTime();
    desired.copy(targetPos).y += Math.sin(t * 3.5) * 0.18;
    groupRef.current.position.lerp(desired, reducedMotion ? 1 : 1 - Math.exp(-delta * 10));
    groupRef.current.rotation.y = Math.sin(t * 1.8) * 0.25;
  });

  if (!cursor.grid && !activeEmotes.length) return null;

  return (
    <group ref={groupRef} position={[targetPos.x, targetPos.y, targetPos.z]} raycast={() => null}>
      {/* Left cozy knitted pixel mitten */}
      <group position={[-0.45, 0, 0]} rotation={[0.25, 0.2, 0.18]}>
        <mesh castShadow>
          <boxGeometry args={[0.42, 0.56, 0.26]} />
          <meshStandardMaterial color="#d9383a" roughness={0.75} />
        </mesh>
        <mesh position={[0.24, -0.05, 0]}>
          <boxGeometry args={[0.18, 0.24, 0.22]} />
          <meshStandardMaterial color="#d9383a" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.32, 0]}>
          <boxGeometry args={[0.48, 0.18, 0.3]} />
          <meshStandardMaterial color="#fffaf0" roughness={0.85} />
        </mesh>
      </group>
      {/* Right cozy knitted pixel mitten */}
      <group position={[0.45, 0, 0]} rotation={[0.25, -0.2, -0.18]}>
        <mesh castShadow>
          <boxGeometry args={[0.42, 0.56, 0.26]} />
          <meshStandardMaterial color="#d9383a" roughness={0.75} />
        </mesh>
        <mesh position={[-0.24, -0.05, 0]}>
          <boxGeometry args={[0.18, 0.24, 0.22]} />
          <meshStandardMaterial color="#d9383a" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.32, 0]}>
          <boxGeometry args={[0.48, 0.18, 0.3]} />
          <meshStandardMaterial color="#fffaf0" roughness={0.85} />
        </mesh>
      </group>
      <Html center position={[0, 0.72, 0]} distanceFactor={18} style={{ pointerEvents: 'none' }}>
        <div className="mitten-name-pill">{partnerName}</div>
      </Html>
      {activeEmotes.map((em, idx) => {
        const meta = EMOTE_META[em.emote];
        return (
          <Html
            key={em.emoteId}
            center
            position={[0, 1.45 + idx * 0.6, 0]}
            distanceFactor={16}
            style={{ pointerEvents: 'none' }}
          >
            <div className="floating-emote-badge" style={{ backgroundColor: meta.bg }}>
              {meta.label}
            </div>
          </Html>
        );
      })}
    </group>
  );
}

export function SpotPingBeacon({ ping }: { ping: ActiveSpotPing }) {
  const reducedMotion = useReducedMotion();
  const [wx, wy, wz] = studToWorldCenter(ping.grid);
  const ringRef = useRef<THREE.Mesh>(null);
  const poleRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = reducedMotion ? 0 : clock.getElapsedTime();
    if (ringRef.current) {
      const s = 0.9 + Math.sin(t * 6) * 0.25;
      ringRef.current.scale.set(s, s, 1);
    }
    if (poleRef.current) {
      poleRef.current.position.y = Math.sin(t * 5) * 0.22;
      poleRef.current.rotation.y = t * 2.2;
    }
  });

  return (
    <group position={[wx, wy, wz]} raycast={() => null}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
        <ringGeometry args={[0.38, 0.64, 20]} />
        <meshBasicMaterial color="#ff595e" side={THREE.DoubleSide} transparent opacity={0.9} />
      </mesh>
      <group ref={poleRef}>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 1.6, 8]} />
          <meshStandardMaterial color="#d9383a" emissive="#ff595e" emissiveIntensity={0.65} />
        </mesh>
        <mesh position={[0, 1.9, 0]}>
          <boxGeometry args={[0.36, 0.36, 0.36]} />
          <meshStandardMaterial color="#fffaf0" emissive="#ffd166" emissiveIntensity={0.8} />
        </mesh>
      </group>
      <Html center position={[0, 2.55, 0]} distanceFactor={16} style={{ pointerEvents: 'none' }}>
        <div className="spot-ping-tag">{ping.label || 'Put one here!'}</div>
      </Html>
    </group>
  );
}
