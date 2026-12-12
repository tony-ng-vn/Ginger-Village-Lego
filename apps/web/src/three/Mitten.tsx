import { Html, RoundedBox } from '@react-three/drei';
import type { BrickCarry, BuilderSlot } from '@gingerbread/domain';

export const wool = { A: '#b32137', B: '#087973' } as const;

export function Mitt({ slot }: { slot: BuilderSlot }) {
  const color = wool[slot];
  return (
    <group rotation={[0, -0.18, -0.12]}>
      <RoundedBox args={[1.01, 0.84, 0.83]} radius={0.21} smoothness={2} castShadow>
        <meshStandardMaterial color={color} roughness={0.75} />
      </RoundedBox>
      <RoundedBox args={[0.58, 0.39, 0.38]} radius={0.16} smoothness={2}
        position={[-0.4, 0.04, 0.33]} rotation={[0, -0.27, -0.41]} castShadow>
        <meshStandardMaterial color={color} roughness={0.75} />
      </RoundedBox>
      <RoundedBox args={[0.38, 0.93, 0.89]} radius={0.09} smoothness={2} position={[0.48, 0, 0]}>
        <meshStandardMaterial color="#fff3d6" />
      </RoundedBox>
      {[-1, 1].map(side => (
        <mesh key={side} position={[0.09 + side * 0.075, 0.04, 0.423]} rotation={[0, 0, side * -0.56]}>
          <boxGeometry args={[0.065, 0.22, 0.025]} />
          <meshStandardMaterial color="#ffdd94" />
        </mesh>
      ))}
    </group>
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
