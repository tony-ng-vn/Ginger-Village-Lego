import type { BuilderTrack } from './builderTrack';
import type { ActiveEmote } from './builderReaction';
import type { LastPress } from './builderGesture';
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CookieBuilder } from './CookieBuilder';
import { WindowGlow } from './HeartWindow';
import { bookView, frameBook, porchFrame, type SceneFrame } from './coords';
import { DioramaCamera } from './DioramaCamera';

import { Garland, Lantern } from './Lanterns';
import { Fir } from './Fir';
import { Snowbanks } from './Valley';

export function WinterClearing({
  footsteps,
  reactions,
  press,
  rear,
  tracks,
  redHolding,
  tealHolding,
  finished = false,
  paired = false,
  away,
  beforeGarden = false,
  lightingHeart,
  isNight,
}: {
  footsteps: boolean;
  press: LastPress;
  reactions: readonly ActiveEmote[];
  rear: boolean;
  tracks: { A: BuilderTrack; B: BuilderTrack };
  redHolding: boolean;
  tealHolding: boolean;
  finished?: boolean;
  paired?: boolean;
  away?: 'A' | 'B';
  beforeGarden?: boolean;
  lightingHeart: boolean;
  isNight: boolean;
}) {
  const welcome = finished && isNight;
  return (
    <>
      <Snowbanks />
      <group rotation={[0, rear ? Math.PI : 0, 0]}>
        <Garland press={press} />
        {[-1, 1].map(side => (
          <group key={side}>
            <group position={[side * 4.98, 0, -5.8]}>
              <Lantern />
              <pointLight position={[0, 2.15, .17]} color="#ff9d38" intensity={25} distance={6.2} />
            </group>
            <group position={[side * 6.8, .03, -7.3]}><Fir height={5.6} /></group>
            <group position={[side * 4.05, .09, -8.9]}><Fir height={3.39} /></group>
            <group position={[side * 8.87, .32, -2.72]}><Fir height={5.86} /></group>
            <group position={[side * 9.22, .44, 1.31]}><Fir height={3.67} /></group>
            <group position={[side * 9.4, .35, 5.6]}><Fir height={6.85} /></group>
          </group>
        ))}
      </group>
      <pointLight position={[1.2, 5.25, 8.75]} color="#ffb674" intensity={isNight ? 44 : 26} distance={14} />
      <pointLight position={[0, 2.3, 6.9]} color="#ffa144" intensity={welcome ? 15 : 0} distance={7.5} />
      <directionalLight position={[5, 7, 5]} color="#ffdeb0" intensity={welcome ? .57 : 0} />
      {welcome && <WindowGlow clock="doorstep" />}
      {/* The heart and the doorstep each supply the same moving light.
          Reserve its slot between scenes to avoid recompiling every material. */}
      {!welcome && !lightingHeart && <pointLight position={[0, -20, 0]} intensity={0} distance={1} />}
      {(['A', 'B'] as const).map(slot => (slot === 'A' || paired) && (
        <CookieBuilder key={slot} paired={paired && !away} away={away === slot} track={tracks[slot]}
          reaction={reactions.find(e => e.actorSlot === slot)}
          footsteps={footsteps} press={press} rear={rear} partnerHolding={slot === 'A' ? tealHolding : redHolding}
          finished={finished} beforeGarden={beforeGarden} />
      ))}
    </>
  );
}

// Keep the active studs between the header and the book, including after a phone turns.
export function BookCamera({ section, rear = false, joining, space, decorating, tall = false }: {
  tall?: boolean;
  section: number;
  rear?: boolean;
  joining?: boolean;
  space?: SceneFrame;
  decorating: boolean;
}) {
  const { camera, size } = useThree();
  const yard = decorating ? space : undefined;
  const view = useMemo(() => bookView(section, size.width, size.height, yard, tall),
    [section, size.width, size.height, yard, tall]);
  const { height, distance } = view;
  const welcome = section === 5 && !decorating ? space : undefined;
  const far = welcome ? porchFrame(distance, size.width, size.height, welcome, 0, tall).distance : distance;
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    // A rotation after the walk should keep the front door in view.
    const pose = welcome
      ? { ...view, ...porchFrame(distance, size.width, size.height, welcome, 7, tall) }
      : view;
    frameBook(camera, pose, rear, size.width, size.height);
  }, [camera, view, rear, size.width, size.height, distance, welcome, tall]);

  return (
    <DioramaCamera
      key={section}
      tall={tall}
      welcome={welcome && { frame: welcome, distance }}
      heart={joining === undefined ? undefined : space}
      joining={joining}
      target={[0, height, 0]}
      minDistance={distance * 0.75}
      maxDistance={far * 1.45}
    />
  );
}
