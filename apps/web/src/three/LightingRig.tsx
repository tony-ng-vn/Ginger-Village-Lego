import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface LightingRigProps {
  isNight: boolean;
  hearthPosition?: [number, number, number] | null;
  centerX?: number;
}

const DAY_SKY = new THREE.Color('#cfe8ff');
const NIGHT_SKY = new THREE.Color('#101935');
const DAY_FOG = new THREE.Color('#d7ecff');
const NIGHT_FOG = new THREE.Color('#121c38');
const DAY_HEMI_SKY = new THREE.Color('#e9f5ff');
const NIGHT_HEMI_SKY = new THREE.Color('#39528f');
const DAY_HEMI_GROUND = new THREE.Color('#e2c9b0');
const NIGHT_HEMI_GROUND = new THREE.Color('#1d1726');
const DAY_DIR_COLOR = new THREE.Color('#fff4df');
const NIGHT_DIR_COLOR = new THREE.Color('#95b7ff');

export function LightingRig({ isNight, hearthPosition = null, centerX = 0 }: LightingRigProps) {
  const { scene } = useThree();
  const nightMixRef = useRef(isNight ? 1 : 0);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const hearthRef = useRef<THREE.PointLight>(null);
  const starsMatRef = useRef<THREE.PointsMaterial>(null);

  const bgColor = useMemo(() => new THREE.Color(isNight ? '#101935' : '#cfe8ff'), []);
  const fogColor = useMemo(() => new THREE.Color(isNight ? '#121c38' : '#d7ecff'), []);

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

  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.08);
    const target = isNight ? 1 : 0;
    // Smooth ~600ms Day <-> Cozy Night transition
    const step = 1 - Math.exp(-delta * 5.2);
    nightMixRef.current += (target - nightMixRef.current) * step;
    const m = nightMixRef.current;

    bgColor.copy(DAY_SKY).lerp(NIGHT_SKY, m);
    fogColor.copy(DAY_FOG).lerp(NIGHT_FOG, m);
    scene.background = bgColor;
    if (scene.fog && scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(fogColor);
    }

    if (hemiRef.current) {
      hemiRef.current.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, m);
      hemiRef.current.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, m);
      hemiRef.current.intensity = THREE.MathUtils.lerp(1.15, 0.55, m);
    }

    if (dirRef.current) {
      dirRef.current.color.copy(DAY_DIR_COLOR).lerp(NIGHT_DIR_COLOR, m);
      dirRef.current.intensity = THREE.MathUtils.lerp(1.45, 0.72, m);
    }

    if (fillRef.current) {
      fillRef.current.intensity = THREE.MathUtils.lerp(0.45, 0.28, m);
    }

    if (starsMatRef.current) {
      const twinkle = 0.85 + Math.sin(clock.getElapsedTime() * 2.2) * 0.15;
      starsMatRef.current.opacity = Math.max(0, m * 0.92 * twinkle);
    }

    if (hearthRef.current) {
      const t = clock.getElapsedTime();
      const flicker = 1 + Math.sin(t * 11) * 0.1 + Math.cos(t * 17.3) * 0.08;
      hearthRef.current.intensity = THREE.MathUtils.lerp(1.2, 5.2, m) * flicker;
    }
  });

  return (
    <>
      <fog attach="fog" args={[isNight ? '#121c38' : '#d7ecff', 42, 130]} />
      <hemisphereLight ref={hemiRef} args={['#e9f5ff', '#e2c9b0', 1.15]} />
      <directionalLight
        ref={dirRef}
        position={[centerX + 16, 26, 18]}
        intensity={1.45}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={2}
        shadow-camera-far={75}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0008}
      />
      <directionalLight
        ref={fillRef}
        position={[centerX - 14, 10, -14]}
        color="#ffdcb0"
        intensity={0.45}
      />
      {hearthPosition && (
        <pointLight
          ref={hearthRef}
          position={[hearthPosition[0], hearthPosition[1] + 0.6, hearthPosition[2] + 0.7]}
          color="#ffaa42"
          intensity={isNight ? 5 : 1.2}
          distance={13}
          decay={1.8}
        />
      )}
      <points position={[centerX, 0, 0]} geometry={starGeo} raycast={() => null}>
        <pointsMaterial
          ref={starsMatRef}
          color="#fff4cc"
          size={0.55}
          transparent
          opacity={isNight ? 0.9 : 0}
          depthWrite={false}
        />
      </points>
    </>
  );
}
