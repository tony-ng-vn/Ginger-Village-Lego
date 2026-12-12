import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { cozyAudio, homeChordMs } from '../lib/audio';
import { useReducedMotion } from '../lib/useReducedMotion';
import { BootMarks } from './BootMarks';
import { SnowTrail } from './snowTrail';
import { station, walkHome, wideTable } from './builderWalk';
import type { BuilderTrack } from './builderTrack';
import { homecomingPose } from './coords';
import { builderAttention, builderGesture, builderSeatGesture, seatGestureSeconds, type LastPress } from './builderGesture';
import { builderReactionAge, builderReactionPose, type BuilderReaction } from './builderReaction';
import { BuilderReactionEffect } from './BuilderReactionEffect';
import { Expression, type FacePose } from './Expressions';
import { duetPose, mittenCenterY, poseDuetArm } from './homecomingDuet';
import { biscuit, clay, flour, type Bead } from './miniatures';
import { wool } from './Mitten';

const dough = '#d77e37';
const cream = '#fff3d9';
const material = new MeshStandardMaterial({
  map: flour, bumpMap: biscuit, bumpScale: .0055, vertexColors: true, roughness: .71,
});

function outfit(side: number, yarn: string) {
  const stitch = side < 0 ? '#c84652' : '#2f9484';
  const head: Bead[] = [
    ['#e69349', 0, 0, 0, .576, .468, .389],
    [yarn, .032 * side, .307, -.019, .514, .413, .425],
    [cream, 0, .25, .008, .574, .103, .448],
    [cream, side * .205, .718, -.04, .166, .171],
  ];
  const coat: Bead[] = [
    [dough, 0, .565, 0, .376, .369, .282],
    [yarn, 0, .872, 0, .426, .158, .329],
    [yarn, side * .246, .641, .234, .121, .246, .07, side * .2],
    [stitch, side * .223, .72, .295, .08, .025, .016, side * .26],
    [cream, side * .269, .52, .289, .068, .026, .017, side * .19],
    [cream, side * .009, .615, .28, .061, .056, .043, side * .13],
    [cream, -side * .012, .458, .267, .052, .046, .037, -side * .2],
    ['#dca477', side * .019, .618, .319, .014, .012, .008],
    ['#dca477', -side * .007, .461, .301, .012, .011, .007],
  ];
  // Follow the knitted brim around the back so the turntable has no bare side.
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const x = Math.sin(a), z = Math.cos(a);
    const brim = .24 + x * .037 * side + .008 * Math.sin(a * 5 + side);
    head.push([i % 4 === 1 ? '#f5dfbf' : cream, .529 * x, brim, .424 * z, .07, .111, .062, -.17]);
    const row = .461 + x * .042 * side;
    head.push([i % 3 === 1 ? stitch : yarn, .428 * x + side * .05, row, .338 * z, .047, .148, .048, x * .54]);
    if (i % 3 === 0) head.push([cream, .444 * x + side * .05, row, .386 * z, .029, .031]);
    const tuft = .14 * Math.cos(a * 5);
    head.push([cream, side * .205 + x * tuft, .718 + Math.sin(a * 5) * .129,
      -.043 + z * tuft, .061, .061]);
    coat.push([yarn, .386 * x, .874, .306 * z, .048, .109, .044, .48]);
  }
  for (let i = 0; i < 4; i++) {
    coat.push([yarn, side * (.16 + .058 * i), .413, .237, .031, .077, .043, side * .21]);
  }
  return {
    head: clay(head),
    coat: clay(coat),
    arm: clay([
      [dough, 0, -.121, 0, .126, .224],
      [cream, 0, -.24, 0, .143, .066],
      [yarn, 0, mittenCenterY, 0, .156, .171],
      [yarn, 0, -.316, .124, .071, .092],
    ]),
  };
}

const clothes = [outfit(-1, wool.A), outfit(1, wool.B)] as const;
const boot = clay([
  [dough, 0, -.103, 0, .143, .21], [cream, 0, -.181, 0, .159, .062],
  ['#914326', 0, -.287, .032, .163, .12, .197], [cream, 0, -.36, .032, .16, .049, .19],
]);

