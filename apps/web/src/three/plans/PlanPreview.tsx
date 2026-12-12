import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { MathUtils, OrthographicCamera, type Group } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CanvasErrorBoundary } from '../../components/CanvasErrorBoundary';
import { cottage, planBook, type HousePlan } from '../../lib/housePlans';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { BrickMesh } from '../BrickMesh';
import { groupStuds } from '../studGroups';
import { SettledStuds } from '../StudParts';
import { Landmark } from './Landmark';

const snow = new RoundedBoxGeometry(14.4, .53, 14.7, 4, .24);
const cookie = new RoundedBoxGeometry(14.25, .64, 14.6, 4, .24);

function Miniature({ plan, angle }: { plan: HousePlan; angle: MutableRefObject<number> }) {
  const { camera, size } = useThree();
  const model = useRef<Group>(null!);
  const still = useReducedMotion();
  const { groups, individual } = useMemo(() => groupStuds(planBook(plan).map((t, i) => ({
    ...t, brickId: t.targetId, colorVariant: t.defaultColorVariant, rotation: t.requiredRotation,
    placedBy: t.kit, placedAtSeq: i + 1,
  }))), [plan]);

  useLayoutEffect(() => {
    if (camera instanceof OrthographicCamera) {
      camera.zoom = Math.min(size.width / 22, size.height / (plan === cottage ? 17 : 21.5));
      camera.updateProjectionMatrix();
    }
    angle.current = -.42;
    model.current.rotation.y = angle.current;
  }, [camera, size, angle, plan]);
  useFrame(({ clock }, dt) => {
    const target = angle.current + (still ? 0 : .12 * Math.sin(clock.elapsedTime * .59));
    model.current.rotation.y = still ? target : MathUtils.damp(model.current.rotation.y, target, 17, dt);
  });
  return (
    <group ref={model} position={[0, plan === cottage ? -3.85 : -5.65, 0]} rotation={[.32, -.42, 0]}>
      <mesh position={[0, -.26, 0]} geometry={snow} receiveShadow><meshStandardMaterial color="#fffafa" /></mesh>
      <mesh position={[0, -.52, 0]} geometry={cookie}><meshStandardMaterial color="#a85429" /></mesh>
      <SettledStuds groups={groups} />
      {plan !== cottage && <Landmark id={plan.id} />}
      {individual.map(brick => <BrickMesh key={brick.brickId} {...brick} isNight />)}
      <pointLight position={[0, 5.4, 6.9]} color="#ffbe75" intensity={22} distance={10} />
      <pointLight position={[0, 2.2, 7.1]} color="#ff963f" intensity={12} distance={8} />
    </group>
  );
}

export function PlanPreview({ plan }: { plan: HousePlan }) {
  const angle = useRef(-.42);
  const start = useRef({ x: 0, angle: 0 });
  const picture = <img src={'/plans/' + plan.id + '.webp'} alt={plan.style} />;
  return (
    <div className="plan-model" tabIndex={0} role="group" aria-label={plan.name + '. Drag or use arrow keys to turn.'}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        angle.current += event.key === 'ArrowLeft' ? -.35 : .35;
      }}
      onPointerDown={event => {
        if (!event.isPrimary) return;
        start.current = { x: event.clientX, angle: angle.current };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          angle.current = start.current.angle + (event.clientX - start.current.x) * .015;
        }
      }}>
      <CanvasErrorBoundary fallback={picture}>
        <Canvas orthographic shadows fallback={picture} dpr={[1, 1.65]} gl={{ alpha: true, antialias: true }}
          camera={{ position: [0, 0, 33], near: .1, far: 72 }}>
          <hemisphereLight args={['#fff6fe', '#ffe1c9', 1.56]} />
          <directionalLight position={[-7, 10, 6]} color="#fff1db" intensity={2.75} castShadow
            shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-normalBias={.035}
            shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-bottom={-12} shadow-camera-top={12} />
          <directionalLight position={[5, 8, -5]} color="#c8dfff" intensity={1.62} />
          <Miniature plan={plan} angle={angle} />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
