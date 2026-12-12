import type { PartnerGrip } from '../lib/usePartnerHand';
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BRICK_CATALOG_BY_KIND, type BuilderSlot } from '@gingerbread/domain';
import { cozyAudio, homeChordMs } from '../lib/audio';
import { heartTargets, pressDelay, type HeartFrame } from '../lib/useHeartPage';
import { useReducedMotion } from '../lib/useReducedMotion';
import { gateLights, gateBrightness } from './gateLights';
import { glowMap } from './Lanterns';
import { pickupX, soundPickup, type Hand } from './CarriedBrick';
import { useHandMotion, type ShareCarry } from './useHandMotion';
import type { BuilderTrack } from './builderTrack';
import { ground } from './workPath';
import { PlaceGuide } from './PlaceGuide';
import { heartTrip, turnTo } from './builderWalk';
import { BuilderName } from './BuilderName';
import { StudBrick } from './StudParts';

const { smoothstep, lerp } = THREE.MathUtils;
const approachMs = 440;
const lightAt = 385;
type Clock = MutableRefObject<{ elapsed: number; lock: number; seated: number }>;

function Half({ slot, track, grip, name, clock, hand, onCarry, remote, joining, lit, still }: {
  slot: BuilderSlot;
  track: BuilderTrack;
  grip: Exclude<HeartFrame[BuilderSlot], 'empty'>;
  name: string;
  clock: Clock;
  hand?: Hand;
  onCarry?: ShareCarry;
  remote?: PartnerGrip;
  joining: boolean;
  lit: boolean;
  still: boolean;
}) {
  const side = slot === 'A' ? -1 : 1;
  const kind = slot === 'A' ? 'heart_left' : 'heart_right';
  const body = useRef<THREE.Group>(null);
  const guide = useRef<THREE.Group>(null!);
  const [trip] = useState(() => heartTrip(track.base, track.feet, ground(track.bricks)));
  const point = useMemo(() => new THREE.Vector3(), []);
  const motion = useHandMotion(onCarry);
  const restored = useRef(grip === 'ready' && track.targetId !== kind);
  const rest = useRef(restored.current ? 1 : 0);
  const lift = useRef(restored.current || still ? Infinity : 0);
  const target = useMemo(() => new THREE.Vector3(), []);

  const picked = useRef(false);
  useFrame(({ camera, size }, dt) => {
    const piece = body.current;
    if (!piece) return;
    if (grip === 'held' && !picked.current) {
      if (!hand) soundPickup(heartTargets[slot], true, pickupX(track, camera));
      cozyAudio.playWindowNote(slot === 'A');
    }
    picked.current = grip === 'held';
    const { elapsed, lock, seated } = clock.current;
    const pointer = hand?.current;
    const parked = grip === 'ready' || pointer?.aligned || remote?.grip === 'aligned';
    const dragging = !parked && pointer?.releasedAt === null && pointer.dragged;
    const following = !parked && !joining && remote?.grip === 'drag' ? remote : undefined;
    const moving = Boolean(dragging || following);
    const blend = still ? 1 : 1 - Math.exp(-dt * 15);
    lift.current += Math.min(dt * 1000, 80);
    rest.current = lerp(rest.current, parked ? 1 : 0, blend);
    const drawn = smoothstep(elapsed, 90, approachMs - 40);
    const fall = smoothstep(elapsed, 215, approachMs);
    const press = lock ? Math.min(1, (elapsed - approachMs) / lock) ** 2 : 0;
    const spread = (1 - drawn) * (.74 - rest.current * .39) + drawn * (1 - press) * 0.095;
    const hover = (1 - fall) * (1.21 - rest.current * .4);
    // Bring the halves level with the gap while they are still clear of the eaves.
    const dock = smoothstep(elapsed, approachMs - 60, approachMs);
    const depth = (1 - dock) * lerp(1.64 - rest.current * .77, 1.12, drawn);
    point.set(side * (1 + spread), 6.5 + hover + 0.18 * (fall - press), 3.5 + depth);
    const now = performance.now();
    const travel = Math.min(1, elapsed / (approachMs * .75));
    const age = Math.max(lift.current, 1800 * travel);
    const load = trip.at(age, point);
    piece.position.copy(load.position);
    piece.scale.setScalar(load.scale);
    piece.rotation.z = still ? 0 : side * spread * .065 * load.unfold;
    piece.rotation.y = still ? 0 : turnTo(load.yaw, -side * spread * .072, load.unfold);
    const cursor = guide.current;
    cursor.visible = moving;
    if (dragging) {
      const depth = target.copy(point).project(camera).z;
      target.set(2 * (pointer.x - size.left) / size.width - 1,
        1 - 2 * (Math.min(pointer.y - 42, pointer.bookTop - 51) - size.top) / size.height,
        depth).unproject(camera);
      target.z = Math.max(5.4, target.z);
      cursor.position.copy(target);
    } else if (following) {
      motion.follow(cursor.position, following.points.current, now, still);
    }
    if (grip === 'held') motion.publish(moving ? cursor.position : piece.position, pointer ?? null, now);
    if (still && lock) return;
    const feet = load.feet ?? trip.route.end;
    const released = seated >= 100;
    let handsFree = load.handsFree;
    track.ladders = handsFree ? trip.home.ladders : trip.route.ladders;
    if (released) {
      const t = smoothstep(seated, 980, 1930);
      const home = trip.back.at(t * trip.back.duration);
      const glance = smoothstep(seated, 150, 540) - smoothstep(seated, 780, 1020);
      const yaw = turnTo(turnTo(feet.yaw, home.yaw, smoothstep(t, 0, .1)), -side * .51, glance);
      handsFree = { ...home, yaw, bend: .125 * Math.sin(Math.PI * glance) };
      track.ladders = trip.back.ladders;
    }
    track.carry(kind, { position: piece.position, yaw: load.yaw, feet, handsFree }, now);
  }, -3);

  return (
    <>
      <group ref={body} name="heart-half">
        <StudBrick kind={kind} width={2} variant={BRICK_CATALOG_BY_KIND[kind].colorVariants[0]!}
          night={lit} />
      </group>
      <group ref={guide} visible={false}><PlaceGuide w={2} h={1} d={1} /></group>
      {!joining && <BuilderName guide={guide} track={track} slot={slot} name={name} grip={grip} heart />}
    </>
  );
}

