import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clay, paint } from './miniatures';

const spring = -.245;
const sill = -.826;
const opening = .553;
const archRadius = .75;
const courses = [sill, -.632, -.437, spring, -.004, .245, .521, .751];
export const recessBack = -.408;

function batch(parts: THREE.BufferGeometry[]) {
  const unindexed = parts.map(part => part.index ? part.toNonIndexed() : part);
  return mergeVertices(mergeGeometries(unindexed));
}

function cookieBox(w: number, h: number, d: number, radius = .035) {
  return new RoundedBoxGeometry(w, h, d, 1, radius);
}

function extrude(shape: THREE.Shape, back: number, front: number, bevel = 0) {
  return new THREE.ExtrudeGeometry(shape, {
    depth: front - back,
    curveSegments: 4,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  }).translate(0, 0, back);
}

function tint(
  geometry: THREE.BufferGeometry,
  vertexColor: (i: number, position: THREE.BufferAttribute, normal: THREE.BufferAttribute) => THREE.Color,
) {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const colors = new THREE.Float32BufferAttribute(position.count * 3, 3);
  for (let i = 0; i < position.count; i++) {
    const color = vertexColor(i, position, normal);
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  return geometry.setAttribute('color', colors);
}

function archWall(width: number, top: number, radius: number, back: number, front: number) {
  const shape = new THREE.Shape().moveTo(-width, sill).lineTo(-width, top)
    .lineTo(width, top).lineTo(width, sill).lineTo(radius, sill).lineTo(radius, spring);
  shape.absarc(0, spring, radius, 0, Math.PI, false);
  shape.lineTo(-radius, sill).closePath();
  return extrude(shape, back, front);
}

function archBrick(index: number) {
  const count = 9;
  const a = Math.PI * index / count + .032;
  const b = Math.PI * (index + 1) / count - .032;
  const far = index === 4 ? archRadius + .017 : archRadius;
  const near = opening + .019;
  const shape = new THREE.Shape().moveTo(far * Math.cos(a), spring + far * Math.sin(a));
  shape.absarc(0, spring, far, a, b, false);
  shape.lineTo(near * Math.cos(b), spring + near * Math.sin(b));
  shape.absarc(0, spring, near, b, a, true);
  shape.closePath();
  return extrude(shape, .416, .503, .011);
}

function shoulderBrick(side: number, bottom: number, top: number) {
  const radius = archRadius + .02;
  const shape = new THREE.Shape().moveTo(.961 * side, top).lineTo(.961 * side, bottom);
  for (let i = 0; i <= 10; i++) {
    const y = THREE.MathUtils.lerp(bottom, top, i / 10);
    const x = Math.sqrt(Math.max(0, radius ** 2 - (y - spring) ** 2));
    shape.lineTo(Math.max(.013, x) * side, y);
  }
  shape.closePath();
  return extrude(shape, .423, .466, .01);
}

function masonry() {
  const parts: THREE.BufferGeometry[] = [
    cookieBox(1.988, .174, .985, .054).translate(0, -.913, -.003),
    cookieBox(1.996, .132, 1.018, .038).translate(0, .776, .025),
  ];
  for (let row = 0; row < courses.length - 1; row++) {
    const bottom = courses[row]!;
    const top = courses[row + 1]!;
    const y = (bottom + top) / 2;
    const h = top - bottom - .026;
    const joint = row % 2 ? .13 : -.08;
    const backJoints = row % 2 ? [-.97, -.48, .48, .97] : [-.97, -.235, .39, .97];
    for (let i = 1; i < backJoints.length; i++) {
      const left = backJoints[i - 1]!;
      const right = backJoints[i]!;
      parts.push(cookieBox(right - left - .026, h, .079).translate((left + right) / 2, y, -.46));
    }
    for (const side of [-1, 1]) {
      parts.push(
        cookieBox(.086, h, joint + .435).translate(.943 * side, y, (joint - .46) / 2),
        cookieBox(.086, h, .378 - joint).translate(.943 * side, y, (joint + .404) / 2),
      );
      if (top <= spring) {
        parts.push(cookieBox(.41, h, .116).translate(.762 * side, y, .438));
      } else if (bottom < .52) {
        parts.push(shoulderBrick(side, bottom + .024, top - .016));
      }
    }
  }
  for (const x of [-.729, -.24, .244, .731]) {
    parts.push(cookieBox(.457, .199, .104).translate(x, .635, .442));
  }
  for (let i = 0; i < 9; i++) parts.push(archBrick(i));

  const baked = new THREE.Color();
  return batch(parts.map((part, index) => {
    const face = [.92, .76, .98, .83, .88, 1.03][index % 6]!;
    return tint(part, (i, _, normal) => {
      const toasted = .77 + .23 * THREE.MathUtils.smoothstep(normal.getY(i), -.85, .12);
      const shade = face * toasted;
      return baked.setRGB(shade * 1.04, shade, shade * .94);
    });
  }));
}

function frostedMantel() {
  const shape = new THREE.Shape().moveTo(-.943, .899).lineTo(-.943, .82);
  const drips = [.042, .071, .032, .07, .045, .098, .037, .072, .042];
  const width = 1.886 / drips.length;
  drips.forEach((length, index) => {
    const x = -.943 + width * index;
    shape.bezierCurveTo(x + width * .25, .817, x + width * .19, .8 - length, x + width * .53, .8 - length);
    shape.bezierCurveTo(x + width * .83, .8 - length, x + width * .76, .817, x + width, .82);
  });
  shape.lineTo(.943, .899).closePath();
  return batch([
    cookieBox(1.996, .177, 1.098, .069).translate(0, .911, .059),
    extrude(shape, .493, .584, .017),
    ...[-.684, .684].map(x => cookieBox(.236, .098, .121, .038).translate(x, .716, .519)),
    clay([
      ['#ffffff', -.692, .595, .557, .029, .028, .014],
      ['#ffffff', .688, .595, .557, .029, .028, .014],
    ]).deleteAttribute('color'),
  ]);
}

function stocking(side: number, color: string) {
  const shape = new THREE.Shape().moveTo(-.087 * side, .029);
  shape.lineTo(.096 * side, .029).lineTo(.089 * side, -.16);
  shape.bezierCurveTo(.084 * side, -.22, .166 * side, -.213, .206 * side, -.252);
  shape.bezierCurveTo(.27 * side, -.314, .208 * side, -.387, .138 * side, -.392);
  shape.bezierCurveTo(.069 * side, -.403, -.046 * side, -.379, -.079 * side, -.335);
  shape.quadraticCurveTo(-.116 * side, -.294, -.104 * side, -.222);
  shape.lineTo(-.087 * side, .029).closePath();
  return paint(extrude(shape, .455, .539, .022).translate(side * .684, .691, 0), color);
}

function firebox() {
  const back = new THREE.Shape().moveTo(-.586, sill).lineTo(.586, sill).lineTo(.586, spring);
  back.absarc(0, spring, .586, 0, Math.PI, false);
  back.lineTo(-.586, sill).closePath();
  const char = new THREE.Color('#27151a');
  const rim = new THREE.Color('#65382b');
  const shade = new THREE.Color();
  const parts = [
    extrude(back, -.446, recessBack),
    archWall(.626, .387, opening, recessBack, .413),
    cookieBox(1.139, .05, .925, .024).translate(0, -.836, .042),
  ];
  return batch(parts.map(part => tint(part, (i, pos) =>
    shade.copy(char).lerp(rim, THREE.MathUtils.smoothstep(pos.getZ(i), -.37, .51)))));
}

function log(angle: number, x: number, y: number, z: number) {
  // The radius changes at each cut end so the rings read even without a texture.
  const profile = [
    [0, -.379, '#c9844e'], [.037, -.379, '#ba6c36'], [.046, -.379, '#824728'],
    [.056, -.379, '#cf8a51'], [.075, -.376, '#b86b3c'], [.091, -.366, '#62331f'],
    [.1, -.32, '#6b3620'], [.095, -.07, '#7a412a'], [.097, .3, '#60301f'],
    [.083, .349, '#673821'], [.07, .358, '#c37d45'], [.058, .358, '#d79861'],
    [.047, .358, '#91502b'], [.037, .358, '#c37d45'], [0, .358, '#dd9b61'],
  ] as const;
  const bark = new THREE.LatheGeometry(profile.map(([r, along]) => new THREE.Vector2(r, along)), 10);
  const colors = profile.map(([, , color]) => new THREE.Color(color));
  const shade = new THREE.Color();
  tint(bark, (i, _, normal) => {
    const row = i % profile.length;
    const groove = Math.floor(i / profile.length) % 3 === 1 ? .55 : 1;
    return shade.copy(colors[row]!).multiplyScalar(Math.abs(normal.getY(i)) > .8 ? 1 : groove);
  });
  return bark.rotateZ(-Math.PI / 2).rotateY(angle).translate(x, y, z);
}

type FlameProfile = readonly (readonly [radius: number, height: number, lean: number])[];

function tongue(profile: FlameProfile, depth: number, x: number, z: number, core = false) {
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 12);
  const color = new THREE.Color();
  const edge = new THREE.Color(core ? '#ffd54d' : '#ff591a');
  const middle = new THREE.Color(core ? '#fff6b2' : '#ffbf31');
  const top = profile[profile.length - 1]![1];
  const positions = geometry.getAttribute('position');
  tint(geometry, (i, pos) => {
    const [radius, y, lean] = profile[i % profile.length]!;
    const exposure = Math.abs(pos.getZ(i)) / Math.max(.001, radius);
    const heat = THREE.MathUtils.smoothstep(exposure, .06, .85) * (1 - .55 * y / top);
    positions.setX(i, positions.getX(i) + lean);
    positions.setZ(i, positions.getZ(i) * depth);
    return color.copy(edge).lerp(middle, core ? .43 + heat * .57 : .24 + heat * .73);
  });
  return geometry.translate(x, 0, z);
}

