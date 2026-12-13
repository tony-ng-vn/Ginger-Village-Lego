import { Suspense, useLayoutEffect, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { AdditiveBlending, OrthographicCamera, SRGBColorSpace, TextureLoader, type Group } from 'three';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { housePlans } from '../lib/housePlans';
import { useReducedMotion } from '../lib/useReducedMotion';
import { glowMap } from './Lanterns';
import { lots, townModel, locomotive } from './townModel';
import { WinterVisitor } from './WinterVisitor';

function Halo({ size }: { size: number }) {
  return <sprite scale={[size, size, 1]} renderOrder={2}>
    <spriteMaterial map={glowMap} color="#ffb031" transparent depthWrite={false} blending={AdditiveBlending} />
  </sprite>;
}

function Home({ index, lit, sketch }: { index: number; lit: boolean; sketch: boolean }) {
  const [x, z] = lots[index]!;
  const map = useLoader(TextureLoader, '/plans/' + housePlans[index]!.id + '.webp');
  map.colorSpace = SRGBColorSpace;
  return (
    <group position={[x, .31, z]}>
      {/* Offset toward the camera so the snow cannot cut through the illustrated porches. */}
      <sprite position={[0, .86, 1.15]} scale={[7.5, 6.14, 1]} center-y={.226} renderOrder={1}>
        <spriteMaterial map={map} toneMapped={false} transparent opacity={sketch ? .47 : 1} depthWrite={false} />
      </sprite>
      {lit && [-1, 1].map(side => (
        <group position={[side * .69, .83, .68]} key={side}>
          <Halo size={2.53} />
        </group>
      ))}
    </group>
  );
}

function Train({ radius }: { radius: number }) {
  const engine = useMemo(locomotive, []);
  useEffect(() => () => engine.dispose(), [engine]);
  const pivot = useRef<Group>(null!);
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    pivot.current.rotation.y = still ? .25 : .25 - clock.elapsedTime * .28;
  });
  return (
    <group ref={pivot}>
      <mesh geometry={engine} position={[0, .12, radius - .98]} castShadow>
        <meshStandardMaterial vertexColors roughness={.56} />
      </mesh>
    </group>
  );
}

interface TownProps {
  gifts: boolean[];
  homes: number[];
  next?: number;
  level: number;
  playing?: number;
}

function Island({ gifts, homes, next, level, playing }: TownProps) {
  const { size, camera, invalidate } = useThree();
  const occupied = useMemo(() => next === undefined ? homes : [...homes, next], [homes, next]);
  const train = homes.includes(housePlans.findIndex(plan => plan.id === 'express'));
  const radius = Math.max(10, ...occupied.map(n => Math.hypot(...lots[n]!) + (train ? 4.4 : 3.3)));
  const base = useMemo(() => townModel(radius, occupied, train, gifts), [radius, occupied, train, gifts]);
  useEffect(() => () => base.dispose(), [base]);
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return;
    camera.zoom = Math.min(size.width / (radius * 2 + 2.4), size.height / (radius * 1.24 + 7.4));
    camera.lookAt(0, 1.14, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, radius, invalidate]);
  return (
    <>
      <hemisphereLight args={['#f2f2ff', '#e3bcff', 1.69]} />
      <directionalLight position={[-10, 20, 8]} intensity={2.1} color="#fff5ec" castShadow
        shadow-camera-left={-23} shadow-camera-right={23} shadow-camera-top={23} shadow-camera-bottom={-23}
        shadow-normalBias={.045} shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <mesh geometry={base} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={.78} />
      </mesh>
      {train && <Train radius={radius} />}
      <group position={[0, 6.58, .85]}><Halo size={4} /></group>
      {[-1, 1].map(side => (
        <group key={side} position={[side * 2.07, 2.42, 4.49]}><Halo size={3.1} /></group>
      ))}
      {occupied.map(i => <Suspense key={i} fallback={null}>
        <Home index={i} sketch={i === next} lit={i === playing} />
      </Suspense>)}
      {Array.from({ length: level }, (_, i) => {
        const x = (i - (level - 1) / 2) * 2.18;
        return <group key={i} position={[x, .04, Math.sqrt((radius - 2.9) ** 2 - x ** 2)]}
          rotation={[0, -.048 * x, 0]} scale={1.14}>
          <WinterVisitor index={i} />
        </group>;
      })}
    </>
  );
}

export function TownScene(props: TownProps) {
  const fallback = <img alt="" src={'/plans/' + housePlans[props.next ?? 0]!.id + '.webp'} />;
  const still = useReducedMotion();
  return <CanvasErrorBoundary fallback={fallback}>
    <Canvas orthographic shadows dpr={[1, 1.7]} frameloop={still ? 'demand' : 'always'}
      fallback={fallback} camera={{ position: [0, 36, 46], far: 112 }} gl={{ alpha: true, antialias: true }}>
      <Island {...props} />
    </Canvas>
  </CanvasErrorBoundary>;
}
