import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ColorVariantSpec } from '@gingerbread/domain';
import * as THREE from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';
import { studMaterials } from './brickMold';
import { hearthGeometry as geo, recessBack } from './hearthGeometry';

interface HearthProps {
  variant: ColorVariantSpec;
  night: boolean;
  lit: boolean;
  raycast: THREE.Mesh['raycast'];
}

const hotSugar = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const flameBase = -.746;
const settleTime = .64;
const noRaycast = () => null;

function poseFire(elapsed: number, flames: THREE.Group, halo: THREE.MeshBasicMaterial, brightness: number) {
  const rise = THREE.MathUtils.smoothstep(elapsed, 0, .28);
  const bloom = THREE.MathUtils.smoothstep(elapsed, .13, .29) *
    (1 - THREE.MathUtils.smoothstep(elapsed, .29, settleTime));
  const beat = elapsed - settleTime;
  const breath = Math.sin(beat * 7.8) * .036 + Math.sin(beat * 4.3) * .021;
  flames.scale.set(
    .6 + rise * (.4 - breath * .5) + bloom * .08,
    .29 + rise * (.71 + breath) + bloom * .115,
    .83 + rise * .17,
  );
  flames.rotation.z = Math.sin(beat * 5.4) * .045 * rise;
  halo.opacity = brightness * (.43 + .52 * rise + bloom * .22 + breath * rise);
}

function Fire({ ignite, still, night, glow, raycast }: {
  ignite: boolean;
  still: boolean;
  night: boolean;
  glow: THREE.Color;
  raycast: HearthProps['raycast'];
}) {
  const flames = useRef<THREE.Group>(null);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const age = useRef(ignite ? 0 : settleTime);
  const brightness = night ? 1 : .74;

  useLayoutEffect(() => {
    if (still) age.current = settleTime;
    if (flames.current && halo.current) poseFire(age.current, flames.current, halo.current, brightness);
  }, [still, brightness]);

  useFrame((_, delta) => {
    if (still || !flames.current || !halo.current) return;
    age.current += Math.min(delta, .05);
    poseFire(age.current, flames.current, halo.current, brightness);
  });

  return (
    <>
      <mesh geometry={geo.halo} position={[0, -.375, recessBack + .005]} raycast={noRaycast}>
        <meshBasicMaterial ref={halo} color={glow} vertexColors toneMapped={false}
          transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={brightness} />
      </mesh>
      <mesh geometry={geo.embers} material={hotSugar} raycast={raycast} />
      <group name="hearth-fire" ref={flames} position={[0, flameBase, .278]}>
        <mesh geometry={geo.flames} material={hotSugar} raycast={noRaycast} />
      </group>
    </>
  );
}

export function Hearth({ variant, night, lit, raycast }: HearthProps) {
  const still = useReducedMotion();
  const wasLit = useRef(lit);
  const ignite = lit && !wasLit.current && !still;
  useLayoutEffect(() => { wasLit.current = lit; }, [lit]);

  const icing = variant.icingHex ?? '#fff8ec';
  const heat = variant.emissiveHex ?? variant.accentHex;
  const mortar = useMemo(() => new THREE.Color(icing).lerp(new THREE.Color(variant.primaryHex), .7)
    .multiplyScalar(.77), [icing, variant.primaryHex]);
  const glow = useMemo(() => new THREE.Color('#ff571c').lerp(new THREE.Color(heat), .28), [heat]);

  return (
    <group>
      <mesh geometry={geo.mortar} raycast={raycast} receiveShadow>
        <meshStandardMaterial color={mortar} roughness={.88} />
      </mesh>
      <mesh geometry={geo.biscuit} raycast={raycast} castShadow receiveShadow>
        <meshStandardMaterial {...studMaterials.biscuit} color={variant.primaryHex} bumpScale={.012} />
      </mesh>
      <mesh geometry={geo.icing} raycast={raycast} castShadow receiveShadow>
        <meshStandardMaterial {...studMaterials.icing} color={icing} vertexColors={false} bumpScale={.009} />
      </mesh>
      <mesh geometry={geo.stockings} raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.39} />
      </mesh>
      <mesh geometry={geo.recess} raycast={raycast}>
        <meshBasicMaterial vertexColors />
      </mesh>
      <mesh geometry={geo.logs} raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.86} />
      </mesh>
      {lit && <Fire ignite={ignite} still={still} night={night} glow={glow} raycast={raycast} />}
    </group>
  );
}
