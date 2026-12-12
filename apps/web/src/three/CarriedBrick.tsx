import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, Vector3 } from 'three';
import { BRICK_CATALOG_BY_KIND, type BlueprintTarget } from '@gingerbread/domain';
import { HOVER_HEIGHT } from '../lib/brickFeedback';
import { BrickMesh } from './BrickMesh';
import { gridToWorldCenter } from './coords';

export type Hand = MutableRefObject<{
  x: number;
  y: number;
  dragging: boolean;
  aligned: boolean;
} | null>;

export function CarriedBrick({ hand, target, puzzle, isNight, onPlace }: {
  hand: Hand;
  target: BlueprintTarget;
  puzzle: boolean;
  isNight: boolean;
  onPlace: (target: BlueprintTarget) => void;
}) {
  const ref = useRef<Group>(null);
  const elapsed = useRef(0);
  const still = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
  const origin = useMemo(() => new Vector3(...gridToWorldCenter(
    target.grid, footprint, target.requiredRotation,
  )), [target, footprint]);
  const desired = useMemo(() => new Vector3(), []);
  const inverted = useMemo(() => origin.clone().negate(), [origin]);

  useFrame(({ camera, size }, delta) => {
    const group = ref.current;
    if (!group) return;
    const pointer = hand.current;
    const free = pointer?.dragging && !pointer.aligned;
    // In a puzzle both sockets stay empty until the player chooses one.
    group.visible = !puzzle || Boolean(pointer?.dragging);
    if (!group.visible) return;
    const first = elapsed.current === 0;
    elapsed.current += Math.min(delta, 0.05);
    const travel = still || pointer?.dragging ? 1 : 1 - (1 - Math.min(1, elapsed.current / 0.26)) ** 3;
    desired.copy(origin);
    desired.y += HOVER_HEIGHT;
    if (pointer && (free || travel < 1)) {
      // Project onto a plane facing the camera so the brick stays above the fingertip at any zoom.
      const depth = desired.project(camera).z;
      desired.set(
        (pointer.x - size.left) * 2 / size.width - 1,
        1 - (pointer.y - size.top - 32) * 2 / size.height,
        depth,
      ).unproject(camera);
      if (!free) {
        desired.lerp(origin, travel);
        desired.y += travel * HOVER_HEIGHT + Math.sin(travel * Math.PI) * 0.95;
      }
    }
    const blend = first || still || !pointer?.dragging ? 1 : 1 - Math.exp(-delta * 38);
    group.position.lerp(desired, blend);
    const tilt = still ? 0 : free ? 1 : 1 - travel;
    group.rotation.z += (tilt * 0.12 - group.rotation.z) * blend;
    group.rotation.y += (tilt * -0.18 - group.rotation.y) * blend;
  });

  return (
    <group ref={ref} position={origin}>
      <group position={inverted}>
        <BrickMesh brickKind={target.brickKind} layer={target.layer} grid={target.grid}
          rotation={target.requiredRotation} colorVariant={target.defaultColorVariant}
          isNight={isNight} onClick={(event) => {
            event.stopPropagation();
            if (event.delta < 7) onPlace(target);
          }} />
      </group>
    </group>
  );
}
