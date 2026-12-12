import { Html } from '@react-three/drei';
import type { BrickCarry, BuilderSlot } from '@gingerbread/domain';

import { biscuit, clay, type Bead } from './miniatures';

export const wool = { A: '#b32137', B: '#087973' } as const;

function knit(yarn: string) {
  const parts: Bead[] = [
    [yarn, -.105, 0, -.025, .557, .444, .417],
    [yarn, -.349, -.142, .289, .299, .179, .161, .36],
    ['#fff1d3', .404, 0, 0, .184, .482, .442],
  ];
  for (let i = 0; i < 19; i++) {
    const a = i * Math.PI * 2 / 19;
    parts.push(['#fff6dc', .414, Math.sin(a) * .421, Math.cos(a) * .38, .15, .083, .078]);
  }
  for (const sign of [-1, 1]) {
    parts.push(['#ffefb9', .01 + sign * .066, .052, .39, .035, .124, .029, -sign * .58]);
  }
  return clay(parts);
}
const mittens = { A: knit(wool.A), B: knit(wool.B) };

export function Mitt({ slot }: { slot: BuilderSlot }) {
  return (
    <mesh geometry={mittens[slot]} rotation={[-.15, -.18, -.12]} castShadow>
      <meshStandardMaterial vertexColors map={biscuit} bumpMap={biscuit} bumpScale={.019} roughness={.79} />
    </mesh>
  );
}

export function HandGrip({ slot, width, height, name, grip }: {
  slot: BuilderSlot;
  width: number;
  height: number;
  name?: string;
  grip?: BrickCarry['grip'] | 'decorating';
}) {
  const side = slot === 'A' ? -1 : 1;
  const x = side * (width / 2 + 0.28);
  return (
    <group position={[x, height / 2 - 0.09, 0.13]}>
      <group scale={[side * 0.87, 0.87, 0.87]} rotation={[-0.42, 0, side * 0.2]}>
        <Mitt slot={slot} />
      </group>
      {name && (
        <Html center position={[-side * 0.36, 1.06, -0.24]} zIndexRange={[4, 3]}
          pointerEvents="none" style={{ pointerEvents: 'none' }}>
          <span className="heart-name hand-name" data-grip={grip}
            style={{ backgroundColor: wool[slot] }}>{name}</span>
        </Html>
      )}
    </group>
  );
}
