import {
  brass,
  cream,
  dark,
  gold,
  ink,
  leaf,
  mint,
  pink,
  plum,
  red,
  sky,
  snow,
  tau,
  teal,
  trim,
  wood,
  type Model,
  type Parts,
} from './parts';

function cap(s: Parts, x: number, y: number, z: number, r: number) {
  s.lathe(cream, x, y, z, [
    [0, -0.28 * r],
    [0.73 * r, -0.13 * r],
    [0.96 * r, -0.06 * r],
    [r, 0],
    [0.94 * r, 0.05 * r],
    [0, 0.1 * r],
  ]);
  s.lathe(red, x, y, z, [
    [r, 0],
    [0.999 * r, 0.08 * r],
    [0.89 * r, 0.24 * r],
    [0.71 * r, 0.39 * r],
    [0.52 * r, 0.51 * r],
    [0.27 * r, 0.58 * r],
    [0, 0.61 * r],
  ]);
  for (let i = 0; i < 20; i++) {
    const a = (tau * i) / 20;
    const upper = i % 2 === 1;
    const radius = (upper ? 0.54 : 0.864) * r;
    const dot = (upper ? 0.105 : 0.085) * r;
    s.ball(
      cream,
      x + Math.sin(a) * radius,
      y + (upper ? 0.475 : 0.232) * r,
      z + Math.cos(a) * radius,
      dot,
      dot * 0.83,
      dot,
    );
    s.ball(
      cream,
      x + Math.sin(a) * r * 0.935,
      y - 0.015 * r,
      z + Math.cos(a) * r * 0.935,
      r * 0.08,
      r * 0.062,
      r * 0.08,
    );
  }
  s.ball(cream, x, y + r * 0.603, z, r * 0.148, 0.046 * r, 0.14 * r);
}

export function mushroom({ fixed: s }: Model) {
  s.drum(cream, 0, 3.78, -1.23, 5.22, 7.45, 4.3);
  cap(s, 0, 8.61, -0.95, 6.79);
  for (const a of [-1, 1]) {
    const x = 5.36 * a,
      z = 3.51;
    s.drum(cream, x, 0.96, z, 0.68, 1.9, 0.42);
    cap(s, x, 1.85, z, 1.39);
    for (let j = -1; j <= 1; j++) s.ball(leaf, x + j * 0.64, 0.31, z + 0.7, 0.4, 0.84, 0.24, -j * 0.7);
  }
}

export function hive(m: Model) {
  const { fixed: s, moving: b } = m;
  for (let i = 0; i < 6; i++) {
    const radius = [5.65, 5.77, 5.57, 4.95, 3.84, 2.17][i]!;
    const y = 5.04 + 1.14 * i;
    s.drum('#eb820b', 0, y, -1.82, radius - 0.69, 1.18);
    s.ring(i % 2 ? '#ffb526' : '#ffcc43', 0, y, -1.82, radius - 0.58, 0.69);
  }
  s.ball(gold, 0, 11.45, -1.82, 1.55, 0.59, 1.55);
  for (const a of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = a * (4.28 + i * 0.51);
      s.ball('#f39103', x, 4.15, 1.64, 0.41, 1.18 - 0.28 * i, 0.39);
    }
    for (let i = 0; i < 4; i++) {
      const x = a * (3.77 + (i % 2) * 0.94),
        y = 1.19 + Math.floor(i / 2) * 1.11 + (i % 2) * 0.53;
      s.rod(brass, [x, y, 3.61], [x, y, 4.12], 0.61);
      s.rod(gold, [x, y, 4.12], [x, y, 4.28], 0.49);
    }
  }
  m.motion = 'float';
  m.pivot = [3.25, 11.91, 1.8];
  b.ball(gold, 0, 0, 0, 1.09, 0.8, 0.82);
  for (const a of [-1, 1]) {
    b.ball(cream, 0.13, 0.82, a * 0.53, 0.53, 0.94, 0.31, -0.55);
    b.ball(dark, a * 0.36, 0, 0, 0.28, 0.81, 0.82);
  }
  b.ball(dark, -0.91, 0.13, 0, 0.63, 0.67, 0.74);
  b.ball(cream, -1.25, 0.3, 0.6, 0.132);
}

