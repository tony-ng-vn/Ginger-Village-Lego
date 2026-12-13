import { MathUtils } from 'three';

// The lane bends by 5.5 units. Keep powder flat through the last pawprint
// on the outside of the bend, including the next row of the ground mesh.
export function drift(z: number) {
  return MathUtils.smoothstep(z, 21.5, 27) + MathUtils.smoothstep(-z, 17.5, 23);
}

function trail(i: number, foot: number) {
  const a = i / 8 * 1.25;
  const x = 4.7 - (4.4 + foot) * Math.cos(a);
  const z = 10.72 + (3.4 + foot) * Math.sin(a);
  return { x, z, a };
}

export function pawprint(i: number) {
  return trail(i, i % 2 ? -.145 : .145);
}

export const walkSeconds = 6 * .32;
export function gatePose(seconds: number, again = false) {
  const t = MathUtils.clamp(seconds / .32, 0, again ? 1 : 6);
  const flight = t % 1;
  const y = 4 * flight * (1 - flight) * .48;
  const { x, z, a } = trail(again ? 0 : Math.max(0, 8 - t * 2), .145);
  const turn = again ? 1 : MathUtils.smoothstep(t, 3.64, 4.84);
  const side = again ? 1 : MathUtils.clamp((t - 4) / 2, 0, 1);
  const yaw = MathUtils.lerp(Math.PI + a, .26, turn);
  return { x: x + side * 2.42, y, z, yaw };
}
