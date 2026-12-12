import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SnowfallProps {
  count?: number;
  spreadX?: number;
  spreadZ?: number;
  height?: number;
  centerX?: number;
  isNight?: boolean;
}

interface FlakeData {
  x: number;
  y: number;
  z: number;
  speed: number;
  driftPhase: number;
  driftAmp: number;
  scale: number;
}

export function Snowfall({
  count = 260,
  spreadX = 36,
  spreadZ = 36,
  height = 24,
  centerX = 0,
  isNight = false,
}: SnowfallProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const activeCount = reducedMotion ? Math.min(60, count) : count;

  const flakes = useMemo<FlakeData[]>(() => {
    const arr: FlakeData[] = [];
    // Deterministic pseudo-random flake distribution
    let seed = 1337;
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < count; i += 1) {
      arr.push({
        x: (nextRand() - 0.5) * spreadX,
        y: nextRand() * height,
        z: (nextRand() - 0.5) * spreadZ,
        speed: 0.9 + nextRand() * 1.4,
        driftPhase: nextRand() * Math.PI * 2,
        driftAmp: 0.35 + nextRand() * 0.6,
        scale: 0.05 + nextRand() * 0.092,
      });
    }
    return arr;
  }, [count, spreadX, spreadZ, height]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const delta = Math.min(rawDelta, 0.05);
    const t = reducedMotion ? 0 : clock.getElapsedTime();
    const speedFactor = reducedMotion ? 0 : 1;

    for (let i = 0; i < activeCount; i += 1) {
      const f = flakes[i];
      if (!f) continue;
      f.y -= f.speed * delta * speedFactor;
      if (f.y < 0.2) {
        f.y = height;
      }
      const x = centerX + f.x + Math.sin(t * 0.7 + f.driftPhase) * f.driftAmp;
      const z = f.z + Math.cos(t * 0.5 + f.driftPhase) * f.driftAmp * 0.7;

      dummy.position.set(x, f.y, z);
      dummy.scale.setScalar(f.scale);
      dummy.rotation.set(0, t * 0.5 + f.driftPhase, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, activeCount]}
      frustumCulled={false}
      raycast={() => null}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial
        color={isNight ? '#e8f3ff' : '#ffffff'}
        transparent
        opacity={isNight ? 0.85 : 0.92}
      />
    </instancedMesh>
  );
}
