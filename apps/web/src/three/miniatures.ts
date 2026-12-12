import {
  BufferAttribute, BufferGeometry, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  RepeatWrapping, SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A grayscale height map gives the clay, biscuit and sugar different grain at the same scale.
function crumbs(strength = 1) {
  const size = 128;
  const bytes = new Uint8Array(size * size * 4).fill(255);
  const next = randomSequence(816);
  for (let i = 0; i < size * size; i++) {
    const grain = next();
    const tone = Math.round(255 - strength * (44 - grain * 44 + (grain < .066 ? 80 : 0)));
    bytes.fill(tone, i * 4, i * 4 + 3);
  }
  const map = new DataTexture(bytes, size, size);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const biscuit = crumbs();
export const flour = crumbs(.36);

export function paint(shape: BufferGeometry, color: string) {
  const tint = new Color(color);
  const count = shape.getAttribute('position').count;
  const rgb = new BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) rgb.setXYZ(i, tint.r, tint.g, tint.b);
  return shape.setAttribute('color', rgb);
}

// A separate batch for each joint keeps the eyes, piping and knit stitches off the draw list.
export type Bead = [string, number, number, number, number, number, number?, number?];

export function clay(beads: Bead[]) {
  const parts = beads.map(([color, x, y, z, w, h, d = w, angle = 0]) => {
    const slices = w > .26 ? 24 : w < .075 ? 8 : 12;
    const shape = new SphereGeometry(1, slices, slices * .625);
    return paint(shape.scale(w, h, d).rotateZ(angle).translate(x, y, z), color);
  });
  return mergeGeometries(parts);
}
