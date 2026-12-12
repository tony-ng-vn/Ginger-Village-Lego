import type { Vector3 } from 'three';

export const printLife = 3.6;
export const printLimit = 8;
interface Print {
  x: number;
  z: number;
  yaw: number;
  size: number;
  time: number;
}

export class SnowTrail {
  readonly prints: Print[] = [];
  private foot = 0;

  reset() {
    this.foot = 0;
    this.prints.length = 0;
  }

  step(position: Pick<Vector3, 'x' | 'y' | 'z'>, yaw: number, size: number, stride: number, time: number) {
    while (this.prints.length && time - this.prints[0]!.time >= printLife) this.prints.shift();
    if (Math.abs(stride) < .63 || Math.sign(stride) === this.foot) return;
    this.foot = Math.sign(stride);

    const offset = this.foot * .17 * size;
    const x = position.x + Math.cos(yaw) * offset;
    const z = position.z - Math.sin(yaw) * offset;
    const edge = Math.max(Math.abs(x), Math.abs(z));
    // A step on the lift, on the plate or beyond the level snow leaves no mark.
    if (position.y > .09 || edge < 4.36 || edge > 7.55) return;
    if (this.prints.length === printLimit) this.prints.shift();
    const mark = { x, z, yaw, size, time };
    this.prints.push(mark);
    return mark;
  }
}