// Follow both walks with one draw call and the same clock as the window glow.
function GateLights({ elapsed }: { elapsed: MutableRefObject<number> }) {
  const dots = useRef<THREE.Points>(null!);
  const lights = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = gateLights.flatMap(({ x, y, z }) => [x, y, z]);
    const colors = new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', colors);
    return { geometry, colors };
  }, []);
  useFrame(() => {
    const age = elapsed.current;
    dots.current.visible = age > 1250 && age < 4620;
    if (!dots.current.visible) return;
    gateLights.forEach(({ at, x, z }, i) => {
      const v = gateBrightness(at, age);
      // The two colors turn to honey on the way up the candy canes.
      if (z < 6) lights.colors.setXYZ(i, .9 * v, .5 * v, .12 * v);
      else if (x < 0) lights.colors.setXYZ(i, 1.28 * v, .235 * v, .1 * v);
      else lights.colors.setXYZ(i, .26 * v, 1.01 * v, .64 * v);
    });
    lights.colors.needsUpdate = true;
  });
  return (
    <points ref={dots} geometry={lights.geometry} visible={false} raycast={() => null}>
      <pointsMaterial map={glowMap} vertexColors size={5.3} transparent depthWrite={false}
        toneMapped={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// When the builders lean together, the two trails travel back to the heart.
export function WindowGlow({ clock }: { clock: Clock | 'doorstep' }) {
  const still = useReducedMotion();
  const elapsed = useRef(0);
  const home = clock === 'doorstep';
  const rays = useRef<THREE.Group>(null);
  const lamp = useRef<THREE.PointLight>(null);
  useFrame((_, delta) => {
    if (!rays.current || !lamp.current) return;
    if (home) {
      if (elapsed.current >= 7400) return;
      elapsed.current = still ? 7400 : elapsed.current + Math.min(delta * 1000, 80);
    }
    const age = elapsed.current;
    const t = home ? Math.max(0, (homeChordMs - age) * .48) : clock.current.seated;
    const finish = home
      ? smoothstep(age, 4620, 5020) * (1 - smoothstep(age, homeChordMs, 7400))
      : still ? 1 : 1 - smoothstep(t, 1180, 1970);
    rays.current.visible = home ? finish > 0 : t > 0;
    if (home) {
      lamp.current.intensity = 26 + 30 * finish;
    } else {
      lamp.current.position.y = still ? 3.1 : 6.1 - 3 * smoothstep(t, 0, lightAt);
      lamp.current.intensity = t <= 0 ? 0 : (still ? 13 : 24 - 11 * smoothstep(t, 0, lightAt)) * finish;
    }
    if (!rays.current.visible) return;
    rays.current.children.forEach((child, i) => {
      const spark = child as THREE.Sprite;
      const side = i % 2 ? 1 : -1;
      const index = Math.floor(i / 2);
      const tail = index - 2;
      if (index === 0) {
        spark.position.set(side * 0.3, 6.2, 4.5);
        spark.scale.setScalar(4.7);
        spark.material.opacity = (still ? 0.22 : 0.7 - smoothstep(t, 0, 500) * 0.48) * finish;
      } else if (index === 1) {
        spark.position.set(side * 2, 3, 4.65);
        spark.scale.setScalar(5.1);
        spark.material.opacity = 0.43 * (still ? 1 : smoothstep(t, 230, lightAt)) * finish;
      } else {
        const u = smoothstep(t - tail * 17, 0, lightAt);
        spark.visible = !still && u > 0 && u < 1;
        spark.position.set(side * (0.12 + 1.88 * u + Math.sin(Math.PI * u) * 0.68), 6 - 3 * u, 4.69);
        spark.scale.setScalar((1 - tail / 9) * 0.71);
      }
    });
  });
  return (
    <>
      {home && !still && <GateLights elapsed={elapsed} />}
      {home ? (
        <pointLight ref={lamp} position={[0, 5.4, 7.2]} color="#ffbd75" intensity={26} distance={11} />
      ) : (
        <pointLight ref={lamp} position={[0, 6.1, 5.9]} distance={8} color="#ffaf51" intensity={0} />
      )}
      <group ref={rays} visible={false}>
        {Array.from({ length: 20 }, (_, i) => (
          <sprite key={i} raycast={() => null}>
            <spriteMaterial map={glowMap} color={i < 4 ? '#ffad3d' : '#fff3a0'} transparent
              blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </sprite>
        ))}
      </group>
    </>
  );
}

export function HeartWindow({ frame, tracks, viewer, hand, names, onCarry, remote }: {
  frame: HeartFrame;
  tracks: Record<BuilderSlot, BuilderTrack>;
  viewer: BuilderSlot;
  onCarry: ShareCarry;
  remote?: PartnerGrip;
  hand: Hand;
  names: Record<BuilderSlot, string>;
}) {
  const clock = useRef({ elapsed: 0, lock: 0, seated: 0, rang: false });
  const still = useReducedMotion();
  const approach = useRef<{ start: number; duration: number } | null>(null);
  const togetherAt = useRef<number>();

  // Advance both halves on one clock. Start the press on the frame that plays the recording.
  useFrame((_, delta) => {
    const time = clock.current;
    if (!frame.joining) {
      if (frame.A === 'empty' || frame.B === 'empty') togetherAt.current = undefined;
      else togetherAt.current ??= performance.now();
      if (approach.current) {
        approach.current = null;
        clock.current = { elapsed: 0, lock: 0, seated: 0, rang: false };
      }
      return;
    }
    const before = time.seated;
    if (!time.lock) {
      const now = performance.now();
      if (!approach.current) {
        const held = still ? Infinity : now - (togetherAt.current ?? now);
        approach.current = { start: now, duration: pressDelay(frame.savedAt, Date.now(), held) };
        togetherAt.current = undefined;
      }
      const progress = (now - approach.current.start) / approach.current.duration;
      if (progress < 1) {
        time.elapsed = still ? 0 : approachMs * progress;
        return;
      }
      time.lock = cozyAudio.playContact('join', 4);
      time.elapsed = approachMs + (still ? time.lock + 1 : 0);
    } else {
      time.elapsed += Math.min(delta * 1000, 80);
    }
    time.seated = Math.max(0, time.elapsed - approachMs - time.lock);
    const light = still ? 1 : lightAt;
    if (before === 0 && time.seated > 0 && !still && !cozyAudio.isMuted() && !document.hidden) {
      navigator.vibrate?.(16);
    }
    if (!time.rang && time.seated >= light) {
      time.rang = true;
      cozyAudio.playWindowChord();
      frame.onLight();
    }
    const finish = still ? 1200 : 1980;
    if (time.seated >= finish) frame.onFinish();
  }, -4);

  return (
    <>
      {(['A', 'B'] as const).map(slot => frame[slot] !== 'empty' && (
        <Half key={slot} slot={slot} track={tracks[slot]} grip={frame[slot]} name={names[slot]} clock={clock}
          onCarry={viewer === slot ? onCarry : undefined} remote={viewer === slot ? undefined : remote}
          hand={viewer === slot ? hand : undefined} joining={frame.joining} lit={frame.lit} still={still} />
      ))}
      {frame.joining && <WindowGlow clock={clock} />}
    </>
  );
}
