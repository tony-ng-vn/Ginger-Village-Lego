import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { PublicHouse } from '@gingerbread/domain';
import { getPixelTexture } from '../lib/pixelTextures';
import { cottage, displayBricks, planForRoom, landmarkStage } from '../lib/housePlans';
import { Landmark } from './plans/Landmark';
import { SettledStuds } from './StudParts';
import { groupStuds } from './studGroups';
import { BrickMesh } from './BrickMesh';
import { VillageLens, type Shutter } from './VillageLens';
import { DioramaCamera } from './DioramaCamera';
import { Pines } from './WinterClearing';
import { LightingRig } from './LightingRig';
import { Snowfall } from './Snowfall';
import { BakingJuiceLayer } from './BakingJuice';
import type { JuiceBurst } from '../lib/bursts';
import { getVillageHousePlacement } from './coords';

interface VillageSceneProps {
  frame: { top: number; bottom: number };
  houses: readonly PublicHouse[];
  focusedIndex: number;
  offset: number;
  shot: number | null;
  shutter: Shutter;
  onSelectHouse: (index: number) => void;
  isNight: boolean;
  bursts: readonly JuiceBurst[];
}

function SnowyBaseplate({ isFocused, onClick }: { isFocused: boolean; onClick: () => void }) {
  const snowTex = useMemo(() => getPixelTexture('snow_ground', '#F2F8FF', '#DCEBFF', '#FFFFFF', 4, 4), []);
  return (
    <group onClick={onClick}>
      <mesh position={[0, -0.35, 0]} receiveShadow>
        <boxGeometry args={[17.2, 0.7, 17.2]} />
        <meshStandardMaterial map={snowTex} roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.57, 0]}>
        <boxGeometry args={[17.36, 0.32, 17.36]} />
        <meshStandardMaterial color={isFocused ? '#914525' : '#5a4035'} />
      </mesh>
    </group>
  );
}