// The little sandwich cookies carry the builders up to the gables.
function stepCookie(yarn: string) {
  const crumbs: Bead[] = [
    ['#8b4326', 0, -.136, 0, .599, .101],
    [cream, 0, -.088, 0, .592, .073],
    ['#ca7132', 0, -.043, 0, .595, .069],
  ];
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    crumbs.push([i % 2 ? cream : yarn, .556 * Math.sin(a), -.086, .556 * Math.cos(a), .086, .063]);
  }
  return clay(crumbs);
}
const steps = [stepCookie(wool.A), stepCookie(wool.B)];

interface BuilderProps {
  track: BuilderTrack;
  finished?: boolean;
  paired?: boolean;
  away?: boolean;
  beforeGarden?: boolean;
  partnerHolding?: boolean;
  press: LastPress;
  rear?: boolean;
  portrait?: boolean;
  footsteps?: boolean;
  reaction?: BuilderReaction;
}

const doorstepTime = 6.65;

export function CookieBuilder({
  track, away = false, portrait = false, finished = false, beforeGarden = true, partnerHolding = false, press, rear = false,
  reaction, footsteps = false, paired = false,
}: BuilderProps) {
  const body = useRef<Group>(null!);
  const coat = useRef<Group>(null!);
  const head = useRef<Group>(null!);
  const pose = useRef<FacePose>({ gesture: builderGesture(0, false, true), glance: 0, lean: 0, rest: 0 });
  const leftArm = useRef<Mesh>(null!);
  const rightArm = useRef<Mesh>(null!);
  const left = useRef<Mesh>(null!);
  const right = useRef<Mesh>(null!);
  const platform = useRef<Mesh>(null!);
  const elapsed = useRef(0);
  const attention = useRef({ watch: 0, dip: 0 });
  const returning = useRef<ReturnType<typeof walkHome>>();
  const interruptedSeat = useRef(-Infinity);
  const reactionMotion = useRef<{ event?: BuilderReaction; allowed: boolean; posed: boolean }>({
    allowed: false, posed: false,
  });
  const foot = useMemo(() => new Vector3(), []);
  const trail = useMemo(() => new SnowTrail(), []);
  const gait = useRef({ phase: 0, speed: 0, forward: 0, across: 0, grip: 0 });
  const reduced = useReducedMotion();
  const wide = useThree(state => wideTable(state.size.width, state.size.height));
  const side = track.base.side;
  const slot = side < 0 ? 'A' : 'B';
  const suit = clothes[side < 0 ? 0 : 1];
  const tilt = portrait ? -.11 : beforeGarden ? -.55 : -.24;
  const scripted = portrait || finished;

  useLayoutEffect(() => {
    const base = station(side, wide, !beforeGarden, rear);
    if (finished) {
      // Keep the last stance through the camera turn, even for the rear light.
      if (!track.base.garden) track.moveTo(base);
      returning.current ??= walkHome(base, track.feet);
      return;
    }
    returning.current = undefined;
    trail.reset();
    track.moveTo(base);
    body.current.position.set(track.base.x, .02, track.base.z);
    body.current.rotation.y = track.base.yaw;
  }, [track, side, wide, beforeGarden, rear, trail, finished]);

  useFrame(({ gl, clock, camera }, delta) => {
    const dt = Math.min(.08, delta);
    const now = performance.now();
    const t = reduced ? 0 : clock.elapsedTime;
    const age = (now - press.time) / 1000;
    const damp = (a: number, b: number, rate = 13) => reduced ? b : MathUtils.damp(a, b, rate, dt);
    elapsed.current = finished ? (reduced ? doorstepTime : Math.min(doorstepTime, elapsed.current + dt)) : 0;
    const duet = finished && paired && !portrait ? duetPose(elapsed.current, side, homeChordMs / 1000) : undefined;
    const settle = duet ? 1 - MathUtils.smoothstep(elapsed.current, 6.30, doorstepTime) : 1;
    const breath = reduced ? 0 : Math.sin(t * 2.68 + side) * .021 * settle;
    const wasAtDoor = track.atDoor;
    track.atDoor = elapsed.current === doorstepTime;
    const { feet, holding, resting } = finished
      ? { feet: homecomingPose(elapsed.current, side, returning.current), holding: false, resting: false }
      : track.sample(now, reduced, away);
    const rest = pose.current.rest = damp(pose.current.rest, resting ? 1 : 0, resting ? 2.6 : 5.3);
    const hello = away || holding || finished || reduced ? 0 : 4 * rest * (1 - rest);
    // A new track write also catches a hands-free pickup or the heart's descent.
    if (press.times && age < seatGestureSeconds &&
      (scripted || away || holding || partnerHolding || rest > .01 || track.time > press.time)) {
      interruptedSeat.current = press.time;
    }
    const seat = scripted || away
      ? undefined
      : builderSeatGesture(press, slot, now, reduced, interruptedSeat.current !== press.time);
    const placement = seat ?? builderGesture(age, press.slot === slot, reduced || (away && !finished));
    const { turn, cheer, nod } = placement;
    const walk = gait.current;
    const root = body.current;
    const { bend, yaw } = feet;
    const dx = feet.x - root.position.x;
    const dz = feet.z - root.position.z;
    const distance = Math.hypot(dx, dz);
    const moved = distance > .0001 || Math.abs(root.position.y - feet.y - .02) > .002;
    const riding = MathUtils.smoothstep(feet.y, .22, .87);
    walk.grip = damp(walk.grip, holding ? 1 : 0, 31);
    // Accumulate stride by distance travelled, so still hands never make boots march.
    if (distance > .0001 && !reduced) {
      walk.forward = damp(walk.forward, (dz * Math.cos(yaw) + dx * Math.sin(yaw)) / distance);
      walk.across = damp(walk.across, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance);
      walk.phase += Math.min(distance * 3.48, dt * 18);
    }
    const speed = Math.min(1, distance / Math.max(.001, dt * 1.4));
    walk.speed = reduced ? 0 : damp(walk.speed, speed * (1 - riding), 21);
    const stride = Math.sin(walk.phase) * walk.speed;
    const motion = reactionMotion.current;
    const reactionAge = reaction && builderReactionAge(reaction, now);
    let emotePose: ReturnType<typeof builderReactionPose> | undefined;
    if (reaction && reactionAge !== undefined) {
      if (reaction.createdAtMs !== motion.event?.createdAtMs || reaction.emote !== motion.event.emote) {
        motion.event = reaction;
        motion.allowed = true;
      }
      // A recent track write also covers the hands-free descent after the heart joins.
      // Once interrupted, keep the prop and let the next emote start a fresh pose.
      motion.allowed &&= !reduced && !away && !finished && !portrait && !holding &&
        !moved && walk.speed < .06 && walk.grip < .02 && now - track.time >= 90 && age >= seatGestureSeconds;
      emotePose = builderReactionPose(reaction.emote, reactionAge, motion.allowed);
    }
    const waveLift = emotePose?.wave ?? 0;
    const raised = emotePose?.cheer ?? 0;
    const lift = emotePose?.lift ?? 0;
    const crouch = emotePose?.crouch ?? 0;
    const delight = Math.max(waveLift * .43, raised * .8);
    const smile = Math.max(delight, (duet?.squeeze ?? 0) * .18);
    pose.current.gesture = smile ? { ...placement, cheer: Math.max(cheer, smile) } : placement;
    const lean = MathUtils.smoothstep(elapsed.current, 5.4, 6.6);
    root.position.set(feet.x, feet.y + .02, feet.z);
    root.rotation.y = yaw;
    if (finished) root.scale.setScalar(MathUtils.lerp(1.12, .88, MathUtils.smoothstep(elapsed.current, .1, 2)));
    if (!portrait && !reduced) {
      const mark = trail.step(root.position, root.rotation.y, root.scale.x, stride, t);
      // Hear the trip home too, but keep idle wandering quiet.
      if (mark && footsteps && !away && !finished && (holding || now - track.time < 1350)) {
        cozyAudio.playSnowStep(foot.set(mark.x, 0, mark.z).project(camera).x);
      }
    }
    platform.current.visible = riding > .01;
    platform.current.scale.setScalar(riding);
    const step = stride * walk.forward;
    const shuffle = stride * walk.across;
    const hop = .084 * Math.abs(stride) + .115 * cheer * (1 - walk.grip) + lift - crouch;
    coat.current.position.set(.042 * stride, hop - .17 * bend, .11 * bend);
    const roll = -.046 * stride - side * waveLift * .095 + side * (seat?.sharedLean ?? 0) * (1 - walk.grip);
    coat.current.rotation.set(.18 * bend + Math.abs(step) * .064, 0, roll);
    pose.current.lean = lean;
    const watching = partnerHolding && !scripted && !away && !holding && !reduced;
    const focus = attention.current;
    const watch = focus.watch = damp(focus.watch, watching ? 1 : 0, watching ? 9 : 5);
    const gaze = builderAttention(placement, watch, watching, holding, reduced);
    focus.dip = damp(focus.dip, gaze.dip, 18);
    const duetLook = duet?.look ?? 0;
    const look = scripted ? (portrait ? -.34 : .07) + turn * .72 + duetLook * .27 : gaze.turn;
    const dip = scripted ? nod * .34 + duetLook * .042 : focus.dip;
    pose.current.glance = scripted ? .016 + turn * .035 + duetLook * .12 : gaze.glance;
    head.current.rotation.y = damp(head.current.rotation.y, -side * (look + lean * .12), 9);
    head.current.rotation.x = tilt + dip - cheer * .11 + breath + .13 * lean + .38 * bend + .51 * rest - delight * .17;
    head.current.rotation.z = -side * (.09 + cheer * .17 - lean * .33 - waveLift * .15) +
      breath + stride * .079 + side * .24 * rest;
    head.current.position.x = -side * .035 * lean;
    head.current.position.y = 1.235 + breath + cheer * .063 - nod * .081 - .115 * rest;
    for (const sign of [-1, 1]) {
      const boot = sign < 0 ? left.current : right.current;
      const arm = sign < 0 ? leftArm.current : rightArm.current;
      boot.rotation.x = step * sign * .75;
      boot.rotation.z = -sign * shuffle * .42;
      boot.position.y = .4 + Math.max(0, sign * Math.cos(walk.phase)) * walk.speed * .116 + lift;
      const wave = sign === side ? .51 + cheer * .56 + breath * 2 + 1.65 * hello : .43 + cheer * 1.57 + lean * .24;
      const waving = sign === side ? waveLift : 0;
      const reach = Math.max(waving, raised);
      const angle = waving ? 2.04 + .33 * (emotePose?.waveSwing ?? 0) : 2.08;
      const pitch = MathUtils.lerp(-.64 - sign * step * .79 - rest * .4, -1.63 + bend * .56, walk.grip);
      arm.rotation.set(MathUtils.lerp(pitch, .37, reach), 0,
        sign * MathUtils.lerp(MathUtils.lerp(wave, .37, walk.grip), angle, reach));
      arm.scale.y = 1 + .53 * walk.grip;
      if (duet) poseDuetArm(arm, feet, side, sign, sign === side ? duet.firstGrip : duet.finalGrip, duet.squeeze);
    }
    const posing = delight > 0 || lift > 0 || crouch > 0;
    if ((duet && track.atDoor && !wasAtDoor) || posing || motion.posed ||
      (!reduced && ((finished ? !track.atDoor : moved) || age < seatGestureSeconds || walk.grip > .02 ||
      (rest > .01 && rest < .99) || (watch > .01 && watch < .99)))) {
      gl.shadowMap.needsUpdate = true;
    }
    motion.posed = posing;
  }, -1);

  return (
    <>
      {!portrait && !reduced && <BootMarks trail={trail} />}
      <group ref={body} scale={beforeGarden ? 1.38 : 1.12}>
        <mesh ref={platform} geometry={steps[side < 0 ? 0 : 1]} material={material} castShadow visible={false} />
        <group ref={coat}>
          <mesh geometry={suit.coat} material={material} castShadow />
          <group ref={head} position={[0, 1.235, .03]} rotation={[tilt, 0, -side * .09]}>
            <mesh geometry={suit.head} material={material} castShadow />
            <Expression side={side} still={reduced} pose={pose} />
          </group>
          {[-1, 1].map(sign => (
            <mesh key={sign} ref={sign < 0 ? leftArm : rightArm} geometry={suit.arm} material={material}
              position={[sign * .252, .742, .02]} rotation={[-.64, 0, sign * .41]} castShadow />
          ))}
        </group>
        {[-1, 1].map(sign => (
          <mesh key={sign} ref={sign < 0 ? left : right} geometry={boot} material={material}
            position={[sign * .17, .4, 0]} castShadow />
        ))}
        {reaction && (
          <BuilderReactionEffect reaction={reaction} body={body} motion={reactionMotion} side={side} still={reduced} />
        )}
      </group>
    </>
  );
}
