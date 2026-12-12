import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DataTexture, LinearFilter, MathUtils, type MeshBasicMaterial } from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';

const { smoothstep } = MathUtils;

// Each sash casts four panes. Their edges soften and spread across the snow.
function lightMap() {
  const width = 192;
  const height = 80;
  const pixels = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const depth = 1 - (row + .5) / height;
    const fade = smoothstep(depth, .07, .28) * (1 - smoothstep(depth, .67, .98));
    const crossbar = smoothstep(Math.abs(depth - .5), .015, .095);
    const blur = .08 + depth * .19;
    for (let col = 0; col < width; col++) {
      const x = 10 * Math.abs((col + .5) / width - .5);
      const distance = Math.abs(x - 2 - .65 * depth) / (1 + .55 * depth);
      const edge = 1 - smoothstep(distance, .87 - blur, .87 + blur);
      const mullion = smoothstep(distance, .01, blur);
      const light = fade * edge * (.15 + .85 * crossbar * mullion) * (1 - .43 * depth);
      const offset = (row * width + col) * 4;
      pixels[offset] = 255;
      pixels[offset + 1] = 255;
      pixels[offset + 2] = 255;
      pixels[offset + 3] = Math.round(255 * light);
    }
  }
  const texture = new DataTexture(pixels, width, height);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function LightOnSnow({ joining }: { joining: boolean }) {
  const map = useMemo(lightMap, []);
  useEffect(() => () => map.dispose(), [map]);
  const still = useReducedMotion();
  const material = useRef<MeshBasicMaterial>(null!);
  const age = useRef(joining && !still ? 0 : 1);
  useFrame((_, delta) => {
    if (age.current === 1) return;
    age.current = still ? 1 : Math.min(1, age.current + delta * 2.5);
    material.current.opacity = .7 * smoothstep(age.current, 0, 1);
  });

  return (
    <mesh position={[0, .037, 5.8]} rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={-3.5} raycast={() => null}>
      <planeGeometry args={[10, 3.6]} />
      <meshBasicMaterial ref={material} map={map} color="#ffcd73" transparent opacity={.7}
        depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
