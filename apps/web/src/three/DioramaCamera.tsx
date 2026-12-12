import { useLayoutEffect, useMemo, useRef, type ComponentRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useReducedMotion } from '../lib/useReducedMotion';
import { frameVillage, porchFrame, type SceneFrame } from './coords';
import * as THREE from 'three';

interface DioramaCameraProps {
  target: [number, number, number];
  villageFrame?: SceneFrame;
  heart?: boolean;
  welcome?: { distance: number; frame: SceneFrame };
  minDistance?: number;
  maxDistance?: number;
}

// Orbit the cottage without letting a drag pan away from the lot.
export function DioramaCamera({
  target,
  villageFrame,
  heart = false,
  welcome,
  minDistance = 10,
  maxDistance = 34,
}: DioramaCameraProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, size } = useThree();
  const move = useMemo(() => new THREE.Vector3(), []);
  const reduced = useReducedMotion();
  const desiredTarget = useRef(new THREE.Vector3(target[0], target[1], target[2]));
  const initializedRef = useRef(false);
  const walk = useRef(0);
  const previousView = useRef<THREE.Vector3 | null>(null);
  const windowView = useMemo(() => {
    const available = 1 - Math.min(0.58, (size.height <= 560 ? 139 : 231) / size.height);
    const distance = Math.max(16.8, 16.8 * size.height / size.width, 12.8 / available);
    const focus = new THREE.Vector3(0, 4.95, 4);
    return { focus, eye: new THREE.Vector3(0, 0.22, 0.976).multiplyScalar(distance).add(focus) };
  }, [size.width, size.height]);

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
    if (welcome && walk.current < 7 && camera instanceof THREE.PerspectiveCamera) {
      walk.current = reduced ? 7 : Math.min(7, walk.current + delta);
      const pose = porchFrame(welcome.distance, size.width, size.height, welcome.frame, walk.current);
      camera.position.setFromSphericalCoords(pose.distance, Math.PI / 2 - pose.pitch, pose.yaw)
        .add(controls.target);
      camera.setViewOffset(size.width, size.height, 0, pose.offset, size.width, size.height);
      controls.update();
      return;
    }
    if (heart || previousView.current) {
      // Return to the angle the player chose before looking up at the window.
      previousView.current ??= camera.position.clone();
      const eye = heart ? windowView.eye : previousView.current;
      const t = reduced ? 1 : 1 - Math.exp(-delta * 7.8);
      controls.target.lerp(heart ? windowView.focus : desiredTarget.current, t);
      camera.position.lerp(eye, t);
      camera.lookAt(controls.target);
      if (!heart && camera.position.distanceToSquared(eye) < 0.001) previousView.current = null;
      return;
    }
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
      enabled={!heart}
      onStart={() => { walk.current = 7; }}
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
