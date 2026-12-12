import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flour, randomSequence } from './miniatures';
import type { StudFinish } from './studGroups';

function biscuitGrain() {
  const size = 64;
  const random = randomSequence(721);
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels.fill(242 + Math.floor(random() * 13), i, i + 3);
  }
  // A few pits stay visible after mipmapping on a phone.
  for (let i = 0; i < 94; i++) {
    const x = Math.floor(random() * size);
    const y = Math.floor(random() * size);
    const radius = 1 + random() * 2;
    const depth = 14 + random() * 33;
    const edge = Math.ceil(radius);
    for (let dy = -edge; dy <= edge; dy++) {
      for (let dx = -edge; dx <= edge; dx++) {
        const falloff = Math.max(0, 1 - Math.hypot(dx, dy) / radius);
        const tx = (x + dx + size) % size;
        const ty = (y + dy + size) % size;
        const offset = (ty * size + tx) * 4;
        pixels.fill(Math.max(155, pixels[offset]! - depth * falloff), offset, offset + 3);
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const grain = biscuitGrain();
export const studMaterials = {
  biscuit: { map: grain, bumpMap: grain, bumpScale: .026, roughness: .59, vertexColors: true },
  icing: { bumpMap: flour, bumpScale: .017, roughness: .49, vertexColors: true },
  candy: { roughness: .3, vertexColors: true },
} satisfies Record<StudFinish, THREE.MeshStandardMaterialParameters>;

const studProfile = [
  [.408, .003, 1],
  [.337, .003, .56],
  [.303, .021, .67],
  [.3, .132, .91],
  [.292, .158, 1.03],
  [.267, .179, 1.14],
  [0, .179, 1.01],
] as const;

export function studKnob(height = .179) {
  const profile = studProfile.map(([radius, y]) => new THREE.Vector2(radius, y * height / .179));
  const knob = new THREE.LatheGeometry(profile, 16);
  const count = knob.getAttribute('position').count;
  const tint = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) {
    const shade = studProfile[i % studProfile.length]![2];
    tint.setXYZ(i, shade, shade, shade);
  }
  return knob.setAttribute('color', tint);
}

function brickBody(width: number, finish: StudFinish) {
  const iced = finish === 'icing';
  const body = new RoundedBoxGeometry(width - (iced ? .058 : .025), .99, iced ? .932 : .975, 1, iced ? .105 : .078);
  const points = body.getAttribute('position');
  const tint = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    const underside = 1 - THREE.MathUtils.smoothstep(y, -.494, -.397);
    const top = THREE.MathUtils.smoothstep(y, .38, .495);
    const light = 1 - .43 * underside + .07 * top;
    const toast = finish === 'biscuit' ? .26 * underside : 0;
    tint.setXYZ(i, light, light * (1 - .67 * toast), light * (1 - toast));
  }
  body.setAttribute('color', tint);
  return mergeVertices(body);
}

const dripLengths = [.085, .186, .112, .147, .099, .171];

function icingEdge(width: number) {
  const half = [width / 2 - .01, .491];
  const radius = .13;
  const outline: { x: number; z: number; nx: number; nz: number; drip: number }[] = [];
  for (let side = 0; side < 4; side++) {
    const angle = side * Math.PI / 2;
    const nx = Math.sin(angle);
    const nz = Math.cos(angle);
    const along = half[side % 2]! - radius;
    const across = half[(side + 1) % 2]! - radius;
    const count = (side % 2 === 0 ? width * 3 : 2) * 4;
    for (let i = 0; i <= count; i++) {
      const t = along * (2 * i / count - 1);
      const length = dripLengths[(Math.floor(i / 4) + side * 2) % dripLengths.length]!;
      outline.push({
        x: nx * (across + radius) + nz * t,
        z: nz * (across + radius) - nx * t,
        nx, nz,
        drip: length * Math.sin(Math.PI * (i % 4) / 4) ** 2,
      });
    }
    for (let corner = 1; corner < 3; corner++) {
      const turn = angle + corner * Math.PI / 6;
      const cx = Math.sin(turn);
      const cz = Math.cos(turn);
      outline.push({ x: nx * across + nz * along + cx * radius, z: nz * across - nx * along + cz * radius,
        nx: cx, nz: cz, drip: 0 });
    }
  }
  return outline;
}

// The tucked hem gives each drip a rounded underside without separate overlapping blobs.
function pipedIcing(width: number) {
  const outline = icingEdge(width);
  const profile = [
    [-.052, .198, 1, -.85, .64],
    [-.023, .192, 1, -.69, .76],
    [0, .23, .82, -.12, .96],
    [0, .38, .14, .18, 1.015],
    [-.047, .467, 0, .72, 1.08],
    [-.085, .497, 0, Math.PI / 2, 1.04],
  ] as const;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const stride = outline.length + 1;
  for (const [inset, y, drop, tilt, shade] of profile) {
    for (let i = 0; i < stride; i++) {
      const { x, z, nx, nz, drip } = outline[i % outline.length]!;
      position.push(x + nx * inset, y - drip * drop, z + nz * inset);
      normal.push(nx * Math.cos(tilt), Math.sin(tilt), nz * Math.cos(tilt));
      uv.push(i / outline.length * (2 * width + 2), y - drip * drop);
      color.push(shade * .97, shade * .99, shade);
    }
  }
  for (let row = 0; row < profile.length - 1; row++) {
    for (let i = 0; i < outline.length; i++) {
      const a = row * stride + i;
      const b = a + 1;
      const c = a + stride;
      index.push(a, b, c, b, c + 1, c);
    }
  }
  const top = profile.length * stride;
  for (const { x, z, nx, nz } of outline) {
    const px = x - .085 * nx;
    const pz = z - .085 * nz;
    position.push(px, .497, pz);
    normal.push(0, 1, 0);
    uv.push(px / width + .5, pz + .5);
    color.push(1.04 * .97, 1.04 * .99, 1.04);
  }
  const center = top + outline.length;
  position.push(0, .497, 0);
  normal.push(0, 1, 0);
  uv.push(.5, .5);
  color.push(1.02, 1.035, 1.04);
  for (let i = 0; i < outline.length; i++) index.push(top + i, top + (i + 1) % outline.length, center);
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    .setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    .setIndex(index);
}

const knob = studKnob();
const molds = new Map<string, THREE.BufferGeometry>();

// The carried brick and the placed batch use the same mold and color attributes.
export function brickMold(width: number, studs: boolean, finish: StudFinish) {
  const key = [width, studs, finish].join('/');
  const cached = molds.get(key);
  if (cached) return cached;
  const parts = [brickBody(width, finish)];
  if (finish === 'icing') parts.push(pipedIcing(width));
  for (let i = 0; studs && i < width; i++) {
    parts.push(knob.clone().translate(i - (width - 1) / 2, finish === 'icing' ? .497 : .495, 0));
  }
  const mold = mergeGeometries(parts);
  molds.set(key, mold);
  return mold;
}
