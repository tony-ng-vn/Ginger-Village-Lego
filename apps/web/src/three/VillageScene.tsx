import { useMemo } from 'react';
import { BoxGeometry } from 'three';
import { Canvas } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { PublicHouse } from '@gingerbread/domain';
import { getPixelTexture } from '../lib/pixelTextures';
import { publicModel, publicPlan } from '../lib/publicModel';
import { cottage } from '../lib/housePlans';
import { Landmark } from './plans/Landmark';
import { SettledStuds } from './StudParts';
import { groupStuds } from './studGroups';
import { BrickMesh } from './BrickMesh';
import { VillageLens, type Shutter } from './VillageLens';
import { DioramaCamera } from './DioramaCamera';
import { GateVisitor } from './GateVisitor';
import { SnowLane, FrontGarden } from './SnowLane';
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
  welcome?: { index: number; ring: number };
  bursts: readonly JuiceBurst[];
}

const top = new BoxGeometry(17.2, .7, 17.2);
const edge = new BoxGeometry(17.36, .32, 17.36);

function SnowyBaseplate({ isFocused, onClick }: { isFocused: boolean; onClick: () => void }) {
  const snowTex = useMemo(() => getPixelTexture('snow_ground', '#F2F8FF', '#DCEBFF', '#FFFFFF', 4, 4), []);
  return (
    <group onClick={onClick}>
      <mesh geometry={top} position={[0, -0.35, 0]} receiveShadow>
        <meshStandardMaterial map={snowTex} roughness={0.85} />
      </mesh>
      <mesh geometry={edge} position={[0, -0.57, 0]}>
        <meshStandardMaterial color={isFocused ? '#914525' : '#5a4035'} />
      </mesh>
    </group>
  );
}

function Cottage({ house, isNight, lifted }: { house: PublicHouse; isNight: boolean; lifted: boolean }) {
  const { placedBricks, picturePlan } = house;
  const { plan, stage: progress, groups, individual } = useMemo(() => {
    const model = publicModel({ placedBricks, picturePlan });
    return { plan: model.plan, stage: model.stage, ...groupStuds(model.bricks) };
  }, [placedBricks, picturePlan]);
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
  bursts, welcome,
}: VillageSceneProps) {
  const safeIndex = Math.max(0, Math.min(focusedIndex, Math.max(0, houses.length - 1)));
  const focusedPlacement = useMemo(
    () => getVillageHousePlacement(offset + safeIndex),
    [safeIndex, offset],
  );

  const shown = houses[safeIndex];
  const tall = !!shown && publicPlan(shown) !== cottage;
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
      <SnowLane offset={offset} count={houses.length} />

      {houses.map((house, idx) => {
        const { position, yaw } = getVillageHousePlacement(offset + idx);
        const isFocused = idx === safeIndex;
        return (
          <group key={house.publicId} position={position} rotation={[0, yaw, 0]}>
            <FrontGarden night={isNight} />
            {isFocused && welcome && <>
              <GateVisitor index={welcome.index} ring={welcome.ring} />
              {isNight && <pointLight position={[1.1, 2.7, 13.6]} color="#ffe7bb" intensity={12} distance={6} />}
            </>}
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
