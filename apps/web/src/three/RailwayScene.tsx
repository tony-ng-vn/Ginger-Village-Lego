import { useLayoutEffect, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, OrthographicCamera, type Group, type Mesh } from 'three';
import { journey, railPose, type RailTile, type Station } from '../lib/railway';
import { cozyAudio } from '../lib/audio';
import { useReducedMotion } from '../lib/useReducedMotion';
import { glowMap } from './Lanterns';
import { WinterVisitor } from './WinterVisitor';
import { engine, landscape, parcel, track, turntable, wheel } from './railwayModels';

const plate = turntable();
const rails = [track(false, false), track(true, false), track(false, true), track(true, true)];
const loco = engine(), rim = wheel(), gift = parcel('#d3213d');
const { smoothstep, lerp } = MathUtils;
const width = 7.6, height = 6.6, center = 1.48;
export const boardAspect = width / height;
export function tileRect(x: number, z: number) {
  return { left: (50 + (x - 2) * 100 / width) + '%',
    top: (50 + ((z - center) * .8 + .06) * 100 / height) + '%',
    width: (100 / width) + '%', height: (80 / height) + '%' };
}

export type Phase = 'building' | 'riding' | 'delivered';
interface Props {
  stop: Station;
  level: number;
  turns: number[];
  visited: number[];
  phase: Phase;
  wide: boolean;
  editing: boolean;
  arrive: () => void;
}

function Turn({ tile, turn, lit }: { tile: RailTile; turn: number; lit: boolean }) {
  const pivot = useRef<Group>(null!);
  const still = useReducedMotion();
  const angle = -turn * Math.PI / 2;
  useLayoutEffect(() => { pivot.current.rotation.y = angle; }, []);
  useFrame(({ invalidate }, dt) => {
    const rotation = pivot.current.rotation;
    const next = still ? angle : MathUtils.damp(rotation.y, angle, 22, Math.min(dt, 1 / 30));
    rotation.y = Math.abs(angle - next) < .001 ? angle : next;
    if (rotation.y !== angle) invalidate();
    pivot.current.position.y = Math.min(.055, Math.abs(next - angle) * .11);
  });
  return <group position={[tile.x, 0, tile.z]}>
    <mesh geometry={plate} receiveShadow>
      <meshStandardMaterial vertexColors roughness={.8} />
    </mesh>
    <group ref={pivot}>
      <mesh geometry={rails[Number(tile.bend) + (lit ? 2 : 0)]} castShadow>
        <meshStandardMaterial vertexColors roughness={.46} />
      </mesh>
    </group>
  </group>;
}

function Halo({ x, y, z, size }: { x: number; y: number; z: number; size: number }) {
  return <sprite position={[x, y, z]} scale={[size, size, 1]}>
    <spriteMaterial map={glowMap} color="#ffb548" transparent opacity={.88} depthWrite={false}
      blending={AdditiveBlending} toneMapped={false} />
  </sprite>;
}

