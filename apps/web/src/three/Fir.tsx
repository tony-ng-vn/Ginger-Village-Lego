import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, randomSequence } from './miniatures';

function keepProfileBands(shape: THREE.LatheGeometry, first: number, last: number) {
  const { points, segments } = shape.parameters;
  const indices: number[] = [];
  for (let slice = 0; slice < segments; slice++) {
    for (let ring = first; ring < last; ring++) {
      const a = slice * points.length + ring;
      const b = a + points.length;
      // The axis needs one triangle per slice because its two vertices coincide.
      if (points[ring]!.x > 0) indices.push(a, b, a + 1);
      if (points[ring + 1]!.x > 0) indices.push(b + 1, a + 1, b);
    }
  }
  shape.setIndex(indices);
}

// The snow rests on the same drooping tips as the needles, even when seen from above.
export function createFirGeometry(foliage: string) {
  const parts: THREE.BufferGeometry[] = [];
  const next = randomSequence(140);
  parts.push(paint(new THREE.CylinderGeometry(.1, .18, .95, 10).translate(0, .45, 0), '#743c30'));
  for (let level = 0; level < 5; level++) {
    const radius = 1.04 - level * .169;
    const height = level * .62 + .58;
    const lobes = 10 - level;
    for (const snow of [false, true]) {
      const rings = snow
        ? [[0, .04], [.78, -.025], [.95, .052], [.96, .17], [.86, .29], [.58, .49], [.28, .89], [.14, 1], [0, 1.02]]
        : [[0, 0], [.96, -.15], [1, -.09], [.89, .08], [.24, .79], [0, .89]];
      const shape = new THREE.LatheGeometry(rings.map(([x, y]) => new THREE.Vector2(x, y)), lobes * 6);
      const points = shape.getAttribute('position');
      const tint = paint(shape, snow ? '#f6faff' : foliage).getAttribute('color');
      for (let i = 0; i < points.count; i++) {
        const u = Math.floor(i / rings.length) * Math.PI / (3 * lobes);
        const wave = Math.cos(u * lobes) * .5 + Math.cos(u * 3) * .22 + .28 * Math.cos(u * 5);
        const distance = rings[i % rings.length]![0]!;
        const size = radius * (1 + wave * .185);
        const y = points.getY(i);
        const drop = (.13 + .21 * wave) * distance ** 2;
        points.setXYZ(i, points.getX(i) * size, height + y - drop, points.getZ(i) * size);
        const light = .56 + .44 * THREE.MathUtils.smoothstep(y, -.06, .41);
        tint.setXYZ(i, tint.getX(i) * light, tint.getY(i) * light, tint.getZ(i) * (.18 + .82 * light));
      }
      shape.computeVertexNormals();
      // Bake normals before trimming so the exposed rims keep their rounded shading.
      if (snow) {
        // The underside is buried, and the next tier covers every peak below the crown.
        keepProfileBands(shape, 1, level === 4 ? rings.length - 1 : 6);
      } else {
        // The frosting covers the needle profile above the outer rim.
        keepProfileBands(shape, 0, 3);
      }
      parts.push(shape.rotateY(level * 1.47));
    }
    for (let i = 0; i < lobes; i++) {
      const u = i * Math.PI * 2 / lobes + level * 1.47;
      const r = .068 + .035 * next();
      parts.push(paint(new THREE.SphereGeometry(r, 8, 5).translate(
        Math.sin(u) * radius, height + .07 + .06 * Math.sin(i), Math.cos(u) * radius,
      ), i % 2 === 0 ? '#cc1535' : '#ffb625'));
    }
  }
  return mergeGeometries(parts);
}

const spruce = createFirGeometry('#11604e');

export function Fir({ height = 4, color }: { height?: number; color?: string }) {
  const tree = useMemo(() => color ? createFirGeometry(color) : spruce, [color]);
  return (
    <mesh geometry={tree} scale={height / 4} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={.75} />
    </mesh>
  );
}
