import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, type Group, type Mesh } from 'three';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { makeLandmark } from './landmarks';

export function Landmark({ id, stage = 3, raised = false, reveal = false }: {
  id: string; stage?: number; raised?: boolean; reveal?: boolean;
}) {
  const model = useMemo(() => makeLandmark(id, stage), [id, stage]);
  const root = useRef<Group>(null!);
  const rotor = useRef<Mesh>(null);
  const age = useRef(reveal ? 0 : 1);
  const still = useReducedMotion();

  useEffect(() => () => {
    model.fixed?.dispose();
    model.moving?.dispose();
    model.glass?.dispose();
  }, [model]);

  useFrame(({ clock, gl }, delta) => {
    if (raised) return;
    if (age.current < 1) {
      age.current = still ? 1 : Math.min(1, age.current + delta * 1.35);
      const t = age.current;
      const settle = Math.sin(t * Math.PI) ** 2;
      root.current.scale.y = MathUtils.smoothstep(t, 0, .74) + .053 * settle;
      root.current.scale.x = root.current.scale.z = .92 + .08 * MathUtils.smoothstep(t, 0, .54);
      gl.shadowMap.needsUpdate = true;
    }
    const part = rotor.current;
    if (!part) return;
    const time = still ? 0 : clock.elapsedTime;
    switch (model.motion) {
      case 'sails': part.rotation.z = -.43 * time; break;
      case 'hands': part.rotation.z = .22 - time * .105; break;
      case 'float': part.position.y = model.pivot[1] + .23 * Math.sin(time * 1.74); break;
      case 'swing': part.rotation.x = -.16 + .14 * Math.cos(time * 1.91); break;
      case 'turn': part.rotation.y = Math.sin(time * .57) * .49; break;
      case 'flames': part.scale.y = 1 + Math.sin(12 * time) * .017; break;
    }
  });

  return (
    <group visible={!raised} ref={root}>
      {model.fixed && <mesh geometry={model.fixed} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={.4} />
      </mesh>}
      {model.moving && <mesh ref={rotor} position={model.pivot} geometry={model.moving}>
        <meshStandardMaterial vertexColors roughness={.32} />
      </mesh>}
      {model.glass && <mesh geometry={model.glass}>
        <meshStandardMaterial vertexColors transparent opacity={.27} depthWrite={false} roughness={.13} />
      </mesh>}
    </group>
  );
}
