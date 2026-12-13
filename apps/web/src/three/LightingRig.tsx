import { useReducedMotion } from '../lib/useReducedMotion';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { alpineSky } from './alpineSky';
import { Valley } from './Valley';
import * as THREE from 'three';

// A dark lamp contributes zero to direct illumination. Skip the physical
// material work on fragments outside its radius as well as when it is off.
// Match only unguarded calls so a hot reload cannot add a second check.
// A different Three shader layout falls back to the original calculation.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll(
  /^([ \t]*)RE_Direct\( directLight,/gm, '$1if (any(notEqual(directLight.color, vec3(0.0)))) RE_Direct( directLight,',
);

interface LightingRigProps {
  evening?: boolean;
  isNight: boolean;
  hearthPosition?: [number, number, number] | null;
  centerX?: number;
  centerZ?: number;
  movingShadows?: boolean;
}

const DAY_SKY = new THREE.Color('#77bce1');
const NIGHT_SKY = new THREE.Color('#101935');
const DAY_FOG = new THREE.Color('#ffe4c9');
const NIGHT_FOG = new THREE.Color('#354873');
const DAY_HEMI_SKY = new THREE.Color('#e0f3ff');
const NIGHT_HEMI_SKY = new THREE.Color('#6d87c9');
const DAY_HEMI_GROUND = new THREE.Color('#ffd8c1');
const NIGHT_HEMI_GROUND = new THREE.Color('#513951');
const DAY_DIR_COLOR = new THREE.Color('#ffe9c3');
const NIGHT_DIR_COLOR = new THREE.Color('#b3ceff');

export function LightingRig({ evening, isNight, hearthPosition = null, centerX = 0, centerZ = 0, movingShadows = false }: LightingRigProps) {
  const { scene, gl } = useThree();
  const nightMixRef = useRef(isNight ? 1 : evening ? .6 : 0);
  const dusk = useMemo(() => new THREE.Uniform(0), []);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const hearthRef = useRef<THREE.PointLight>(null);
  const starsMatRef = useRef<THREE.PointsMaterial>(null);

  const focus = useMemo(() => new THREE.Object3D(), []);
  const sky = useRef<THREE.Mesh>(null);
  const gradient = useMemo(() => ({
    night: { value: 0 },
    seconds: { value: 0 },
    horizon: { value: new THREE.Color() },
    zenith: { value: new THREE.Color() },
  }), []);
  const reduced = useReducedMotion();

  // A scene commit may add or remove casters. Camera motion and snow alone never do.
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = movingShadows;
    gl.shadowMap.needsUpdate = true;
  });

  // Crisp twinkling starfield dome for Cozy Night
  const starGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = 180;
    const positions = new Float32Array(count * 3);
    let seed = 4201;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < count; i += 1) {
      const theta = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.42;
      const r = 68 + rand() * 18;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r * 0.72 + 12;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useFrame(({ clock, camera }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.08);
    const target = isNight ? 1 : evening ? .6 : 0;
    // Smooth ~600ms Day <-> Cozy Night transition
    const step = reduced ? 1 : 1 - Math.exp(-delta * 5.2);
    nightMixRef.current += (target - nightMixRef.current) * step;
    const m = nightMixRef.current;
    dusk.value = evening ? (1 - m) / .4 : 0;

    gradient.night.value = m;
    gradient.seconds.value = reduced ? 0 : clock.elapsedTime;
    gradient.zenith.value.copy(DAY_SKY).lerp(NIGHT_SKY, m);
    gradient.horizon.value.copy(DAY_FOG).lerp(NIGHT_FOG, m);
    sky.current?.position.copy(camera.position);
    if (scene.fog instanceof THREE.Fog) {
      // A phone needs a longer lens distance. Only haze the land beyond the board.
      const distance = camera.position.distanceTo(focus.position);
      scene.fog.near = distance + 7;
      scene.fog.far = distance + 40;
      scene.fog.color.copy(gradient.horizon.value);
    }

    if (hemiRef.current) {
      hemiRef.current.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, m);
      hemiRef.current.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, m);
      hemiRef.current.intensity = evening ? 1.15 : THREE.MathUtils.lerp(1.42, 0.82, m);
    }

    if (dirRef.current) {
      if (evening) dirRef.current.color.set('#ffe0bb');
      else dirRef.current.color.copy(DAY_DIR_COLOR).lerp(NIGHT_DIR_COLOR, m);
      dirRef.current.intensity = evening ? 3.1 - m * 1.5 : THREE.MathUtils.lerp(1.95, 0.84, m);
    }

    if (fillRef.current) {
      fillRef.current.intensity = evening ? 1.44 : THREE.MathUtils.lerp(0.88, 0.55, m);
    }

    if (starsMatRef.current) {
      const twinkle = reduced ? 1 : 0.85 + Math.sin(clock.getElapsedTime() * 2.2) * 0.15;
      starsMatRef.current.opacity = Math.max(0, m * 0.92 * twinkle);
    }

    if (hearthRef.current && hearthPosition) {
      const t = clock.getElapsedTime();
      const flicker = reduced ? 1 : 1 + Math.sin(t * 11) * 0.1 + Math.cos(t * 17.3) * 0.08;
      hearthRef.current.intensity = THREE.MathUtils.lerp(1.2, 5.2, m) * flicker;
    }
  });

  return (
    <>
      <fog attach="fog" args={[isNight ? '#354873' : '#ffe4c9', 42, 130]} />
      <primitive object={focus} position={[centerX, 2, centerZ]} />
      {evening ? <Suspense fallback={null}><Valley dusk={dusk} /></Suspense> : (
      <mesh ref={sky} raycast={() => null} renderOrder={-1}>
        <sphereGeometry args={[140, 32, 20]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={gradient}
          vertexShader={`
            varying vec3 aim;
            void main() {
              aim = normal;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={alpineSky}
        />
      </mesh>
      )}
      <hemisphereLight ref={hemiRef} args={['#e0f3ff', '#ffd8c1', 1.15]} />
      <directionalLight
        ref={dirRef}
        target={focus}
        position={[centerX - 15, 26, centerZ + 13]}
        intensity={1.45}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={2}
        shadow-camera-far={75}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-normalBias={0.022}
        shadow-bias={-0.00026}
      />
      <directionalLight
        ref={fillRef}
        target={focus}
        position={[centerX + 14, 9, centerZ - 14]}
        color="#c2e6ff"
        intensity={0.45}
      />
      {/* Keep the same lighting program when the fire catches. */}
      <pointLight
        ref={hearthRef}
        position={hearthPosition ?? [0, -20, 0]}
        color="#ffaa42"
        intensity={hearthPosition ? (isNight ? 5 : 1.2) : 0}
        distance={13}
        decay={1.8}
      />
      {!evening && <points position={[centerX, 0, 0]} geometry={starGeo} raycast={() => null}>
        <pointsMaterial
          ref={starsMatRef}
          color="#fff4cc"
          fog={false}
          size={0.55}
          transparent
          opacity={isNight ? 0.9 : 0}
          depthWrite={false}
        />
      </points>}
    </>
  );
}
