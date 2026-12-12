import type { TakeBrick } from '../components/BuildingBook';
import type { PartnerGrip } from '../lib/usePartnerHand';
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree, type RootState } from '@react-three/fiber';
import { Box3, Group, MathUtils, Vector3, type Camera } from 'three';
import {
  BLUEPRINT_BY_TARGET_ID, BRICK_CATALOG_BY_KIND, getRotatedFootprint, type BlueprintTarget, type BrickKind,
  type BuilderSlot, type GridCoord, type RotationDeg,
} from '@gingerbread/domain';
import { cozyAudio } from '../lib/audio';
import { HOVER_HEIGHT } from '../lib/brickFeedback';
import { useReducedMotion } from '../lib/useReducedMotion';
import { BrickMesh } from './BrickMesh';
import { carryPoint, gridToWorldCenter } from './coords';
import { Html } from '@react-three/drei';
import type { BuilderTrack } from './builderTrack';
import { approachYaw, carryScale, halfHeight, liftPiece, station, turnTo, wideTable, type Stance } from './builderWalk';
import type { GripPose } from './handMotion';
import { HandGrip } from './Mitten';
import { BuilderName } from './BuilderName';
import { useHandMotion, type ShareCarry } from './useHandMotion';

export type Hand = MutableRefObject<{
  x: number;
  y: number;
  bookTop: number;
  releasedAt: number | null;
  aligned: boolean;
  dragged: boolean;
} | null>;

export type TouchPoint = Pick<NonNullable<Hand['current']>, 'x' | 'y' | 'bookTop'>;

function projectTouch(point: Vector3, { camera, size }: Pick<RootState, 'camera' | 'size'>,
  pointer: TouchPoint, bounds?: Box3, lift = 0) {
  const y = Math.min(pointer.y - 42, pointer.bookTop);
  const edge = 1 - (pointer.bookTop - size.top - 10) * 2 / size.height;
  carryPoint(point, camera,
    (pointer.x - size.left) * 2 / size.width - 1,
    1 - (y - size.top) * 2 / size.height, bounds, edge, lift,
  );
}

const pickupOrder = new Map(Object.keys(BLUEPRINT_BY_TARGET_ID).map((id, index) => [id, index]));

export function pickupX(track: BuilderTrack, camera: Camera) {
  return liftPiece(track.base, 0).position.project(camera).x;
}

export function soundPickup(target: BlueprintTarget, partner: boolean, screenX = 0) {
  const { w, d } = BRICK_CATALOG_BY_KIND[target.brickKind].footprint;
  const variant = pickupOrder.get(target.targetId);
  cozyAudio.playContact('pickup', w * d, { partner, screenX, variant });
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
  const half = target.brickKind === 'heart_left' || target.brickKind === 'heart_right';
  position.y = scale * (half ? halfHeight : h / 2);
  return (
    <group position={position}>
      <group scale={scale} rotation={[0, yaw, 0]}>
        <group position={[-origin[0], -origin[1], -origin[2]]}>
          <BrickMesh hearthLit={false} brickKind={target.brickKind} layer={target.layer} grid={target.grid}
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
      if (partner) soundPickup(target, true, pickupX(pose, camera));
    }
    const age = still ? Infinity : now - started.current;
    const moving = remote?.grip === 'drag';
    const aligned = pointer?.aligned || remote?.grip === 'aligned';
    const base = pose.base;
    const scale = aligned ? 1 : carryScale(base.size, w, d, h);
    let yaw = base.yaw;
    let tilt = 0;
    let handsFree: Stance | undefined;
    desired.copy(origin);
    desired.y += HOVER_HEIGHT;
    // A held piece has one waypoint on a tap. Use our own station and the book's target.
    const partnerWalking = remote?.grip === 'held' && remote.points.current.length === 1;
    const walking = (pending?.current === target.targetId || partnerWalking) && !aligned && !still;
    if (!walking) pose.cancelApproach(target.targetId);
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
      const lift = liftPiece(base, age, start.current, h * scale / 2);
      handsFree = lift.handsFree;
      desired.copy(lift.position);
      yaw = lift.yaw;
      tilt = Math.sin(lift.age * Math.PI / 1000);
    }

    const lag = first ? 0 : MathUtils.clamp(desired.x - group.position.x, -1, 1);
    const blend = first || still || moving || walking ? 1 : 1 - Math.exp(-delta * (down ? 38 : 23));
    group.position.lerp(desired, blend);
    const roll = still ? 0 : tilt * (0.051 * side - 0.09 * lag);
    group.rotation.z += (roll - group.rotation.z) * blend;
    const carrying = turnTo(pose.yaw, yaw, blend);
    const facing = d > w ? Math.PI / 2 : 0;
    group.rotation.y = turnTo(group.rotation.y, aligned ? 0 : carrying + facing, blend);
    group.scale.setScalar(MathUtils.lerp(group.scale.x, scale, blend));
    pose.twist = group.rotation.y;
    pose.scale = group.scale.x;
    pose.carry(target.targetId, { position: group.position, yaw: carrying, handsFree }, now);
    if (!walking) motion.publish(group.position, pointer, now);
  }, -3);

  return (
    <>
      <group ref={ref} position={origin}>
        <group ref={model} position={inverted}>
          <BrickMesh hearthLit={false} brickKind={target.brickKind} layer={target.layer} grid={target.grid}
            rotation={target.requiredRotation} colorVariant={target.defaultColorVariant}
            isNight={isNight} />
        </group>
      </group>
      {name && <BuilderName track={pose} slot={target.kit} name={name} grip={remote?.grip ?? 'held'} />}
    </>
  );
}

// Decorations have no book target. Both builders see the selected model move between cells.
export function DecorationHand({ slot, kind, grid, rotation, color, night, pose, name, lift }: {
  lift?: React.RefObject<TouchPoint>;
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

  const bounds = useMemo(() => new Box3(new Vector3(-w / 2, -h / 2, -d / 2),
    new Vector3(w / 2, h / 2, d / 2)), [w, h, d]);
  const aim = useMemo(() => new Vector3(), []);
  const picked = useRef<BrickKind>();
  useFrame(({ camera, size }, delta) => {
    if (!ref.current) return;
    if (name && picked.current !== kind) {
      picked.current = kind;
      cozyAudio.playContact('pickup', w * d, { partner: true, screenX: desired.clone().project(camera).x });
    }
    aim.copy(desired);
    if (lift?.current) projectTouch(aim, { camera, size }, lift.current, bounds, 1);
    ref.current.position.lerp(aim, still || lift?.current ? 1 : 1 - Math.exp(-delta * 32));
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
