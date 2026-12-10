import { useEffect, useRef, type ComponentRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

interface DioramaCameraProps {
  target: [number, number, number];
  minDistance?: number;
  maxDistance?: number;
}

/**
 * Locked 360-degree diorama turntable OrbitControls:
 * - Polar angle clamped between 18° (0.1*PI) and 78° (0.433*PI)
 * - Pan disabled so non-gamers can never drift off the Plot or underground
 * - Smoothly glides target & camera offset when switching focused House in the Village
 */
export function DioramaCamera({
  target,
  minDistance = 10,
  maxDistance = 34,
}: DioramaCameraProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const desiredTarget = useRef(new THREE.Vector3(target[0], target[1], target[2]));
  const initializedRef = useRef(false);

  useEffect(() => {
    desiredTarget.current.set(target[0], target[1], target[2]);
    if (!initializedRef.current && controlsRef.current) {
      controlsRef.current.target.copy(desiredTarget.current);
      controlsRef.current.update();
      initializedRef.current = true;
    }
  }, [target[0], target[1], target[2]]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const delta = Math.min(rawDelta, 0.08);
    const diff = desiredTarget.current.clone().sub(controls.target);
    if (diff.lengthSq() > 0.0004) {
      const move = diff.multiplyScalar(1 - Math.exp(-delta * 6.5));
      controls.target.add(move);
      camera.position.add(move);
      controls.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.85}
      zoomSpeed={0.9}
      minPolarAngle={Math.PI * 0.1}
      maxPolarAngle={Math.PI * 0.433}
      minDistance={minDistance}
      maxDistance={maxDistance}
    />
  );
}
