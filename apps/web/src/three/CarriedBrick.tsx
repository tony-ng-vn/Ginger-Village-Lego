import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Box3, Group, Vector3 } from 'three';
import { BRICK_CATALOG_BY_KIND, type BlueprintTarget } from '@gingerbread/domain';
import { HOVER_HEIGHT } from '../lib/brickFeedback';
import { BrickMesh } from './BrickMesh';
import { carryPoint, gridToWorldCenter } from './coords';

export type Hand = MutableRefObject<{
  x: number;
  y: number;
  bookTop: number;
  pickedAt: number;
  releasedAt: number | null;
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
  const lastHand = useRef<Hand['current']>(null);
  const still = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
  const origin = useMemo(() => new Vector3(...gridToWorldCenter(
    target.grid, footprint, target.requiredRotation,
  )), [target, footprint]);
  const bounds = useMemo(() => new Box3(), []);
  const desired = useMemo(() => new Vector3(), []);
  const inverted = useMemo(() => origin.clone().negate(), [origin]);

  useFrame(({ camera, size }, delta) => {
    const group = ref.current;
    if (!group) return;
    // Measure the actual model once, including parts that hang below the stud grid.
    if (bounds.isEmpty()) bounds.setFromObject(group).translate(inverted).expandByScalar(0.08);
    const pointer = hand.current;
    const down = pointer?.releasedAt === null;
    // A tap in a puzzle must not give away which socket fits.
    group.visible = !puzzle || down;
    if (!group.visible) return;

    const now = performance.now();
    const first = lastHand.current !== pointer;
    lastHand.current = pointer;
    desired.copy(origin);
    desired.y += HOVER_HEIGHT;
    let tilt = 0;
    if (pointer && !pointer.aligned && (down || !still)) {
      // Keep the piece clear of the page even when the player holds still.
      const lift = still ? 1 : 1 - (1 - Math.min(1, (now - pointer.pickedAt) / 115)) ** 3;
      const y = Math.min(pointer.y - 42, pointer.bookTop);
      const edge = 1 - (pointer.bookTop - size.top - 10) * 2 / size.height;
      const t = pointer.releasedAt === null ? 0 : Math.min(1, (now - pointer.releasedAt) / 260);
      const travel = t * t * (3 - 2 * t);
      if (travel < 1) {
        carryPoint(desired, camera,
          (pointer.x - size.left) * 2 / size.width - 1,
          1 - (y - size.top) * 2 / size.height, bounds, edge, lift,
        );
        desired.lerp(origin, travel);
        desired.y += travel * HOVER_HEIGHT + Math.sin(travel * Math.PI) * 0.82;
        tilt = (1 - travel) * lift;
      }
    }

    // Let the trailing edge tip slightly as the hand changes direction.
    const lag = first ? 0 : Math.max(-1, Math.min(1, desired.x - group.position.x));
    const blend = first || still || !down ? 1 : 1 - Math.exp(-delta * 38);
    group.position.lerp(desired, blend);
    const roll = still ? 0 : tilt * (0.08 - 0.12 * lag);
    const yaw = still ? 0 : tilt * -0.14;
    group.rotation.z += (roll - group.rotation.z) * blend;
    group.rotation.y += (yaw - group.rotation.y) * blend;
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
