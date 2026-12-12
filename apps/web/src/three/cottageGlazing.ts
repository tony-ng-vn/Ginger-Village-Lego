import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brickMold } from './brickMold';

function roundRect(path: THREE.Path, width: number, height: number, radius: number) {
  const x = width / 2;
  const y = height / 2;
  path.moveTo(-x + radius, -y);
  path.lineTo(x - radius, -y);
  path.quadraticCurveTo(x, -y, x, -y + radius);
  path.lineTo(x, y - radius);
  path.quadraticCurveTo(x, y, x - radius, y);
  path.lineTo(-x + radius, y);
  path.quadraticCurveTo(-x, y, -x, y - radius);
  path.lineTo(-x, -y + radius);
  path.quadraticCurveTo(-x, -y, -x + radius, -y);
}

const centers = [-.455, .455];

function sashGeometry() {
  const sash = new THREE.Shape();
  const opening = new THREE.Path();
  roundRect(sash, .842, .872, .098);
  roundRect(opening, .768, .788, .063);
  sash.holes.push(opening);
  const rim = new THREE.ExtrudeGeometry(sash, {
    depth: .065, bevelThickness: .011, bevelSize: .013, bevelSegments: 1, curveSegments: 3,
  });
  const points = rim.getAttribute('position');
  const color = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
  for (let i = 0; i < points.count; i++) {
    const z = points.getZ(i);
    const light = THREE.MathUtils.lerp(.68, 1.08, THREE.MathUtils.smoothstep(z, -.01, .068));
    color.setXYZ(i, light, light * .987, light * .966);
  }
  rim.setAttribute('color', color);
  const trim = mergeVertices(rim);
  return mergeGeometries([brickMold(2, true, 'candy'), ...centers.map(x => trim.clone().translate(x, 0, .486))]);
}

export const sashBrick = sashGeometry();
const glass = new RoundedBoxGeometry(.8, .824, .074, 1, .032);
export const sugarGlass = mergeGeometries(centers.map(x => glass.clone().translate(x, 0, .503)));

// The glass face carries both the reflection and the falloff under the rim.
function glazing(warm: boolean) {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  const bottom = new THREE.Color('#91d6db');
  const top = new THREE.Color('#326388');
  const sky = new THREE.Color('#eafaff');
  const pane = new THREE.Color();
  const { smoothstep } = THREE.MathUtils;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      const rim = smoothstep(edge, 0, 8);
      const diagonal = y - 1.17 * x + 1.3 * Math.sin(x * .19);
      const reflection = .51 * smoothstep(diagonal, 4, 9) * (1 - smoothstep(diagonal, 16, 20));
      const streak = .36 * smoothstep(diagonal, 24, 25) * (1 - smoothstep(diagonal, 26, 28));
      if (warm) {
        const distance = Math.hypot((x - 30) / 44, (y - 25) / 49);
        const light = (1 - .62 * distance ** 2) * (.37 + .63 * rim);
        pane.setRGB(light, .93 * light ** 1.48, .78 * light ** 2.18)
          .lerp(sky, (reflection + streak) * .23 * rim);
      } else {
        pane.copy(bottom).lerp(top, smoothstep(y, 0, size - 1))
          .lerp(sky, reflection + streak).multiplyScalar(.45 + .55 * rim);
      }
      pixels.set([pane.r * 255, pane.g * 255, pane.b * 255, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export const daylight = glazing(false);
export const candlelight = glazing(true);
