import type { TakeBrick } from '../components/BuildingBook';
import type { PartnerGrip } from '../lib/usePartnerHand';
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree, type RootState } from '@react-three/fiber';
import { Box3, Group, MathUtils, Vector3, type Camera } from 'three';
import {
  BLUEPRINT_BY_TARGET_ID, BRICK_CATALOG_BY_KIND, getRotatedFootprint, type BlueprintTarget, type BrickCarry, type BrickKind,
  type BuilderSlot, type GridCoord, type RotationDeg,
} from '@gingerbread/domain';
import { cozyAudio } from '../lib/audio';
import { HOVER_HEIGHT } from '../lib/brickFeedback';
import { useReducedMotion } from '../lib/useReducedMotion';
import { BrickMesh } from './BrickMesh';
import { carryPoint, gridToWorldCenter } from './coords';
import { Html } from '@react-three/drei';
import type { BuilderTrack } from './builderTrack';
import { approachYaw, builderAt, liftPiece, station, turnTo, wideTable } from './builderWalk';
import type { GripPose } from './handMotion';
import { HandGrip, wool } from './Mitten';
import { useHandMotion, type ShareCarry } from './useHandMotion';

export type Hand = MutableRefObject<{
  x: number;
  y: number;
  bookTop: number;
  releasedAt: number | null;
  aligned: boolean;
  dragged: boolean;
} | null>;

function projectTouch(point: Vector3, { camera, size }: Pick<RootState, 'camera' | 'size'>,
  pointer: NonNullable<Hand['current']>, bounds?: Box3, lift = 0) {
  const y = Math.min(pointer.y - 42, pointer.bookTop);
  const edge = 1 - (pointer.bookTop - size.top - 10) * 2 / size.height;
  carryPoint(point, camera,
    (pointer.x - size.left) * 2 / size.width - 1,
    1 - (y - size.top) * 2 / size.height, bounds, edge, lift,
  );
}

const pickupOrder = new Map(Object.keys(BLUEPRINT_BY_TARGET_ID).map((id, index) => [id, index]));

export function soundPickup(track: BuilderTrack, target: BlueprintTarget, camera: Camera, partner: boolean) {
  const { w, d } = BRICK_CATALOG_BY_KIND[target.brickKind].footprint;
  const point = liftPiece(track.base, 0, track.feet).position;
  const variant = pickupOrder.get(target.targetId);
  cozyAudio.playContact('pickup', w * d, { partner, screenX: point.clone().project(camera).x, variant });
  return point;
}

// Start on the actual touch, before the new mesh exists. Only share its 3D position.
export function firstTouch(track: BuilderTrack, target: BlueprintTarget, pointer: Hand['current'], camera: Camera): BrickCarry {
  const point = soundPickup(track, target, camera, false);
  if (!pointer || target.brickKind === 'heart_left' || target.brickKind === 'heart_right') {
    return { grip: 'held', points: [] };
  }
  return { grip: 'drag', points: [point.toArray()] };
}

function carryScale(size: number, w: number, d: number, h: number) {
  return Math.min(1, size * 1.14 / Math.max(w, d), 1.25 / h);
}

export function WaitingBrick({ target, isNight, rear, garden, take }: {
  target: BlueprintTarget;
  isNight: boolean;
  rear: boolean;
  garden: boolean;
  take?: React.RefObject<TakeBrick>;
}) {
  const wide = useThree(state => wideTable(state.size.width, state.size.height));
  const base = station(target.kit === 'A' ? -1 : 1, wide, garden, rear);
  const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
  const { w, d, h } = getRotatedFootprint(footprint, target.requiredRotation);
  const origin = gridToWorldCenter(target.grid, footprint, target.requiredRotation);
  const scale = carryScale(base.size, w, d, h);
  const { position } = liftPiece(base, 0);
  const yaw = base.yaw + (d > w ? Math.PI / 2 : 0);
  position.y = h * scale / 2;
  return (
    <group position={position}>
      <group scale={scale} rotation={[0, yaw, 0]}>
        <group position={[-origin[0], -origin[1], -origin[2]]}>
          <BrickMesh brickKind={target.brickKind} layer={target.layer} grid={target.grid}
            rotation={target.requiredRotation} colorVariant={target.defaultColorVariant} isNight={isNight} />
        </group>
      </group>
      {take && (
        <Html center zIndexRange={[3, 2]}>
          <div data-testid="loose-piece" aria-hidden="true"
            style={{ width: 64, height: 52, touchAction: 'none', cursor: 'grab' }}
            onPointerDown={event => {
              // The same gesture must not rotate the camera under a moving brick.
              event.stopPropagation();
              take.current?.(event);
            }} />
        </Html>
      )}
    </group>
  );
}

