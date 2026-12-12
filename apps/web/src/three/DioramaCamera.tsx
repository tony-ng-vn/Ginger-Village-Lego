import { useLayoutEffect, useMemo, useRef, type ComponentRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { frameVillage } from './coords';
import * as THREE from 'three';

interface DioramaCameraProps {
  target: [number, number, number];
  villageFrame?: { top: number; bottom: number };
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
  villageFrame,
  minDistance = 10,
  maxDistance = 34,
}: DioramaCameraProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, size } = useThree();
  const move = useMemo(() => new THREE.Vector3(), []);
  const reduced = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const desiredTarget = useRef(new THREE.Vector3(target[0], target[1], target[2]));
  const initializedRef = useRef(false);

  useLayoutEffect(() => {
    desiredTarget.current.set(target[0], target[1], target[2]);
    if (!initializedRef.current && controlsRef.current) {
      controlsRef.current.target.copy(desiredTarget.current);
      controlsRef.current.update();
      initializedRef.current = true;
    }
  }, [target[0], target[1], target[2]]);

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!villageFrame || !controls || !(camera instanceof THREE.PerspectiveCamera)) return;
    const { top, bottom } = villageFrame;
    frameVillage(camera, controls.target, size.width, size.height, top, bottom);
    controls.update();
  }, [camera, size.width, size.height, villageFrame]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const delta = Math.min(rawDelta, 0.08);
    move.subVectors(desiredTarget.current, controls.target);
    if (move.lengthSq() > 0.0004) {
      move.multiplyScalar(reduced ? 1 : 1 - Math.exp(-delta * 6.5));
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
      enableDamping={!reduced}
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
