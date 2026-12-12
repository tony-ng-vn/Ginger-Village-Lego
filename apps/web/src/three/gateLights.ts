import { MathUtils } from 'three';

type Light = { x: number; y: number; z: number; at: number };

// The camera faces the two fixed garden rails. Put the glow just in front of each sweet.
export const gateLights = [-1, 1].flatMap(side => {
  const lights: Light[] = [];
  for (const [x, at] of [[4.45, 1560], [3.5, 1970], [2.55, 2310]] as const) {
    lights.push({ x: side * x, y: .58, z: 6.84, at });
  }
  for (let i = 0; i < 6; i++) {
    lights.push({ x: side * 1.5, y: .3 + i * .42, z: 5.7, at: 2660 + i * 176 });
  }
  lights.push({ x: side * 1.19, y: 2.82, z: 5.7, at: 3730 });
  lights.push({ x: side * .87, y: 2.39, z: 5.7, at: 3930 });
  return lights;
});

export function gateBrightness(at: number, elapsed: number) {
  const age = elapsed - at;
  return MathUtils.smoothstep(age, -266, 0) * (1 - MathUtils.smoothstep(age, 25, 612));
}
