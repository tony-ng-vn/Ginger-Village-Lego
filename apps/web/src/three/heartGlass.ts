import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './miniatures';

// Both halves use this outline with one mirrored at the join.
const pane = new THREE.Shape();
pane.moveTo(0, 0.34);
pane.bezierCurveTo(0.42, 0.92, 1.02, 0.6, 1.02, 0.08);
pane.bezierCurveTo(1.02, -0.28, 0.58, -0.6, 0, -1.1);
pane.closePath();

const frame = new THREE.ExtrudeGeometry(pane, {
  depth: 0.055, bevelThickness: 0.02, bevelSize: 0.025, bevelSegments: 2, curveSegments: 9,
});
const biscuitRim = paint(frame.clone().scale(1.12, 1.13, 1), '#ffdfaa');
const rimPositions = biscuitRim.getAttribute('position');
const rimColors = biscuitRim.getAttribute('color');
const toast = new THREE.Color('#b47444');
const crumb = new THREE.Color('#ffdfaa');
const tint = new THREE.Color();
const { clamp, smoothstep } = THREE.MathUtils;
for (let i = 0; i < rimPositions.count; i++) {
  tint.copy(toast).lerp(crumb, smoothstep(rimPositions.getZ(i), -.02, .054));
  rimColors.setXYZ(i, tint.r, tint.g, tint.b);
}

export const heartTrim = mergeGeometries([
  biscuitRim,
  paint(frame.clone().scale(1.01, 1, 1).translate(0, 0, .071), '#a34319'),
  paint(new RoundedBoxGeometry(.078, 1.34, .08, 1, .022).translate(.039, -.353, .264), '#b44c1c'),
  paint(new RoundedBoxGeometry(.94, .098, .085, 1, .027).translate(.47, -.023, .264), '#aa451b'),
]);

const curveSegments = 12;
const curve = pane.getPoints(curveSegments).slice(0, -1);
const bounds = new THREE.Box2().setFromPoints(curve).expandByScalar(.045);
const size = bounds.getSize(new THREE.Vector2());

function glassGeometry() {
  const glass = new THREE.ExtrudeGeometry(pane, {
    depth: .055, bevelThickness: .06, bevelSize: .091, bevelOffset: -.066, bevelSegments: 1, curveSegments,
  });
  const positions = glass.getAttribute('position');
  const uv = glass.getAttribute('uv');
  for (let i = 0; i < positions.count; i++) {
    // Keep the edge of the mould on its own side when the two pieces meet.
    const x = Math.max(0, positions.getX(i));
    const y = positions.getY(i);
    positions.setX(i, x);
    uv.setXY(i, (x - bounds.min.x) / size.x, (y - bounds.min.y) / size.y);
  }
  glass.computeVertexNormals();
  glass.clearGroups();
  return mergeVertices(glass.scale(.94, .92, 1).translate(0, 0, .15));
}

export const heartGlass = glassGeometry();

// The curve runs clockwise. Its right-hand side is inside the glass.
function distanceToRim(x: number, y: number) {
  let nearest = Infinity;
  let inside = true;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]!;
    const b = curve[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const px = x - a.x;
    const py = y - a.y;
    const along = clamp((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1);
    const distance = (px - along * dx) ** 2 + (py - along * dy) ** 2;
    if (distance < nearest) {
      nearest = distance;
      inside = dx * py <= dy * px;
    }
  }
  return Math.sqrt(nearest) * (inside ? 1 : -1);
}

const width = 64;
const height = 128;

function glassTexture(pixels: Uint8Array<ArrayBuffer>) {
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function glazing() {
  const rubyPixels = new Uint8Array(width * height * 4);
  const honeyPixels = new Uint8Array(rubyPixels.length);
  const rubyRim = new THREE.Color('#500e27');
  const rubyBevel = new THREE.Color('#9f2343');
  const rubyBody = new THREE.Color('#94243b');
  const rubyCenter = new THREE.Color('#e34f5d');
  const honeyRim = new THREE.Color('#752119');
  const honeyBevel = new THREE.Color('#cb5728');
  const honeyBody = new THREE.Color('#eb9c47');
  const honeyCenter = new THREE.Color('#ffdc88');
  const sky = new THREE.Color('#fff0ed');
  const body = new THREE.Color();
  const color = new THREE.Color();
  const rgb = { r: 0, g: 0, b: 0 };

  for (let row = 0; row < height; row++) {
    const y = bounds.min.y + size.y * (row + .5) / height;
    for (let column = 0; column < width; column++) {
      const x = bounds.min.x + size.x * (column + .5) / width;
      const offset = (row * width + column) * 4;
      const edge = distanceToRim(x, y);
      const cut = smoothstep(x, .005, .058);
      const bevel = smoothstep(edge, -.018, .073) * cut;
      const interior = smoothstep(edge, .056, .23) * cut;
      const core = 1 - smoothstep(Math.hypot((x - .36) * 1.2, (y + .14) * .83), .11, .72);

      // A curved reflection has a bright lip and a broader, softer shoulder.
      const arc = .47 - 1.23 * (x - .43) ** 2 - .12 * (x - .43);
      const ribbon = smoothstep(x, .12, .34) * (1 - smoothstep(x, .71, .94));
      const lip = 1 - smoothstep(Math.abs(y - arc), .009, .033);
      const shoulder = 1 - smoothstep(Math.abs(y - arc + .034), .02, .115);
      const reflection = ribbon * (.59 * lip + .17 * shoulder);

      body.copy(rubyBody).lerp(rubyCenter, core);
      color.copy(rubyRim).lerp(rubyBevel, bevel).lerp(body, interior).lerp(sky, reflection)
        .getRGB(rgb, THREE.SRGBColorSpace);
      rubyPixels.set([rgb.r * 255, rgb.g * 255, rgb.b * 255, 255], offset);

      body.copy(honeyBody).lerp(honeyCenter, core);
      color.copy(honeyRim).lerp(honeyBevel, bevel).lerp(body, interior).lerp(sky, reflection * .19)
        .getRGB(rgb, THREE.SRGBColorSpace);
      honeyPixels.set([rgb.r * 255, rgb.g * 255, rgb.b * 255, 255], offset);
    }
  }

  return { ruby: glassTexture(rubyPixels), honey: glassTexture(honeyPixels) };
}

export const heartGlazing = glazing();
