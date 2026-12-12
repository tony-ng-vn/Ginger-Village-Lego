import {
  blue,
  brass,
  cream,
  dark,
  flag,
  gold,
  ink,
  porthole,
  red,
  sky,
  snow,
  tau,
  teal,
  trim,
  wood,
  type Model,
} from './parts';

export function express({ fixed: s }: Model) {
  trim(s, red, 5, 11, 9);
  s.block(ink, 0, 0.76, -1, 13.3, 1.2, 7.87);
  s.rod(teal, [3.5, 3.24, 0], [6.93, 3.24, 0], 2.58);
  s.rod(ink, [6.94, 3.24, 0], [7.21, 3.24, 0], 2.32);
  s.rod(gold, [7.21, 3.24, 0], [7.38, 3.24, 0], 0.82);
  for (const x of [4.8, 6.51]) s.rod(gold, [x, 3.24, 0], [x + 0.13, 3.24, 0], 2.61);
  for (const x of [-5.33, 5.09]) {
    s.ball(ink, x, 1.55, 3.85, 1.57, 1.57, 0.37);
    s.ring(red, x, 1.55, 4.14, 1.23, 0.19, false);
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8;
      s.block(gold, x + 0.58 * Math.cos(a), 1.55 + 0.58 * Math.sin(a), 4.21, 1.23, 0.16, 0.17, a);
    }
    s.ball(red, x, 1.55, 4.4, 0.44, 0.44, 0.18);
  }
  s.block(red, -5, 3.41, 0, 2.44, 4.31, 5.9);
  s.block(cream, -5, 5.74, 0, 3.06, 0.42, 6.25);
  s.block(ink, -5.19, 4.18, 3.02, 1.75, 1.73, 0.15);
  s.drum(ink, 5.65, 6.2, 0, 0.66, 2);
  s.drum(red, 5.65, 7.8, 0, 0.66, 1.57, 1.46);
  s.drum(ink, 5.65, 8.73, 0, 1.56, 0.38);
  s.ring(gold, 5.65, 8.83, 0, 1.54, 0.08);
  for (let i = 0; i < 4; i++)
    s.ball(snow, 5.68 - i * 0.61, 9.66 + i * 0.87, 0, 0.51 + i * 0.23, 0.66 + i * 0.19, 0.67 + i * 0.21);
}

export function boat({ fixed: s }: Model) {
  s.panel(wood, 3.89, 0.29, [
    [-7.51, 3.26],
    [-6.03, 0],
    [-1.19, 0],
    [-1.19, 1.1],
    [-5, 2.27],
  ]);
  s.panel(wood, 3.89, 0.29, [
    [7.51, 3.26],
    [6.03, 0],
    [1.19, 0],
    [1.19, 1.1],
    [5, 2.27],
  ]);
  for (const a of [-1, 1]) {
    s.curve(gold, 0.14, [
      [1.28 * a, 1.13, 4.21],
      [5 * a, 2.31, 4.21],
      [7.51 * a, 3.26, 4.21],
    ]);
    s.block(teal, 5.4 * a, 1.05, 0, 2.76, 2.06, 7.64);
    for (let i = 0; i < 2; i++) porthole(s, a * (4.56 + i * 1.38), 1.12, 4.2, 0.43);
    s.ring(red, a * 4, 3.11, 4.34, 0.72, 0.19, false);
    s.rod(dark, [0, 13.1, -1], [7 * a, 3.18, 2.88], 0.05);
  }
  s.drum(wood, 0, 9.53, 0, 0.21, 8.48);
  flag(s, 0, 13.46, 0);
  s.panel(cream, 0.43, 0.18, [
    [0.32, 13.54],
    [0.32, 7.61],
    [6.38, 7.61],
  ]);
  s.panel(red, 0.64, 0.1, [
    [0.34, 10.63],
    [0.34, 9.62],
    [4.24, 9.62],
    [3.22, 10.63],
  ]);
  s.panel(cream, 0.35, 0.18, [
    [-0.38, 13.09],
    [-6.81, 6.87],
    [-0.38, 7.36],
  ]);
  s.panel(blue, 0.56, 0.09, [
    [-0.41, 8.23],
    [-0.41, 7.47],
    [-6.49, 7.01],
    [-5.47, 8.02],
  ]);
}

export function balloon(m: Model) {
  const { fixed: s, moving: b } = m;
  trim(s, brass, 5);
  for (const x of [-3.77, 3.77]) {
    for (const z of [-2.72, 2.72]) s.rod(wood, [x, 4.2, z], [x * 0.7, 11.8, z * 0.65], 0.087);
    s.ball(wood, x, 4, 4.14, 0.61, 0.91, 0.44);
    s.ring(gold, x, 4.66, 4.14, 0.38, 0.096);
  }
  m.motion = 'float';
  m.pivot = [0, 11.41, -0.8];
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    const x = Math.cos(a),
      z = Math.sin(a);
    const tint = [red, cream, teal, cream][i % 4]!;
    b.ball(tint, 2.32 * x, 1.14, 2.32 * z, 1.49, 3.55, 1.49);
    b.rod(tint, [2.27 * x, 0.16, 2.27 * z], [x, -2.51, z], 1.44, 0.53);
  }
  b.ball(red, 0, 3.8, 0, 2.24, 1.01, 2.24);
  b.drum(gold, 0, -2.28, 0, 1.56, 0.52, 1.8);
  b.ring(brass, 0, 4.67, 0, 0.74, 0.16);
}