function Train({ stop, visited, phase, wide, arrive }: Props) {
  const still = useReducedMotion();
  const train = useRef<Group>(null!), wheels = useRef<Group>(null!);
  const present = useRef<Mesh>(null!);
  const steam = useRef<Group>(null!);
  const elapsed = useRef(0);
  const lastNote = useRef(0);
  const close = useRef(0);
  const path = useMemo(() => phase === 'building' ? null : journey(stop, visited), [stop, visited, phase]);
  // A still board may only get one frame on resize, before React has rendered again.
  useFrame(({ camera, size, invalidate }, dt) => {
    if (!(camera instanceof OrthographicCamera)) return;
    const active = phase === 'riding' && !still;
    if (active) invalidate();
    const duration = (path?.length ?? 0) / 2.4 + .9;
    const t = phase === 'delivered' || (still && path) ? duration + 1.6 :
      active ? (elapsed.current += Math.min(dt, .065)) : 0;
    const u = MathUtils.clamp((t - .3) / duration, 0, 1);
    // Ease at the platforms and cruise at a constant speed between them.
    const coast = .15;
    const fraction = u < coast ? .5 * u * u / coast :
      u > 1 - coast ? 1 - coast - .5 * (1 - u) ** 2 / coast : u - .5 * coast;
    const d = path ? fraction * path.length / (1 - coast) : 0;
    const { x, z, yaw } = path ? railPose(path, d) : { x: -1, z: stop.start, yaw: 0 };
    const lift = smoothstep(t - duration, .36, 1.06);
    train.current.position.set(x, .126, z);
    train.current.rotation.y = yaw;
    for (const w of wheels.current.children) w.rotation.z = -d / .106;
    const box = present.current;
    box.position.set(lerp(x - .23 * Math.cos(yaw), 5.18, lift),
      lerp(.947, -.073, lift) + Math.sin(lift * Math.PI) * .55,
      lerp(z + .23 * Math.sin(yaw), .212, lift));
    box.rotation.y = lerp(yaw, -.24, lift);
    box.rotation.z = -.41 * Math.sin(lift * Math.PI);
    steam.current.visible = active && u > 0 && u < 1;
    if (steam.current.visible) {
      steam.current.children.forEach((puff, i) => {
        const age = (t * 1.55 + i / 6) % 1;
        const past = railPose(path!, Math.max(0, d - age * 1.05));
        puff.position.set(past.x + .225 * Math.cos(past.yaw) - .11 * age,
          .914 + age * .708, past.z - .225 * Math.sin(past.yaw));
        puff.scale.setScalar(.14 * Math.sin(age * Math.PI));
      });
    }
    const note = Math.floor(d + .1);
    if (active && note > lastNote.current) {
      lastNote.current = note;
      cozyAudio.playTownNote((note - 1) % 21);
    }
    const finish = smoothstep(t - duration, .9, 1.55);
    const zoom = still ? 0 : (close.current = MathUtils.damp(close.current, wide ? 0 : 1, 7, dt))
      * smoothstep(t, 0, .93) * (1 - finish);
    const focusX = lerp(2, x, zoom), focusZ = lerp(center, z, zoom);
    camera.zoom = Math.min(size.width / width, size.height / height) * (1 + 1.18 * zoom);
    camera.position.set(focusX + 3.3 * zoom, .22 + 8 - 2.6 * zoom, focusZ + 6 + 1.6 * zoom);
    camera.lookAt(focusX, .22 + .23 * zoom, focusZ);
    camera.updateProjectionMatrix();
    if (phase === 'riding' && finish === 1) arrive();
  });

  return <>
    <group ref={train}>
      <mesh geometry={loco} castShadow><meshStandardMaterial vertexColors roughness={.45} /></mesh>
      <group ref={wheels}>
        {[-.249, 0, .249].map(x => <mesh key={x} geometry={rim} position={[x, .106, 0]}>
          <meshStandardMaterial vertexColors roughness={.48} />
        </mesh>)}
      </group>
      <pointLight position={[.52, .305, 0]} color="#ffb130" distance={1.55} intensity={.73} />
      <Halo x={.425} y={.39} z={0} size={.62} />
    </group>
    <mesh ref={present} geometry={gift} castShadow><meshStandardMaterial vertexColors /></mesh>
    <group ref={steam}>
      {Array.from({ length: 6 }, (_, i) => <mesh key={i}>
        <sphereGeometry args={[1, 9, 7]} />
        <meshBasicMaterial color="#fffaf1" transparent opacity={.7} depthWrite={false} />
      </mesh>)}
    </group>
  </>;
}

function Table(props: Props) {
  const { stop, turns, level, visited } = props;
  const still = useReducedMotion();
  const invalidate = useThree(state => state.invalidate);
  const { phase, editing } = props;
  useEffect(() => {
    // Wake even if only the game state changed and no mesh props changed.
    invalidate();
    if (still || editing || phase === 'riding') return;
    // Only the animal moves at rest. Turns and rides request their own frames.
    const timer = window.setInterval(() => invalidate(), 1000 / 15);
    return () => window.clearInterval(timer);
  }, [turns, phase, editing, still, invalidate]);
  const base = useMemo(() => landscape(stop.cells, level), [stop, level]);
  useEffect(() => () => base.dispose(), [base]);
  return <>
    <hemisphereLight args={['#9cbfff', '#e2b3c4', 1.05]} />
    <directionalLight position={[-4, 7, 4]} intensity={1.76} color="#ffe2bd" castShadow
      shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8}
      shadow-normalBias={.015} shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
    <directionalLight position={[4, 3, -5]} intensity={1.05} color="#a5c8ff" />
    {[[1.04, -.48], [3.22, -.48], [-1.04, 1.61], [5, 3.94]].map(([x, z]) =>
      <Halo key={x} x={x!} z={z!} y={.23} size={1.5} />)}
    <mesh geometry={base} receiveShadow castShadow>
      <meshStandardMaterial vertexColors roughness={.8} />
    </mesh>
    {stop.tiles.map(tile => <Turn key={tile.id} tile={tile} turn={turns[tile.id]!} lit={visited.includes(tile.id)} />)}
    {[-1, 5].map(x => {
      const z = x < 0 ? stop.start : stop.end;
      return <group key={x} position={[x, 0, z]}>
        <mesh rotation-y={Math.PI / 2} geometry={rails[2]}><meshStandardMaterial vertexColors /></mesh>
        <Halo x={x < 0 ? -.373 : .373} y={.68} z={-.32} size={1.16} />
      </group>;
    })}
    <group position={[4.887, -.077, -.07]} rotation-y={-.48} scale={.387}>
      <WinterVisitor index={level} />
    </group>
    <Train {...props} />
  </>;
}

export function RailwayScene(props: Props & { trip: number }) {
  return <Canvas orthographic shadows dpr={[1, 1.7]} frameloop="demand"
    camera={{ position: [2, 8.22, 7.48], near: .1, far: 42 }} gl={{ alpha: true, antialias: true }}>
    <Table key={props.trip} {...props} />
  </Canvas>;
}
