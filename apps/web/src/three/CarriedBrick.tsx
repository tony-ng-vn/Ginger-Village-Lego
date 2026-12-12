import type { PartnerGrip } from '../lib/usePartnerHand';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, type RootState } from '@react-three/fiber';
import { Box3, Group, MathUtils, Vector3 } from 'three';
import {
  BRICK_CATALOG_BY_KIND, getRotatedFootprint, type BlueprintTarget, type BrickCarry, type BrickKind,
  type BuilderSlot, type GridCoord, type RotationDeg,
} from '@gingerbread/domain';
import { cozyAudio } from '../lib/audio';
import { HOVER_HEIGHT } from '../lib/brickFeedback';
import { useReducedMotion } from '../lib/useReducedMotion';
import { BrickMesh } from './BrickMesh';
import { carryPoint, gridToWorldCenter } from './coords';
import { holdAboveBook, type GripPose } from './handMotion';
import { HandGrip } from './Mitten';
import { useHandMotion, type ShareCarry } from './useHandMotion';

export type Hand = MutableRefObject<{
  x: number;
  y: number;
  bookTop: number;
  pickedAt: number;
  releasedAt: number | null;
  aligned: boolean;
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

// Start on the actual touch, before the new mesh exists. Only share its 3D position.
export function firstTouch(scene: RootState, target: BlueprintTarget, pointer: Hand['current']): BrickCarry {
  if (!pointer || target.brickKind === 'heart_left' || target.brickKind === 'heart_right') {
    return { grip: 'held', points: [] };
  }
  const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
  const point = new Vector3(...gridToWorldCenter(target.grid, footprint, target.requiredRotation));
  point.y += HOVER_HEIGHT;
  projectTouch(point, scene, pointer);
  return { grip: 'drag', points: [point.toArray()] };
}

export function CarriedBrick({ hand, target, isNight, onCarry, remote, name, pose }: {
  hand?: Hand;
  target: BlueprintTarget;
  isNight: boolean;
  onCarry?: ShareCarry;
  remote?: PartnerGrip;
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
    const first = !started.current || lastHand.current !== pointer;
    if (!started.current) started.current = now;
    lastHand.current = pointer;
    desired.copy(origin);
    desired.y += HOVER_HEIGHT;
    let tilt = 0;
    const moving = remote?.grip === 'drag';
    const aligned = pointer?.aligned || remote?.grip === 'aligned';
    if (moving) {
      desired.copy(group.position);
      motion.follow(desired, remote.points.current, now, still);
      tilt = 1;
    } else if (pointer && down && !aligned) {
      const lift = still ? 1 : 1 - (1 - Math.min(1, (now - pointer.pickedAt) / 115)) ** 3;
      projectTouch(desired, { camera, size }, pointer, bounds, lift);
      tilt = lift;
    } else if (!aligned) {
      holdAboveBook(desired, camera, side, size.width, size.height);
      const reach = still || pointer ? 1 : MathUtils.smoothstep(now - started.current, 0, 255);
      if (reach < 1) {
        desired.y -= (1 - reach) * 1.7;
        desired.z += (1 - reach) * 0.65;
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
          isNight={isNight} />
      </group>
      <HandGrip slot={target.kit} width={w} height={h} name={name} grip={remote?.grip ?? 'held'} />
    </group>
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

  useEffect(() => {
    cozyAudio.playContact('pickup', w * d, Boolean(name));
  }, [kind, name, w, d]);

  useFrame((_, delta) => {
    if (!ref.current) return;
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
