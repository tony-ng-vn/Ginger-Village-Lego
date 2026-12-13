import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';
import { WinterVisitor } from './WinterVisitor';
import { glowMap } from './Lanterns';
import { gatePose, walkSeconds } from './welcome';

export function GateVisitor({ index, ring }: { index: number; ring: number }) {
  const root = useRef<Group>(null!);
  const animal = useRef<Group>(null!);
  const shadow = useRef<Mesh>(null!);
  const elapsed = useRef(0);
  const again = useRef(false);
  const still = useReducedMotion();
  useLayoutEffect(() => {
    // A second ring during the approach should never teleport the animal.
    if (elapsed.current >= walkSeconds) {
      again.current = true;
      elapsed.current = 0;
    }
  }, [ring]);
  useFrame((_, delta) => {
    if (elapsed.current >= walkSeconds) return;
    const time = still ? walkSeconds : Math.min(walkSeconds, elapsed.current + Math.min(.05, delta));
    elapsed.current = time;
    const { x, y, z, yaw } = gatePose(time, again.current);
    root.current.position.set(x, -.724, z);
    animal.current.position.y = y;
    animal.current.rotation.y = yaw;
    shadow.current.scale.setScalar(2.56 - y * 1.14);
  });
  return <group ref={root}>
    <mesh ref={shadow} rotation-x={-Math.PI / 2}>
      <planeGeometry />
      <meshBasicMaterial transparent map={glowMap} color="#241733" depthWrite={false} opacity={.62} />
    </mesh>
    <group ref={animal}>
      <WinterVisitor index={index} walking />
    </group>
  </group>;
}