export function tea({ fixed: s }: Model) {
  const porcelain = '#31b4ac';
  s.lathe(porcelain, 0, 0, -1.9, [
    [3.2, 0.15],
    [4.4, 0.55],
    [5.32, 2.1],
    [5.56, 4.75],
    [5.25, 6.42],
    [4.22, 7.72],
    [4.04, 8.3],
    [0, 8.54],
  ]);
  for (const [y, r] of [
    [0.59, 4.49],
    [4.68, 5.54],
    [8.34, 4.07],
  ] as const)
    s.ring(gold, 0, y, -1.9, r, 0.17);
  s.ball(cream, 0, 8.74, -1.9, 4.54, 1.27, 4.54);
  s.ring(gold, 0, 8.68, -1.9, 4.5, 0.12);
  s.drum(brass, 0, 10.12, -1.9, 0.42, 0.48);
  s.ball(plum, 0, 10.62, -1.9, 0.91, 0.65, 0.91);
  s.curve(porcelain, 0.55, [
    [4.21, 2.5, 0],
    [6.41, 3, 0],
    [7.45, 6.45, 0],
    [6.6, 7.63, 0],
    [4.45, 7.21, 0],
  ]);
  s.curve(porcelain, 0.86, [
    [-3.9, 2.86, 0],
    [-5.83, 3.68, 0],
    [-6.73, 6.12, 0],
    [-7.94, 7.64, 0],
  ]);
  s.rod(gold, [-7.56, 7.26, 0], [-8.08, 7.87, 0], 0.91, 1.16);
  s.rod(dark, [-8.08, 7.87, 0], [-8.13, 7.92, 0], 0.86);
  for (let i = 0; i < 18; i++) {
    const a = (tau * i) / 18;
    s.ball(cream, 5.36 * Math.sin(a) - 1.9, 5.6, 5.36 * Math.cos(a), 0.21);
  }
}

export function cake(m: Model) {
  const { fixed: s, moving } = m;
  trim(s, pink, 4.98);
  for (const [r, y] of [
    [5.6, 6.78],
    [4.25, 8.87],
  ] as const) {
    s.drum('#de6378', 0, y - 0.83, -1.89, r, 1.76);
    s.drum('#ffc1be', 0, y - 0.79, -1.89, r + 0.024, 0.49);
    s.drum(cream, 0, y + 0.066, -1.89, r + 0.1, 0.38);
    for (let i = 0; i < 28; i++) {
      const a = (tau * i) / 28,
        x = r * Math.cos(a),
        z = r * Math.sin(a) - 1.89;
      s.ball(cream, x, y, z, 0.51, i % 3 === 0 ? 0.89 : 0.54, 0.53);
      if (i % 2 === 0) s.ball(red, x * 0.92, y + 0.52, z * 0.92, 0.33, 0.46, 0.33);
    }
  }
  m.motion = 'flames';
  m.pivot = [0, 9, 0];
  for (const x of [-2.24, 0, 2.24]) {
    const h = x === 0 ? 3.34 : 2.46;
    s.drum(x === 0 ? pink : mint, x, 9 + h / 2, 0, 0.38, h);
    for (let i = 0; i < 4; i++) s.ring(cream, x, 9.36 + i * 0.57, 0, 0.38, 0.05);
    s.drum(dark, x, 9 + h + 0.09, 0, 0.04, 0.25);
    moving.ball('#fe8425', x, h + 0.78, 0, 0.43, 0.78, 0.4, -0.12);
    moving.ball('#ffed83', x, h + 0.6, 0.23, 0.26, 0.47, 0.26);
  }
}