function VillageLaneDecor({
  count, offset,
  isNight,
}: {
  count: number;
  offset: number;
  isNight: boolean;
}) {
  const snowTex = useMemo(() => getPixelTexture('snow_ground', '#ECF5FF', '#D5E6FA', '#FFFFFF', 24, 16), []);
  const pineTex = useMemo(() => getPixelTexture('pine_foliage', '#266141', '#D93644', '#F4FAFF', 1, 1), []);

  const laneProps = useMemo(() => {
    const lanterns: [number, number, number][] = [];
    const trees: [number, number, number, number][] = [];
    for (let i = 0; i < count; i += 1) {
      const { position } = getVillageHousePlacement(offset + i);
      lanterns.push([position[0] + 10.5, -0.75, position[2] + 9.2]);
      trees.push([position[0] - 11.2, -0.75, position[2] - 8.5, 1.15]);
      trees.push([position[0] + 10.8, -0.75, position[2] - 9.4, 0.92]);
    }
    return { lanterns, trees };
  }, [count, offset]);

  const groundWidth = Math.max(120, count * 28 + 80);

  return (
    <group raycast={() => null}>
      {/* Wide snowy winter ground plane */}
      <mesh position={[getVillageHousePlacement(offset + (count - 1) / 2).position[0], -0.75, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[groundWidth, 120]} />
        <meshStandardMaterial map={snowTex} roughness={0.92} />
      </mesh>

      {/* Cozy glowing Village lane lanterns */}
      {laneProps.lanterns.map(([lx, ly, lz], idx) => (
        <group key={`lantern-${idx}`} position={[lx, ly, lz]}>
          <mesh position={[0, 0.18, 0]} castShadow>
            <boxGeometry args={[0.58, 0.36, 0.58]} />
            <meshStandardMaterial color="#422832" />
          </mesh>
          <mesh position={[0, 1.3, 0]} castShadow>
            <boxGeometry args={[0.22, 2.6, 0.22]} />
            <meshStandardMaterial color="#2a3142" roughness={0.7} />
          </mesh>
          <mesh position={[0, 2.75, 0]}>
            <boxGeometry args={[0.56, 0.65, 0.56]} />
            <meshStandardMaterial
              color="#ffe6a8"
              emissive="#ffbe4f"
              emissiveIntensity={isNight ? 2.1 : 0.25}
            />
          </mesh>
          <mesh position={[0, 3.18, 0]}>
            <boxGeometry args={[0.76, 0.22, 0.76]} />
            <meshStandardMaterial color="#fffaf0" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Background snowy evergreen pines */}
      {laneProps.trees.map(([tx, ty, tz, scale], idx) => (
        <group key={`tree-${idx}`} position={[tx, ty, tz]} scale={scale}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <boxGeometry args={[0.6, 1.4, 0.6]} />
            <meshStandardMaterial color="#6e3f24" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.9, 0]} castShadow>
            <boxGeometry args={[2.5, 1.25, 2.5]} />
            <meshStandardMaterial map={pineTex} roughness={0.8} />
          </mesh>
          <mesh position={[0, 3.05, 0]} castShadow>
            <boxGeometry args={[1.85, 1.15, 1.85]} />
            <meshStandardMaterial map={pineTex} roughness={0.8} />
          </mesh>
          <mesh position={[0, 4.0, 0]} castShadow>
            <boxGeometry args={[1.15, 0.95, 1.15]} />
            <meshStandardMaterial map={pineTex} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Cottage({ house, isNight, lifted }: { house: PublicHouse; isNight: boolean; lifted: boolean }) {
  const plan = planForRoom(house.placedBricks);
  const progress = useMemo(() => plan === cottage ? 0 : landmarkStage(house.placedBricks), [plan, house.placedBricks]);
  const { groups, individual } = useMemo(() => groupStuds(displayBricks(plan, house.placedBricks)),
    [plan, house.placedBricks]);
  return (
    <>
      <SettledStuds groups={groups} lifted={lifted} />
      {progress > 0 && <Landmark id={plan.id} stage={progress} raised={lifted} />}
      {individual.map(brick => (
        <BrickMesh
          key={brick.brickId}
          brickKind={brick.brickKind}
          grid={brick.grid}
          rotation={brick.rotation}
          colorVariant={brick.colorVariant}
          layer={brick.layer}
          roofLifted={lifted}
          isNight={isNight}
        />
      ))}
    </>
  );
}

export function VillageScene({
  frame,
  houses,
  focusedIndex, offset, shot, shutter,
  onSelectHouse,
  isNight,
  bursts,
}: VillageSceneProps) {
  const safeIndex = Math.max(0, Math.min(focusedIndex, Math.max(0, houses.length - 1)));
  const focusedPlacement = useMemo(
    () => getVillageHousePlacement(offset + safeIndex),
    [safeIndex, offset],
  );

  const tall = planForRoom(houses[safeIndex]?.placedBricks ?? []) !== cottage;
  const cameraTarget: [number, number, number] = [
    focusedPlacement.position[0],
    tall ? 7.35 : 3.7,
    focusedPlacement.position[2] + 0.5,
  ];

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{
        position: [focusedPlacement.position[0] + 13, 12.5, focusedPlacement.position[2] + 18],
        fov: 40,
        near: 0.5,
        far: 200,
      }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%' }}
    >
      <LightingRig
        isNight={isNight}
        hearthPosition={[focusedPlacement.position[0], 2.8, focusedPlacement.position[2] + 1.7]}
        centerX={focusedPlacement.position[0]}
        centerZ={focusedPlacement.position[2]}
      />
      <group position={[focusedPlacement.position[0], 0, focusedPlacement.position[2]]}>
        <Pines lane />
        {isNight && <pointLight position={[0, 4, 7]} color="#ffb658" intensity={62} distance={11} />}
      </group>
      <Snowfall
        count={280}
        spreadX={48}
        spreadZ={42}
        height={24}
        centerX={focusedPlacement.position[0]}
        isNight={isNight}
      />
      {shot === null
        ? <DioramaCamera tall={tall} target={cameraTarget} villageFrame={frame} minDistance={12} maxDistance={85} />
        : <VillageLens frame={frame} placement={focusedPlacement} tall={tall} shot={shot} shutter={shutter} />}
      <VillageLaneDecor offset={offset} count={houses.length} isNight={isNight} />

      {houses.map((house, idx) => {
        const { position, yaw } = getVillageHousePlacement(offset + idx);
        const isFocused = idx === safeIndex;
        return (
          <group key={house.publicId} position={position} rotation={[0, yaw, 0]}>
            <SnowyBaseplate isFocused={isFocused} onClick={() => { if (shot === null) onSelectHouse(idx); }} />
            <group onClick={event => {
              event.stopPropagation();
              if (shot === null && !isFocused && event.delta < 7) onSelectHouse(idx);
            }}>
              <Cottage house={house} isNight={isNight} lifted={isFocused && shot === 2} />
            </group>
            {shot === null && !isFocused && (
              <Html center position={[0, 12, 0]} distanceFactor={28}>
                <button
                  type="button"
                  className="village-house-pin"
                  onClick={() => { if (shot === null) onSelectHouse(idx); }}
                >
                  {house.title}
                </button>
              </Html>
            )}
          </group>
        );
      })}

      <BakingJuiceLayer bursts={bursts} />
    </Canvas>
  );
}