export function stars(m: Model) {
  const { fixed: s, moving: b } = m;
  trim(s, ink, 5.04);
  s.drum(blue, 0, 7.42, -0.8, 4.96, 0.64);
  s.ring(gold, 0, 7.68, -0.8, 4.97, 0.18);
  s.ball(ink, 0, 7.76, -0.8, 4.88, 4.59, 4.82);
  for (const a of [-1, 1]) {
    s.curve(brass, 0.13, [
      [a * 0.7, 7.86, 4],
      [a * 0.7, 10.97, 2.57],
      [a * 0.7, 12.32, -0.76],
      [a * 0.7, 10.94, -4.15],
      [a * 0.7, 7.86, -5.59],
    ]);
    for (let i = 0; i < 4; i++) porthole(s, a * 4.38, 1.4 + i * 0.77, 2.67, 0.26);
  }
  m.pivot = [0, 10, 1.74];
  m.motion = 'turn';
  b.rod(brass, [0, 0, 0], [4.76, 3, 1.48], 0.84, 1.08);
  b.rod(ink, [2.61, 1.65, 0.81], [2.91, 1.84, 0.91], 1.06);
  b.rod(gold, [4.69, 2.95, 1.46], [5.19, 3.26, 1.61], 1.22);
  b.rod(sky, [5.2, 3.26, 1.61], [5.25, 3.29, 1.64], 1.05);
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14;
    s.ball(gold, 4.45 * Math.cos(a), 9.7, -0.8 + 4.45 * Math.sin(a), 0.15);
  }
}

export function globe({ fixed: s, glass }: Model) {
  trim(s, blue, 5.01);
  s.drum(ink, 0, 7.76, 0, 4.72, 1.2, 4.28);
  s.ring(gold, 0, 7.3, 0, 4.65, 0.17);
  s.ring(gold, 0, 8.24, 0, 4.29, 0.18);
  s.ball(snow, 0, 8.4, 0, 3.97, 0.62, 3.97);
  glass.ball(sky, 0, 10.65, 0, 4.28, 4.28, 4.28);
  for (const [x, h, z] of [
    [-1.73, 2.43, 0.62],
    [0.47, 4.47, -0.8],
    [1.8, 2.32, 1.11],
  ] as const) {
    for (let i = 0; i < 3; i++) {
      const r = h * (0.32 - 0.05 * i);
      s.drum(teal, x, 8.67 + h * (0.21 + 0.23 * i), z, r, h * 0.49, 0, 12);
      s.drum(snow, x, 8.67 + h * (0.31 + 0.23 * i), z, r * 0.89, h * 0.43, 0, 12);
    }
    s.ball(gold, x, 8.75 + h, z, 0.21);
  }
  for (let i = 0; i < 43; i++) {
    const a = i * 2.39,
      y = (i % 9) * 0.58 - 1.79;
    const r = Math.sqrt(14 - y * y);
    s.ball(snow, Math.cos(a) * r, 10.7 + y, Math.sin(a) * r, 0.087 + (i % 3) * 0.03);
  }
  s.curve(snow, 0.12, [
    [-3.29, 11.65, 2.55],
    [-2.99, 12.49, 2.51],
    [-2.27, 13.33, 2.52],
  ]);
}

export function music({ fixed: s }: Model) {
  trim(s, dark, 4.83);
  for (let i = 0; i < 16; i++) {
    s.block(cream, i * 0.64 - 4.8, 5.19, 4.28, 0.605, 0.57, 1.39, 0.0, 0.31);
    if (i % 7 !== 2 && i % 7 !== 6 && i < 15)
      s.block(ink, i * 0.64 - 4.48, 5.56, 3.98, 0.31, 0.32, 0.89, 0, 0.31);
  }
  for (const sign of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const x = sign * (4.29 + i * 0.65);
      const h = 7.73 - i * 1.23;
      s.drum(brass, x, h / 2, 1.87, 0.32, h);
      s.ring(gold, x, h, 1.87, 0.34, 0.078);
    }
  s.drum(ink, 0, 8.84, 0, 3.34, 0.48);
  for (const r of [1.64, 2.13, 2.63]) s.ring('#454255', 0, 9.09, 0, r, 0.044);
  s.drum(red, 0, 9.11, 0, 1.14, 0.13);
  s.curve(brass, 0.43, [
    [-2.45, 8.85, -1.6],
    [-3.21, 11.48, -1],
    [-1.83, 12.05, 0],
    [0.12, 11.58, 0.48],
  ]);
  s.rod(brass, [0.06, 11.56, 0.41], [1.86, 11.85, 1.6], 0.47, 1.17);
  s.rod(gold, [1.84, 11.85, 1.59], [3.64, 12.51, 2.79], 1.17, 3.04);
  s.rod('#bb5d10', [3.64, 12.51, 2.79], [3.67, 12.52, 2.81], 2.74);
  s.rod(dark, [3.69, 12.53, 2.83], [3.72, 12.54, 2.86], 0.9);
}
