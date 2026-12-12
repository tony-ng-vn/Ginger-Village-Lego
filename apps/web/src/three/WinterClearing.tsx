import type { BuilderTrack } from './builderTrack';
import type { ActiveEmote } from './builderReaction';
import type { LastPress } from './builderGesture';
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CookieBuilder } from './CookieBuilder';
import { WindowGlow } from './HeartWindow';
import { bookView, frameBook, porchFrame, type SceneFrame } from './coords';
import { DioramaCamera } from './DioramaCamera';

import { Garland, Lantern } from './Lanterns';
import { Fir } from './Fir';
import { Snowbanks } from './Valley';

const pine = '#204649';

// Bake the evergreen rings into one static mesh to keep the clearing cheap on phones.
export function Pines({ lane = false }: { lane?: boolean }) {
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    function cone(x: number, y: number, z: number, radius: number, height: number, color: string) {
      const part = new THREE.CylinderGeometry(radius * 0.08, radius, height, 7);
      part.translate(x, y, z);
      const tint = new THREE.Color(color);
      const colors = new THREE.BufferAttribute(new Float32Array(part.attributes.position!.count * 3), 3);
      for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
      part.setAttribute('color', colors);
      parts.push(part);
    }
    for (let i = 0; i < 70; i++) {
      const angle = i * 2.4;
      const radius = 14 + (i % 4) * 4.2;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      if (lane && z > -12) continue;
      if (z > 0 && (Math.abs(x) < 13 || radius < 18)) continue;
      if (z < 0 && Math.abs(x) < 8 && radius > 17) continue;
      const scale = 0.78 + ((i * 31) % 13) / 14;
      for (let j = 0; j < 4; j++) {
        const y = (0.84 + j * 0.99) * scale - 0.6;
        cone(x, y, z, (1.58 - j * 0.29) * scale, 1.72 * scale, j % 2 ? '#316262' : pine);
        cone(x, y + 0.44 * scale, z, (1.29 - j * 0.21) * scale, 1.44 * scale, '#ecf6ff');
      }
    }
    for (let i = 0; i < 16; i++) {
      const x = (i - 7.5) * 6;
      const height = 4.9 + 1.6 * Math.sin(i * 2.6) + 1.6 * Math.cos(i * 0.72);
      cone(x, height * 0.5 - 1.4, -26 - i % 3, 10, height + 1, '#b4cfeb');
      cone(x, height * 0.84 - 0.68, -26 - i % 3, 4.5, height * 0.41, '#fff9f1');
    }
    const merged = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    return merged;
  }, [lane]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors />
    </mesh>
  );
}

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
  isNight: boolean;
}) {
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
      {finished && isNight && (
        <>
          <pointLight position={[0, 2.3, 6.9]} color="#ffa144" intensity={15} distance={7.5} />
          <WindowGlow clock="doorstep" />
          <directionalLight position={[5, 7, 5]} color="#ffdeb0" intensity={0.57} />
        </>
      )}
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
