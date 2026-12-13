import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';
import { glowMap } from './Lanterns';

const samples = 50;
const { smoothstep, lerp } = THREE.MathUtils;

// Trace a pair of curls in the rising air, then let them drift apart.
function halfCurl() {
  const path = new THREE.CurvePath<THREE.Vector2>();
  path.add(new THREE.CubicBezierCurve(
    new THREE.Vector2(0, 0), new THREE.Vector2(.33, .38),
    new THREE.Vector2(.96, .64), new THREE.Vector2(.96, 1.12),
  ));
  path.add(new THREE.CubicBezierCurve(
    new THREE.Vector2(.96, 1.12), new THREE.Vector2(.96, 1.68),
    new THREE.Vector2(.29, 1.85), new THREE.Vector2(0, 1.27),
  ));
  return Array.from({ length: samples }, (_, i) => path.getPoint(i / (samples - 1)));
}

const curl = halfCurl();

export function Steam({ cocoa = false }: { cocoa?: boolean }) {
  const elapsed = useRef(0);
  const still = useReducedMotion();
  const cloud = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * samples), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(8 * samples), 4));
    return geo;
  }, []);
  // The points receive an external geometry, so the owner must release both attributes.
  useEffect(() => () => cloud.dispose(), [cloud]);
  useFrame((_, dt) => {
    if (still) return;
    const t = elapsed.current += Math.min(dt, .06);
    const positions = cloud.getAttribute('position');
    const colors = cloud.getAttribute('color');
    const phase = t % (cocoa ? 9.5 : 15);
    for (let i = 0; i < samples * 2; i++) {
      const side = i < samples ? -1 : 1;
      const index = i % samples;
      const u = index / (samples - 1);
      const born = smoothstep(t, u * 1.65, u * 1.65 + .26);
      const flow = t * 2.6 - u * 5.43;
      const steam = .14 * Math.sin(flow) + .056 * Math.sin(flow * 1.93 + side);
      const drift = u * (steam + .37 * Math.sin(t * .77 - u * 1.63));
      const shape = smoothstep(phase, u * .77 + .42, u * .77 + 1.2) * (1 - smoothstep(phase, 2.95, 4.5));
      const bend = curl[index]!;
      const rise = smoothstep(phase, 1, 4.5) * .93;
      const x = drift + side * lerp(.085, bend.x, shape);
      const y = lerp(u * 3.2, .44 + bend.y + rise, shape);
      const z = (cocoa ? .38 : .32) * side * (1 - smoothstep(u, 0, .62)) + .054 * steam;
      positions.setXYZ(i, cocoa ? x * .31 : x, cocoa ? y * .42 : y, z);
      const density = lerp((1 - u) * .156, .178, shape) * born;
      colors.setXYZW(i, 1, .925, .85, density);
    }
    positions.needsUpdate = colors.needsUpdate = true;
  });
  if (still) return null;
  return (
    <points geometry={cloud} frustumCulled={false} raycast={() => null}>
      <pointsMaterial size={cocoa ? .75 : 1.83} vertexColors map={glowMap}
        transparent depthWrite={false} toneMapped={false} />
    </points>
  );
}
