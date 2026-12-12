import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface JuiceBurst {
  readonly id: string;
  readonly kind: 'snap' | 'sparkle' | 'doorbell';
  readonly position: [number, number, number];
  readonly createdAt: number;
  readonly color?: string;
}

interface SingleBurstProps {
  burst: JuiceBurst;
}

function SingleBurst({ burst }: SingleBurstProps) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const duration = burst.kind === 'snap' ? 0.26 : burst.kind === 'doorbell' ? 1.15 : 1.25;

  const particles = useMemo(() => {
    const count = burst.kind === 'snap' ? 6 : burst.kind === 'sparkle' ? 20 : 10;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.25;
      const speed =
        burst.kind === 'snap'
          ? 3.6 + (i % 4) * 0.8
          : burst.kind === 'sparkle'
            ? 2.2 + (i % 5) * 0.65
            : 1.5 + (i % 3) * 0.5;
      const up = burst.kind === 'sparkle' ? 2.4 + (i % 4) * 0.7 : 1.5 + (i % 3) * 0.4;
      const color =
        burst.kind === 'snap'
          ? i % 2 === 0
            ? '#fffaf0'
            : '#ffcf68'
          : burst.kind === 'doorbell'
            ? i % 2 === 0
              ? '#ffbe55'
              : '#fff3c4'
            : ['#ffd966', '#ffffff', '#8be4ff', '#ff8bb3'][i % 4]!;
      return {
        vx: Math.cos(angle) * speed,
        vy: up,
        vz: Math.sin(angle) * speed,
        color,
        size: burst.kind === 'sparkle' ? 0.22 : 0.105,
      };
    });
  }, [burst.id, burst.kind]);

  useFrame(() => {
    const elapsed = (performance.now() - burst.createdAt) / 1000;
    const progress = Math.min(1, Math.max(0, elapsed / duration));
    if (groupRef.current) {
      groupRef.current.children.forEach((child, idx) => {
        const p = particles[idx];
        if (!p) return;
        const t = elapsed;
        child.position.set(
          p.vx * t,
          p.vy * t - 2.6 * t * t,
          p.vz * t,
        );
        const s = Math.max(0.001, (1 - progress) * p.size);
        child.scale.setScalar(s);
        child.rotation.set(t * 5, t * 4, 0);
      });
    }
    if (ringRef.current) {
      const scale = burst.kind === 'snap' ? 0.75 + progress * 1.3 : 0.4 + progress * (burst.kind === 'doorbell' ? 3.2 : 2.1);
      ringRef.current.scale.set(scale, scale, 1);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - progress) * 0.75);
    }
  });

  return (
    <group position={burst.position} raycast={() => null}>
      {/* Piped icing squish ring / warm doorbell chime ring */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[burst.kind === 'snap' ? 0.65 : 0.45, 0.72, 32]} />
        <meshBasicMaterial
          color={
            burst.kind === 'doorbell'
              ? '#ffbe55'
              : burst.kind === 'sparkle'
                ? '#ffe285'
                : burst.color ?? '#fffaf0'
          }
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
        />
      </mesh>
      <group ref={groupRef}>
        {particles.map((p, idx) => (
          <mesh key={idx}>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial color={p.color} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function BakingJuiceLayer({ bursts }: { bursts: readonly JuiceBurst[] }) {
  return (
    <>
      {bursts.map((burst) => (
        <SingleBurst key={burst.id} burst={burst} />
      ))}
    </>
  );
}