export function CarriedBrick({ hand, pending, target, isNight, onCarry, remote, name, pose }: {
  hand?: Hand;
  pending?: React.RefObject<string>;
  target: BlueprintTarget;
  isNight: boolean;
  onCarry?: ShareCarry;
  remote?: PartnerGrip;
  name?: string;
  pose: BuilderTrack;
}) {
  const ref = useRef<Group>(null);
  const model = useRef<Group>(null);
  const start = useRef(pose.feet);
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
  const label = useRef<Group>(null);
  const side = target.kit === 'A' ? -1 : 1;

  useFrame(({ camera, size }, delta) => {
    const group = ref.current;
    if (!group || !model.current) return;
    if (bounds.isEmpty()) bounds.setFromObject(model.current).translate(inverted).expandByScalar(0.08);
    const pointer = hand?.current ?? null;
    const down = pointer?.releasedAt === null && pointer.dragged;
    const now = performance.now();
    const first = !started.current;
    if (first) {
      started.current = now;
      if (partner) soundPickup(pose, target, camera, true);
    }
    const age = still ? 1000 : now - started.current;
    const moving = remote?.grip === 'drag';
    const aligned = pointer?.aligned || remote?.grip === 'aligned';
    const base = pose.base;
    let yaw = base.yaw;
    let tilt = 0;
    desired.copy(origin);
    desired.y += HOVER_HEIGHT;
    const walking = pending?.current === target.targetId && !aligned && !still;
    if (!partner && !walking) pose.cancelApproach(target.targetId);
    if (aligned) {
      yaw = approachYaw(base, desired);
    } else if (walking) {
      const step = pose.approach(target.targetId, desired, now);
      desired.copy(step.position);
      yaw = step.yaw;
    } else if (moving) {
      desired.copy(group.position);
      motion.follow(desired, remote.points.current, now, still);
      tilt = 1;
    } else if (down) {
      projectTouch(desired, { camera, size }, pointer, bounds, 1);
      tilt = 1;
    } else {
      const lift = liftPiece(base, age, start.current);
      desired.copy(lift.position);
      yaw = lift.yaw;
      tilt = Math.sin(Math.min(1, age / 1000) * Math.PI);
    }

    const lag = first ? 0 : MathUtils.clamp(desired.x - group.position.x, -1, 1);
    const blend = first || still || moving || walking ? 1 : 1 - Math.exp(-delta * (down ? 38 : 23));
    group.position.lerp(desired, blend);
    const roll = still ? 0 : tilt * (0.051 * side - 0.09 * lag);
    group.rotation.z += (roll - group.rotation.z) * blend;
    const carrying = turnTo(pose.yaw, yaw, blend);
    const facing = d > w ? Math.PI / 2 : 0;
    group.rotation.y = turnTo(group.rotation.y, aligned ? 0 : carrying + facing, blend);
    const scale = aligned ? 1 : carryScale(base.size, w, d, h);
    group.scale.setScalar(MathUtils.lerp(group.scale.x, scale, blend));
    pose.twist = group.rotation.y;
    pose.scale = group.scale.x;
    pose.carry(target.targetId, { position: group.position, yaw: carrying }, now);
    if (label.current) {
      const feet = builderAt(pose, base);
      label.current.position.set(feet.x, feet.y + base.size * (2.58 - .16 * feet.bend), feet.z);
    }
    motion.publish(group.position, pointer, now, walking);
  }, -3);

  return (
    <>
      <group ref={ref} position={origin}>
        <group ref={model} position={inverted}>
          <BrickMesh brickKind={target.brickKind} layer={target.layer} grid={target.grid}
            rotation={target.requiredRotation} colorVariant={target.defaultColorVariant}
            isNight={isNight} />
        </group>
      </group>
      {name && (
        <group ref={label}>
          <Html center zIndexRange={[4, 3]} pointerEvents="none" style={{ pointerEvents: 'none' }}>
            <span className="heart-name hand-name" data-grip={remote?.grip ?? 'held'}
              style={{ backgroundColor: wool[target.kit] }}>{name}</span>
          </Html>
        </group>
      )}
    </>
  );
}

// Decorations have no book target. Both builders see the selected model move between cells.
export function DecorationHand({ slot, kind, grid, rotation, color, night, pose, name }: {
  slot: BuilderSlot;
  kind: BrickKind;
  grid: GridCoord;
  rotation: RotationDeg;
  color?: string;
  night: boolean;
  pose: GripPose;
  name?: string;
}) {
  const ref = useRef<Group>(null);
  const still = useReducedMotion();
  const def = BRICK_CATALOG_BY_KIND[kind];
  const { w, h, d } = getRotatedFootprint(def.footprint, rotation);
  const origin = useMemo(() => new Vector3(...gridToWorldCenter(grid, def.footprint, rotation)),
    [def, grid, rotation]);
  const start = useRef(origin.clone());
  const desired = useMemo(() => origin.clone().add(new Vector3(0, HOVER_HEIGHT, 0)), [origin]);

  const picked = useRef<BrickKind>();
  useFrame(({ camera }, delta) => {
    if (!ref.current) return;
    if (picked.current !== kind) {
      picked.current = kind;
      cozyAudio.playContact('pickup', w * d, { partner: Boolean(name), screenX: desired.clone().project(camera).x });
    }
    ref.current.position.lerp(desired, still ? 1 : 1 - Math.exp(-delta * 32));
    pose.position.copy(ref.current.position);
    pose.targetId = kind;
    pose.time = performance.now();
  });

  return (
    <group ref={ref} position={start.current}>
      <group position={[-origin.x, -origin.y, -origin.z]}>
        <BrickMesh brickKind={kind} layer={def.defaultLayer} grid={grid}
          rotation={rotation} colorVariant={color ?? def.defaultColorVariant} isNight={night} />
      </group>
      <HandGrip slot={slot} width={w} height={h} name={name} grip="decorating" />
    </group>
  );
}
