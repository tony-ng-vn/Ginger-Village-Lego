import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { EmoteKind } from '@gingerbread/domain';
import {
  CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, MathUtils,
  MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, Shape, TorusGeometry,
  TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { builderReactionAge, reactionOffset, type BuilderReaction } from './builderReaction';
import { clay, paint } from './miniatures';

const { smoothstep } = MathUtils;
const cream = '#fff1cf';
const ceramic = '#b74737';
const glaze = new MeshStandardMaterial({ vertexColors: true, roughness: .48 });

const heartOutline = new Shape()
  .moveTo(0, .12)
  .bezierCurveTo(-.16, .36, -.4, .22, -.31, .01)
  .bezierCurveTo(-.26, -.13, -.085, -.23, 0, -.32)
  .bezierCurveTo(.085, -.23, .26, -.13, .31, .01)
  .bezierCurveTo(.4, .22, .16, .36, 0, .12);
const heart = paint(new ExtrudeGeometry(heartOutline, {
  depth: .13, bevelSize: .046, bevelThickness: .045, bevelSegments: 2, curveSegments: 12,
}).translate(0, 0, -.065), '#ec4e6b');

const mugProfile = ([
  [0, -.21], [.17, -.21], [.221, -.197], [.24, -.16], [.262, .095],
  [.254, .126], [.218, .132], [.204, .096], [.182, -.15], [0, -.15],
] as const).map(([radius, height]) => new Vector2(radius, height));
const mug = mergeGeometries([
  paint(new LatheGeometry(mugProfile, 24), ceramic),
  paint(new TorusGeometry(.235, .022, 8, 24).rotateX(Math.PI / 2).translate(0, .122, 0), cream),
  paint(new TorusGeometry(.114, .039, 8, 20).translate(.271, -.027, 0), ceramic),
  paint(new CylinderGeometry(.213, .21, .018, 24).translate(0, .085, 0), '#602b22'),
  clay([
    [cream, -.058, .104, .047, .043, .029],
    ['#ffd9b3', .049, .104, -.061, .038, .024],
  ]),
]);
const steam = new TubeGeometry(new CatmullRomCurve3([
  new Vector3(-.02, 0, 0),
  new Vector3(.045, .065, .01),
  new Vector3(.067, .136, 0),
  new Vector3(.009, .209, -.018),
  new Vector3(-.029, .279, 0),
]), 10, .023, 5, false);
const steamMaterial = new MeshBasicMaterial({ color: cream, transparent: true, opacity: .72, depthWrite: false });

// The tiny pennant can stand in for a wave when a mitten is busy.
const pennantOutline = new Shape()
  .moveTo(-.16, -.02)
  .quadraticCurveTo(.035, .05, .235, -.03)
  .lineTo(.125, .09)
  .lineTo(.26, .181)
  .quadraticCurveTo(.018, .281, -.16, .202)
  .closePath();
const pennant = paint(new ExtrudeGeometry(pennantOutline, {
  depth: .028, bevelSize: .014, bevelThickness: .015, bevelSegments: 2, curveSegments: 10,
}).translate(0, 0, -.014), '#dc8241');
const pennantPole = clay([
  [cream, -.163, -.056, 0, .036, .345],
  ['#c7534b', -.163, -.2, .017, .037, .025, .028, -.55],
  ['#c7534b', -.163, -.09, .017, .037, .025, .028, -.55],
  ['#e4a346', -.163, .28, 0, .055, .055],
]);

const sugar = new OctahedronGeometry(1);
const sprinkle = new CapsuleGeometry(.33, 1.35, 3, 8);
const gold = new MeshStandardMaterial({ color: '#ffc45d', roughness: .4, emissive: '#694018', emissiveIntensity: .35 });
const ice = new MeshStandardMaterial({ color: '#a9f2e7', roughness: .36, emissive: '#1e6459', emissiveIntensity: .3 });
const ruby = new MeshStandardMaterial({ color: '#ee6174', roughness: .52 });
const stars = [
  { x: -.06, y: .05, z: 0, size: .19, roll: -.2, material: gold },
  { x: .218, y: .265, z: -.03, size: .095, roll: .2, material: ice },
  { x: .262, y: -.11, z: .056, size: .072, roll: .15, material: gold },
  { x: -.284, y: -.153, z: .08, size: .093, roll: -.18, material: ice },
];
const confetti = [
  { x: -.23, y: .1, z: .07, size: .115, roll: -.54, material: ruby },
  { x: .018, y: .245, z: -.04, size: .132, roll: .32, material: gold },
  { x: .225, y: .035, z: .06, size: .108, roll: .7, material: ice },
];

// Offsets are measured across the viewer's sightline to keep the face clear.
const anchors: Record<EmoteKind, { across: number; height: number }> = {
  wave: { across: .91, height: 1.42 },
  sparkle: { across: .85, height: 1.79 },
  cheer: { across: .93, height: 1.57 },
  heart: { across: .83, height: 1.31 },
  cocoa: { across: .83, height: 1.16 },
};

export function BuilderReactionEffect({ reaction, body, motion, side, still }: {
  reaction: BuilderReaction;
  body: RefObject<Group>;
  motion: RefObject<{ readonly allowed: boolean }>;
  side: number;
  still: boolean;
}) {
  const anchor = useRef<Group>(null!);
  const edge = useRef(new Vector3());
  const pieces = useRef<Group>(null!);
  const { emote } = reaction;

  useFrame(({ camera }) => {
    const root = body.current;
    const prop = anchor.current;
    if (!root || !prop) return;
    const age = builderReactionAge(reaction, performance.now());
    prop.visible = age !== undefined && (emote !== 'wave' || still || !motion.current?.allowed);
    if (age === undefined || !prop.visible) return;

    const t = still ? 0 : age;
    const reveal = still ? .78 : smoothstep(t, 0, .21) * (1 - smoothstep(t, 2.47, 3.14));
    prop.visible = reveal > 0;
    if (!prop.visible) return;
    const { across, height } = anchors[emote];
    const rise = emote === 'heart' ? .76 * smoothstep(t, .12, 2.73) : .16 * smoothstep(t, 0, .46);
    const wave = still ? 0 : Math.sin(t * 4.6);
    const tip = edge.current.copy(root.position);
    tip.y += (height + rise) * root.scale.y;
    tip.applyMatrix4(camera.matrixWorldInverse);
    // Leave room for the arc and the moving mitten beside the prop.
    tip.x += side * (across + .94) * root.scale.x;
    const z = .59;
    tip.z += z * root.scale.z;
    const offset = reactionOffset(side, tip.applyMatrix4(camera.projectionMatrix).x);
    const x = offset.direction * (across + .045 * wave);
    const dx = camera.position.x - root.position.x;
    const dz = camera.position.z - root.position.z;
    const yaw = Math.atan2(dx, dz) - root.rotation.y;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    prop.position.set(x * cos + z * sin, height + rise + offset.lift, z * cos - x * sin);
    const slant = emote === 'cocoa' ? 0 : .31;
    prop.rotation.set(-slant, yaw + .3 * wave, -side * (.12 + .11 * wave), 'YXZ');
    prop.scale.setScalar(reveal);

    if (emote === 'cocoa') {
      pieces.current.children.forEach((wisp, index) => {
        const since = t - .16 - index * .45;
        const drift = Math.max(0, since) % 1.19 / 1.19;
        const puff = smoothstep(drift, 0, .18) * (1 - smoothstep(drift, .52, 1));
        wisp.visible = !still && since > 0;
        wisp.position.set((index ? .084 : -.087) + .075 * drift, .13 + .47 * drift, .022 * index);
        wisp.scale.setScalar(puff * (1 + .42 * drift));
      });
    }
    if (emote === 'sparkle' || emote === 'cheer') {
      const sparkle = emote === 'sparkle';
      const scatter = sparkle ? stars : confetti;
      const spread = still ? 1 : .62 + (sparkle ? .55 : .74) * smoothstep(t, 0, .75);
      const toss = still || sparkle ? 0 : .22 * (smoothstep(t, .17, .47) - smoothstep(t, .53, 1.1));
      pieces.current.children.forEach((piece, index) => {
        const { x, y, z, size, roll } = scatter[index]!;
        const flutter = still ? 0 : Math.sin(t * 6.2 + index * 2.4);
        const scale = size * (sparkle ? 1 + .17 * flutter : 1);
        piece.position.set(x * spread, y * spread + toss + .045 * flutter, z);
        piece.rotation.set(.18, .25 * flutter, roll + .33 * flutter + (sparkle ? 0 : toss * (index - 1)));
        piece.scale.set(scale * .69, scale * 1.23, scale * .53);
      });
    }
  });

  return (
    <group ref={anchor} visible={false} dispose={null}>
      {emote === 'heart' && <mesh geometry={heart} material={glaze} />}
      {emote === 'wave' && (
        <group scale={[side, 1, 1]}>
          <mesh geometry={pennantPole} material={glaze} />
          <mesh geometry={pennant} material={glaze} />
        </group>
      )}
      {emote === 'cocoa' && (
        <>
          <mesh geometry={mug} material={glaze} />
          <group ref={pieces}>
            <mesh geometry={steam} material={steamMaterial} />
            <mesh geometry={steam} material={steamMaterial} />
          </group>
        </>
      )}
      {(emote === 'sparkle' || emote === 'cheer') && (
        <group ref={pieces}>
          {(emote === 'sparkle' ? stars : confetti).map(({ material }, index) => (
            <mesh key={index} geometry={emote === 'sparkle' ? sugar : sprinkle} material={material} />
          ))}
        </group>
      )}
    </group>
  );
}