export function oak(m: Model) {
  const { fixed: s, moving } = m;
  trim(s, wood, 4.95, 11.75, 9.8);
  for (const a of [-1, 1]) {
    s.rod(wood, [a * 4.67, 0, -1], [a * 3.96, 9, -1], 1.14, 0.76);
    s.rod(dark, [a * 4.12, 3.5, -0.18], [a * 6.28, 7.51, 0], 0.6, 0.29);
    for (let i = 0; i < 5; i++) s.block(wood, a * 5.67, 5.52, i * 1.94 - 3.84, 0.24, 1.25, 0.24);
    s.block(brass, a * 5.67, 6.19, 0, 0.22, 0.19, 8.75);
  }
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    s.ball(
      i % 3 === 0 ? '#96b627' : i % 2 ? '#33743c' : '#508a23',
      Math.cos(a) * 4.16,
      9.83 + Math.sin(3 * a) * 0.69,
      Math.sin(a) * 3.15,
      2.44,
      2.1,
      2.56,
    );
    s.ball(red, Math.cos(a) * 5.88, 8.24, Math.sin(a) * 4.99, 0.38, 0.43, 0.38);
  }
  s.ball(leaf, 0, 10.83, 0, 4.34, 2.22, 3.97);
  for (const x of [-5.42, -4.18]) s.rod(wood, [x, 0, 5.5], [x, 6.09, 4.89], 0.091);
  for (let i = 0; i < 8; i++) s.block(brass, -4.8, 0.44 + i * 0.72, 5.46 - i * 0.072, 1.45, 0.17, 0.22);
  m.motion = 'swing';
  m.pivot = [5.31, 5.05, 4.24];
  moving.block(wood, 0, -4.18, 0, 1.97, 0.19, 0.84);
  for (const x of [-0.83, 0.83]) moving.rod(cream, [x, 0, 0], [x, -4.19, 0], 0.056);
}

export function bloom({ fixed: s, glass }: Model) {
  trim(s, teal, 4.91, 11.2, 9.3);
  glass.ball(sky, 0, 5, 0, 5.61, 5.47, 4.6);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const pts = Array.from({ length: 9 }, (_, j): [number, number, number] => {
      const t = (j * tau) / 32;
      return [5.68 * Math.cos(a) * Math.cos(t), 5 + 5.57 * Math.sin(t), 4.63 * Math.sin(a) * Math.cos(t)];
    });
    s.curve(teal, 0.1, pts);
  }
  for (const x of [-4.88, 4.88]) {
    s.drum(teal, x, 2.47, 3.7, 0.22, 4.94);
    for (let i = 0; i < 5; i++)
      s.ball(leaf, x + (i % 2 ? 0.4 : -0.4), 1.5 + i * 0.69, 4, 0.48, 0.79, 0.29, i % 2 ? -0.91 : 0.91);
  }
  for (const a of [-1, 1]) {
    const x = 2.23 * a,
      y = a === 1 ? 12.14 : 10.1;
    s.rod(leaf, [x, 6, 1], [x, y, 1], 0.16);
    s.ball(leaf, x + 0.84, y - 2, 1, 1.28, 0.48, 0.38, 0.59);
    for (let i = 0; i < 13; i++) {
      const angle = (i * tau) / 13;
      s.ball(
        i % 2 ? gold : '#ffdd43',
        x + 1.3 * Math.cos(angle),
        y + 1.3 * Math.sin(angle),
        1,
        0.98,
        0.416,
        0.37,
        angle,
      );
    }
    s.ball(dark, x, y, 1.41, 1.04, 1.04, 0.39);
    for (let i = 0; i < 9; i++)
      s.ball(brass, x + 0.6 * Math.cos((i * tau) / 9), y + 0.6 * Math.sin((i * tau) / 9), 1.78, 0.12);
  }
}
