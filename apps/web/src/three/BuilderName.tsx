import { useMemo, useRef, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Group, Vector3 } from 'three';
import type { BrickCarry, BuilderSlot } from '@gingerbread/domain';
import type { BuilderTrack } from './builderTrack';
import { wool } from './Mitten';

function aboveHat(point: Vector3, { feet, base }: BuilderTrack) {
  return point.set(feet.x, feet.y + base.size * (2.58 - .16 * feet.bend), feet.z);
}

export function BuilderName({ track, slot, name, grip, guide, heart = false }: {
  track: BuilderTrack;
  slot: BuilderSlot;
  name: string;
  grip: BrickCarry['grip'] | 'ready';
  guide?: RefObject<Group>;
  heart?: boolean;
}) {
  const label = useRef<Group>(null);
  // Html projects its parent as soon as it mounts, before the first frame.
  const start = useMemo(() => aboveHat(new Vector3(), track), [track]);
  // Read the builder's finished pose after the boots move and before projection.
  useFrame(() => {
    if (!label.current) return;
    const point = label.current.position;
    // Follow the shared drag without pulling the builder off the snow.
    if (guide?.current?.visible) {
      point.copy(guide.current.position);
      point.y += 1.16;
    } else aboveHat(point, track);
  }, -.5);

  return (
    <group ref={label} position={start}>
      <Html center zIndexRange={[4, 3]} pointerEvents="none" style={{ pointerEvents: 'none' }}>
        <span className={heart ? 'heart-name' : 'heart-name hand-name'} data-grip={grip}
          data-testid={heart ? 'heart-' + slot : undefined}
          style={{ backgroundColor: wool[slot] }}>{name}</span>
      </Html>
    </group>
  );
}
