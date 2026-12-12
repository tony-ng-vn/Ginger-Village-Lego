import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Box3, Group, MathUtils, Vector3 } from 'three';
import {
  BRICK_CATALOG_BY_KIND, getRotatedFootprint, type BlueprintTarget, type BrickCarry, type BuilderSlot,
} from '@gingerbread/domain';
import { cozyAudio } from '../lib/audio';
import { HOVER_HEIGHT } from '../lib/brickFeedback';
import { useReducedMotion } from '../lib/useReducedMotion';
import { BrickMesh } from './BrickMesh';
import { carryPoint, gridToWorldCenter } from './coords';
import { Mitt, wool } from './Mitten';
import { useHandMotion, type ShareCarry } from './useHandMotion';

export type Hand = MutableRefObject<{
  x: number;
  y: number;
  bookTop: number;
  pickedAt: number;
  releasedAt: number | null;
  aligned: boolean;
} | null>;

export interface GripPose {
  targetId: string;
  position: Vector3;
  time: number;
}

export function HandGrip({ slot, width, height, name, grip }: {
  slot: BuilderSlot;
  width: number;
  height: number;
  name?: string;
  grip?: BrickCarry['grip'];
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

export function CarriedBrick({ hand, target, puzzle, isNight, onPlace, onCarry, remote, name, pose }: {
  hand?: Hand;
  target: BlueprintTarget;
  puzzle: boolean;
  isNight: boolean;
  onPlace?: (target: BlueprintTarget) => void;
  onCarry?: ShareCarry;
  remote?: BrickCarry;
  name?: string;
  pose: GripPose;
}) {
  const ref = useRef<Group>(null);
  const model = useRef<Group>(null);
  const lastHand = useRef<Hand['current']>(null);
  const started = useRef(0);
  const still = useReducedMotion();
  const motion = useHandMotion(onCarry);
  const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
  const { w, d, h } = getRotatedFootprint(footprint, target.requiredRotation);
  const origin = useMemo(() => new Vector3(...gridToWorldCenter(
    target.grid, footprint, target.requiredRotation,
  )), [target, footprint]);
  const bounds = useMemo(() => new Box3(), []);
  const desired = useMemo(() => new Vector3(), []);
  const inverted = useMemo(() => origin.clone().negate(), [origin]);
  const partner = !hand;
  const side = target.kit === 'A' ? -1 : 1;

  useEffect(() => {
    if (partner) cozyAudio.playContact('pickup', w * d, true);
  }, [partner, w, d]);

  useFrame(({ camera, size }, delta) => {
    const group = ref.current;
    if (!group || !model.current) return;
    if (bounds.isEmpty()) bounds.setFromObject(model.current).translate(inverted).expandByScalar(0.08);
    const pointer = hand?.current ?? null;
    const down = pointer?.releasedAt === null;
    const now = performance.now();
    if (!started.current) started.current = now;
    const first = lastHand.current !== pointer;
    lastHand.current = pointer;
    desired.copy(origin);
    desired.y += HOVER_HEIGHT;
    let tilt = 0;
    const moving = remote?.grip === 'drag';
    const aligned = pointer?.aligned || remote?.grip === 'aligned';
    if (moving) {
      desired.copy(group.position);
      motion.follow(desired, remote.points, now, still);
      tilt = 1;
    } else if (pointer && down && !aligned) {
      const lift = still ? 1 : 1 - (1 - Math.min(1, (now - pointer.pickedAt) / 115)) ** 3;
      const y = Math.min(pointer.y - 42, pointer.bookTop);
      const edge = 1 - (pointer.bookTop - size.top - 10) * 2 / size.height;
      carryPoint(desired, camera,
        (pointer.x - size.left) * 2 / size.width - 1,
        1 - (y - size.top) * 2 / size.height, bounds, edge, lift,
      );
      tilt = lift;
    } else if (!aligned) {
      // Keep the two puzzle answers hidden until somebody actually makes a match.
      if (puzzle) {
        const depth = desired.project(camera).z;
        desired.set(side * 0.42, -0.15, depth).unproject(camera);
      }
      const reach = still || pointer ? 1 : MathUtils.smoothstep(now - started.current, 0, 255);
      if (reach < 1) {
        desired.x += side * (1 - reach) * 2.1;
        desired.y += Math.sin(reach * Math.PI) * 0.54;
        desired.z += (1 - reach) * 2.2;
        tilt = 1 - reach;
      }
    }

    const lag = first ? 0 : MathUtils.clamp(desired.x - group.position.x, -1, 1);
    const blend = first || still || moving ? 1 : 1 - Math.exp(-delta * (down ? 38 : 19));
    group.position.lerp(desired, blend);
    const roll = still ? 0 : tilt * (0.065 * side - 0.12 * lag);
    group.rotation.z += (roll - group.rotation.z) * blend;
    group.rotation.y += ((still ? 0 : tilt * -0.13) - group.rotation.y) * blend;
    pose.targetId = target.targetId;
    pose.position.copy(group.position);
    pose.time = now;
    motion.publish(group.position, pointer, now);
  });

  return (
    <group ref={ref} position={origin}>
      <group ref={model} position={inverted}>
        <BrickMesh brickKind={target.brickKind} layer={target.layer} grid={target.grid}
          rotation={target.requiredRotation} colorVariant={target.defaultColorVariant}
          isNight={isNight} onClick={onPlace && ((event) => {
            event.stopPropagation();
            if (event.delta < 7) onPlace(target);
          })} />
      </group>
      <HandGrip slot={target.kit} width={w} height={h} name={name} grip={remote?.grip ?? 'held'} />
    </group>
  );
}