function halo() {
  const geometry = new THREE.CircleGeometry(1, 24).scale(.506, .454, 1);
  const color = new THREE.Float32BufferAttribute(geometry.getAttribute('position').count * 4, 4);
  for (let i = 0; i < color.count; i++) color.setXYZW(i, 1, 1, 1, i === 0 ? .7 : 0);
  return geometry.setAttribute('color', color);
}

// Shared between the held piece, model preview and placed hearth.
export const hearthGeometry = {
  biscuit: masonry(),
  mortar: batch([
    archWall(.955, .763, opening + .009, -.466, .432),
    cookieBox(1.911, 1.592, .045, .015).translate(0, -.031, -.467),
  ]),
  icing: frostedMantel(),
  stockings: batch([stocking(-1, '#c42639'), stocking(1, '#087c6f')]),
  recess: firebox(),
  logs: batch([log(.46, -.03, -.747, .212), log(-.38, .033, -.704, .169)]),
  embers: clay([
    ['#f05a16', -.273, -.792, .345, .107, .028, .052, -.17],
    ['#ff9d25', -.137, -.797, .363, .071, .026, .047, .09],
    ['#ffcb43', .007, -.804, .377, .064, .02, .04, .12],
    ['#ff7b1b', .141, -.794, .366, .095, .027, .05, -.28],
    ['#e64c16', .259, -.794, .349, .075, .021, .048, .16],
  ]),
  flames: batch([
    tongue([[0, 0, 0], [.11, .014, 0], [.15, .10, -.014], [.13, .24, -.04], [.077, .36, -.078],
      [.04, .432, -.074], [0, .505, -.041]], .75, -.208, -.044),
    tongue([[0, 0, 0], [.14, .018, 0], [.172, .108, -.024], [.152, .262, -.05],
      [.098, .411, -.07], [.077, .516, -.038], [.053, .612, .016], [.031, .689, .039],
      [0, .758, .029]], .75, -.024, -.006),
    tongue([[0, 0, 0], [.095, .022, 0], [.129, .112, .019], [.112, .236, .053], [.062, .35, .075],
      [.038, .435, .07], [0, .553, .103]], .83, .17, .013),
    tongue([[0, 0, 0], [.101, .029, 0], [.11, .106, -.022], [.09, .223, -.03], [.051, .313, -.02],
      [.032, .385, .01], [0, .454, .003]], .55, .04, .094, true),
  ]),
  halo: halo(),
};
