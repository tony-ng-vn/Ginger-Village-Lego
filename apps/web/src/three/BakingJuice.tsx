import { useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { burstMs, type JuiceBurst } from '../lib/bursts';
import { snapContact, snapGrainCount, snapGrainHeight } from './snapContact';

interface SingleBurstProps {
  burst: JuiceBurst;
}

const snapGrainGeometry = new THREE.OctahedronGeometry(0.5);
const snapGrainMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
const snapGlintGeometry = new THREE.CircleGeometry(0.5, 4);
const snapGlintMaterial = new THREE.MeshBasicMaterial({
  color: '#ffd190',
  transparent: true,
  opacity: 0.88,
  depthWrite: false,
  toneMapped: false,
});
const grainPose = new THREE.Object3D();
const grainColor = new THREE.Color();
const ignoreRaycast = () => null;

// Mount during the approach. The mesh sets its press in the earlier frame callback.
export function SnapBurst({ press, base, x, z }: {
  press: RefObject<{ seated: boolean; start: number; lockMs: number }>;
  base: { w: number; d: number };
  x: number;
  z: number;
}) {
  const grainRef = useRef<THREE.InstancedMesh>(null);
  const glintRef = useRef<THREE.Mesh>(null);
  const contact = useRef<ReturnType<typeof snapContact> | null>(null);

  useFrame(({ camera }) => {
    const mesh = grainRef.current;
    const glint = glintRef.current;
    const seat = press.current;
    if (!mesh || !glint || !seat?.seated) return;
    if (contact.current && !mesh.visible) return;

    if (!contact.current) {
      // Pick the facing stud once so a moving camera cannot drag the grains across the brick.
      contact.current = snapContact(
        base, camera.position.x - x, camera.position.z - z,
      );
      const edge = contact.current.glint;
      glint.position.set(edge.x, 0, edge.z);
      glint.rotation.y = edge.yaw;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      contact.current.grains.forEach((grain, i) => {
        mesh.setColorAt(i, grainColor.set(grain.color));
      });
    }

    const duration = burstMs.snap / 1000;
    const elapsed = THREE.MathUtils.clamp((performance.now() - seat.start - seat.lockMs) / 1000, 0, duration);
    const progress = elapsed / duration;
    const glintSize = 1 - THREE.MathUtils.smoothstep(progress, 0.06, 0.35);
    glint.visible = glintSize > 0;
    glint.scale.set(0.27 * Math.sqrt(glintSize), 0.11 * glintSize, 1);

    const grainSize = 1 - THREE.MathUtils.smoothstep(progress, 0.3, 0.96);
    mesh.visible = grainSize > 0;
    if (mesh.visible) {
      contact.current.grains.forEach((grain, i) => {
        grainPose.position.set(
          grain.x + grain.vx * elapsed,
          snapGrainHeight(grain.y, grain.lift, elapsed),
          grain.z + grain.vz * elapsed,
        );
        grainPose.rotation.set(i + elapsed * 7, i * 2 + elapsed * 9, elapsed * 4);
        grainPose.scale.setScalar(grain.size * grainSize);
        grainPose.updateMatrix();
        mesh.setMatrixAt(i, grainPose.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh
        ref={grainRef}
        args={[snapGrainGeometry, snapGrainMaterial, snapGrainCount]}
        frustumCulled={false}
        visible={false}
        raycast={ignoreRaycast}
      />
      <mesh ref={glintRef} geometry={snapGlintGeometry} material={snapGlintMaterial} visible={false} raycast={ignoreRaycast} />
    </>
  );
}

function SingleBurst({ burst }: SingleBurstProps) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const duration = burstMs[burst.kind] / 1000;

  const particles = useMemo(() => {
    const count = burst.kind === 'sparkle' ? 20 : 10;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.25;
      const speed = burst.kind === 'sparkle' ? 2.2 + (i % 5) * 0.65 : 1.5 + (i % 3) * 0.5;
      const up = burst.kind === 'sparkle' ? 2.4 + (i % 4) * 0.7 : 1.5 + (i % 3) * 0.4;
      const color =
        burst.kind === 'doorbell'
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
      const scale = 0.4 + progress * (burst.kind === 'doorbell' ? 3.2 : 2.1);
      ringRef.current.scale.set(scale, scale, 1);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - progress) * 0.75);
    }
  });

  return (
    <group position={burst.position} raycast={() => null}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[0.45, 0.72, 32]} />
        <meshBasicMaterial
          color={burst.kind === 'doorbell' ? '#ffbe55' : '#ffe285'}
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
      {bursts.map(burst => <SingleBurst key={burst.id} burst={burst} />)}
    </>
  );
}
