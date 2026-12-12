import {
  blue,
  brass,
  cream,
  dark,
  gold,
  ink,
  plum,
  red,
  tau,
  teal,
  trim,
  wood,
  type Model,
  type Parts,
} from './parts';

export function dragon({ fixed: s }: Model) {
  trim(s, wood, 4.8);
  for (const a of [-1, 1]) {
    s.block(ink, a * 2.69, 8.16, 0, 8.39, 0.53, 9.22, -a * 0.92);
    for (let i = 0; i < 10; i++)
      s.block(i % 2 ? teal : ink, a * (0.44 + 0.51 * i), 11.7 - 0.66 * i, 0, 0.92, 0.25, 9.11, -a * 0.92);
    s.rod(gold, [a * 5.41, 4.65, 4.6], [-a * 0.26, 11.97, 4.6], 0.13);
    s.curve(wood, 0.34, [
      [0, 11.75, 4.19],
      [1.82 * a, 12.38, 4.28],
      [2.54 * a, 13.66, 4.32],
      [3.53 * a, 13.79, 4.32],
    ]);
    s.ball(gold, a * 2.8, 13.72, 4.41, 0.88, 0.62, 0.4);
    s.ball(gold, a * 3.47, 13.56, 4.42, 0.82, 0.35, 0.38);
    s.ball(dark, a * 2.99, 13.86, 4.83, 0.12);
    s.rod(gold, [2.37 * a, 13.88, 4.36], [1.67 * a, 14.74, 4.36], 0.29, 0);
    s.rod(red, [a * 4.55, 0, 3.68], [a * 4.55, 5.65, 3.68], 0.29);
    s.ball(red, a * 4.55, 2.58, 4.03, 1.19, 1.19, 0.21);
    s.ring(gold, a * 4.55, 2.58, 4.24, 1.16, 0.13, false);
    s.ball(brass, a * 4.55, 2.58, 4.29, 0.49, 0.49, 0.29);
  }
  s.block(wood, 0, 11.65, 0, 0.74, 0.6, 9.44);
  s.ball(gold, 0, 10.28, 4.33, 0.69, 0.69, 0.24);
}

function dome(s: Parts, x: number, y: number, z: number, r: number, tint: string) {
  s.lathe(tint, x, y, z, [
    [0, 0],
    [r * 0.81, 0],
    [r, 0.49 * r],
    [r, 0.8 * r],
    [0.82 * r, 1.08 * r],
    [0.33 * r, 1.44 * r],
    [0, 1.95 * r],
  ]);
  s.ring(gold, x, y + 0.088 * r, z, 0.83 * r, 0.095 * r);
  s.ball(gold, x, y + 1.93 * r, z, 0.121 * r);
}

export function moon({ fixed: s }: Model) {
  trim(s, plum, 5);
  dome(s, 0, 8.37, -0.9, 3.28, ink);
  for (const a of [-1, 1]) {
    const x = 4.55 * a;
    s.drum(blue, x, 4.09, 0.45, 1.28, 8.2, 1.16, 12);
    for (const y of [1, 5.33, 7.94]) s.ring(gold, x, y, 0.45, 1.3, 0.14);
    dome(s, x, 8.14, 0.45, 1.9, a === 1 ? plum : teal);
    for (let i = 0; i < 3; i++) s.ball(cream, x, 2.5 + i * 2.26, 1.59, 0.42, 0.76, 0.14);
  }
  const rim: [number, number][] = [];
  for (let i = 0; i <= 34; i++) {
    const a = 0.81 + ((tau - 1.62) * i) / 34;
    rim.push([-2.07 + 4 * Math.cos(a), 11.12 + 4 * Math.sin(a)]);
  }
  for (let i = 0; i <= 28; i++) {
    const a = -1.2 - ((tau - 2.4) * i) / 28;
    rim.push([-0.42 + 3.1 * Math.cos(a), 11.12 + 3.1 * Math.sin(a)]);
  }
  s.panel(gold, 2.76, 0.56, rim);
  s.rod(brass, [0.48, 13.88, 3], [0.48, 11.77, 3], 0.035);
  s.ball('#ffdc6e', 0.48, 11.36, 3, 0.52, 0.65, 0.52);
  s.ring(gold, 0.48, 11.36, 3, 0.79, 0.057, false);
}
