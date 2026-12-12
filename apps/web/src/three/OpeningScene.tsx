import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, Group, OrthographicCamera, PointLight, Sprite } from 'three';
import { BRICK_CATALOG_BY_KIND } from '@gingerbread/domain';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { useReducedMotion } from '../lib/useReducedMotion';
import { BuilderTrack } from './builderTrack';
import { builderAt } from './builderWalk';
import { CookieBuilder } from './CookieBuilder';
import { glowMap } from './Lanterns';
import { opening, openingFrame } from './opening';
import { Snowfall } from './Snowfall';
import { StudBrick } from './StudParts';

function Stage({ still }: { still: boolean }) {
  const { camera, size } = useThree();
  const tracks = useMemo(() => [new BuilderTrack(-1), new BuilderTrack(1)] as const, []);
  const press = useMemo(() => ({ slot: 'A' as const, time: -Infinity }), []);
  const pieces = useRef<Group>(null!);
  const shadows = useRef<Group>(null!);
  const lamp = useRef<PointLight>(null!);
  const warmth = useRef<Sprite>(null!);
  const [lit, setLit] = useState(still);
  const elapsed = useRef(0);
  const frame = openingFrame(size.width, size.height);

  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return;
    const { width, height } = size;
    camera.position.set(0, 2.2, 15);
    camera.lookAt(0, 0, 0);
    camera.zoom = frame.zoom;
    camera.setViewOffset(width, height, width / 2 - frame.center, height / 2 - frame.floor, width, height);
    camera.updateProjectionMatrix();
  }, [camera, size, frame.zoom, frame.center, frame.floor]);

  useFrame((_, dt) => {
    elapsed.current += Math.min(.07, dt);
    const cue = opening(elapsed.current, still);
    const now = performance.now();
    const burning = cue.glow > .01;
    if (lit !== burning) {
      setLit(burning);
      if (burning) press.time = now;
    }
    tracks.forEach((track, index) => {
      const load = index ? cue.right : cue.left;
      const half = pieces.current.children[index]!;
      half.position.copy(load.position);
      half.rotation.set(0, load.turn, load.roll);
      half.scale.setScalar(cue.scale);
      track.carry('window', load, now);
      const feet = builderAt(load, track.base);
      shadows.current.children[index]!.position.set(feet.x, -.01, feet.z);
    });
    lamp.current.intensity = .55 + cue.glow * 4.8 + cue.pulse * 4.3;
    warmth.current.material.opacity = cue.glow * .34 + cue.pulse * .52;
    warmth.current.scale.setScalar(2.3 + cue.pulse);
    warmth.current.position.y = 1 + cue.lift * .082;
  }, -3);

  return (
    <>
      <hemisphereLight args={['#fff3e7', '#ffc0ab', 1.53]} />
      <directionalLight position={[-5, 7, 5]} color="#ffe1b4" intensity={2.56} />
      <directionalLight position={[6, 5, -3]} color="#bddeff" intensity={2.1} />
      <pointLight ref={lamp} position={[0, 1.39, 1.8]} color="#ffb13e" distance={5} />
      <group ref={shadows}>
        {tracks.map(track => (
          <sprite key={track.base.side} scale={[3.6, .73, 1]}>
            <spriteMaterial map={glowMap} color="#28112b" transparent depthWrite={false} opacity={.82} />
          </sprite>
        ))}
      </group>
      {tracks.map(track => (
        <CookieBuilder key={track.base.side} track={track} press={press} portrait />
      ))}
      <group ref={pieces}>
        {(['heart_left', 'heart_right'] as const).map(kind => (
          <group key={kind}>
            <StudBrick kind={kind} width={2} variant={BRICK_CATALOG_BY_KIND[kind].colorVariants[0]!} night={lit} />
          </group>
        ))}
      </group>
      <sprite ref={warmth} position={[0, 1, 1.67]}>
        <spriteMaterial map={glowMap} color="#ffb236" transparent blending={AdditiveBlending}
          toneMapped={false} depthWrite={false} />
      </sprite>
      <group scale={.45} position={[0, -1, 0]}>
        <Snowfall count={260} spreadX={size.width * 2.5 / frame.zoom} height={size.height * 2.6 / frame.zoom}
          spreadZ={16} centerX={(size.width / 2 - frame.center) * 2.2 / frame.zoom} isNight />
      </group>
    </>
  );
}

export function OpeningScene({ paused }: { paused: boolean }) {
  const still = useReducedMotion();
  return (
    <div className="cover-stage" aria-hidden="true">
      <CanvasErrorBoundary fallback={null}>
        <Canvas orthographic camera={{ near: .1, far: 55 }} dpr={[1, 1.75]}
          gl={{ alpha: true, antialias: true }} frameloop={still || paused ? 'demand' : 'always'}>
          <Stage still={still} />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
