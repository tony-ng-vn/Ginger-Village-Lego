import {
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paint } from '../miniatures';

export const cream = '#fff1d0',
  snow = '#fffafa',
  red = '#c62539',
  teal = '#056c70',
  mint = '#5ed8ac';
export const ink = '#202844',
  gold = '#f7b032',
  brass = '#b76820',
  wood = '#7a3920',
  dark = '#401e21';
export const pink = '#ff83a2',
  leaf = '#29824b',
  blue = '#4772b3',
  plum = '#803576',
  sky = '#8cdce7';
export const tau = Math.PI * 2;
export type Point = [number, number, number];

// All fixed pieces share one draw. Moving parts get a second batch around a local pivot.
export class Parts {
  private shapes: BufferGeometry[] = [];

  private add(g: BufferGeometry, tint: string, x: number, y: number, z: number) {
    const part = g.index ? g.toNonIndexed() : g;
    part.deleteAttribute('uv');
    this.shapes.push(paint(part.translate(x, y, z), tint));
  }

  block(c: string, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, pitch = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(0.09, w / 5, h / 5, d / 5));
    this.add(g.rotateZ(roll).rotateX(pitch), c, x, y, z);
  }

  ball(c: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, roll = 0) {
    const detail = rx > 1 ? 28 : 12;
    const g = new SphereGeometry(1, detail, detail / 2).scale(rx, ry, rz).rotateZ(roll);
    this.add(g, c, x, y, z);
  }

  drum(c: string, x: number, y: number, z: number, bottom: number, h: number, top = bottom, sides = 24) {
    this.add(new CylinderGeometry(top, bottom, h, sides), c, x, y, z);
  }

  ring(c: string, x: number, y: number, z: number, radius: number, tube: number, flat = true) {
    this.add(new TorusGeometry(radius, tube, 8, 36).rotateX(flat ? Math.PI / 2 : 0), c, x, y, z);
  }

  lathe(c: string, x: number, y: number, z: number, outline: [number, number][], sides = 36) {
    this.add(
      new LatheGeometry(
        outline.map(([r, h]) => new Vector2(r, h)),
        sides,
      ),
      c,
      x,
      y,
      z,
    );
  }

  rod(c: string, a: Point, b: Point, start: number, end = start) {
    const from = new Vector3(...a);
    const to = new Vector3(...b);
    const axis = to.clone().sub(from);
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.clone().normalize());
    const g = new CylinderGeometry(end, start, axis.length(), start > 0.4 ? 24 : 10);
    const center = from.lerp(to, 0.5);
    this.add(g.applyQuaternion(q), c, center.x, center.y, center.z);
  }

  curve(c: string, radius: number, points: Point[]) {
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    this.add(new TubeGeometry(path, points.length * 5, radius, 9), c, 0, 0, 0);
  }

  panel(c: string, z: number, depth: number, corners: [number, number][]) {
    const outline = new Shape(corners.map((p) => new Vector2(...p)));
    const g = new ExtrudeGeometry(outline, { depth, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
    this.add(g, c, 0, 0, z);
  }

  finish() {
    return this.shapes.length ? mergeGeometries(this.shapes) : null;
  }
}

export interface Model {
  fixed: Parts;
  moving: Parts;
  glass: Parts;
  pivot: Point;
  motion?: 'sails' | 'hands' | 'float' | 'swing' | 'turn' | 'flames';
}

export function flag(s: Parts, x: number, y: number, z: number, c = red) {
  s.rod(brass, [x, y, z], [x, y + 1.55, z], 0.061);
  s.ball(gold, x, y + 1.6, z, 0.13);
  s.panel(c, z, 0.07, [
    [x, y + 0.65],
    [x + 1.42, y + 1.21],
    [x, y + 1.47],
  ]);
}

export function porthole(s: Parts, x: number, y: number, z: number, r: number) {
  s.ball(ink, x, y, z, r, r, 0.16);
  s.ring(gold, x, y, z + 0.13, r, 0.085, false);
  s.ball(sky, x - r * 0.27, y + r * 0.31, z + 0.17, r * 0.42, r * 0.18, 0.035, 0.62);
}

export function trim(s: Parts, c: string, y: number, w = 10.5, d = 8.75) {
  s.block(c, 0, y, 0, w, 0.38, d);
  for (let i = 1; i < w; i++) s.drum(c, i - w / 2, y + 0.23, d / 2 - 0.37, 0.21, 0.14);
}
