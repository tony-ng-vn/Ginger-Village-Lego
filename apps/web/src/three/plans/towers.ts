import { brass, cream, dark, flag, gold, ink, porthole, red, tau, teal, trim, wood, type Model } from './parts';

export function beacon(m: Model) {
  const { fixed: s, moving } = m;
  const x = 4.05,
    z = 0.5;
  s.drum(ink, x, 0.49, z, 2.28, 0.94, 2.1);
  for (let i = 0; i < 6; i++) {
    const r = 2.11 - i * 0.13;
    s.drum(i % 2 ? cream : red, x, 1.73 + 1.51 * i, z, r, 1.52, r - 0.13);
    if (i % 2) porthole(s, x, 1.73 + 1.51 * i, z + r - 0.08, 0.34);
  }
  s.drum(ink, x, 10.18, z, 1.4, 0.42, 2);
  s.ring(gold, x, 10.44, z, 1.92, 0.09);
  s.drum('#ffe195', x, 11.43, z, 1.19, 2.05);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    s.drum(ink, x + Math.cos(a) * 1.23, 11.45, z + Math.sin(a) * 1.23, 0.059, 2.16);
    s.drum(teal, x + Math.cos(a) * 1.83, 10.81, z + Math.sin(a) * 1.83, 0.047, 0.83);
  }
  s.ring(teal, x, 11.22, z, 1.84, 0.068);
  s.lathe(red, x, 12.4, z, [
    [0, 0],
    [1.68, 0],
    [1.58, 0.25],
    [0.44, 1.04],
    [0.01, 1.3],
  ]);
  s.ball(gold, x, 13.71, z, 0.22);
  m.pivot = [x, 11.75, z];
  m.motion = 'turn';
  moving.ball('#fffed9', 0, 0, 1.23, 0.48, 0.35, 0.26);
  trim(s, teal, 4.92);
  for (const a of [-1, 1]) s.ring(red, 3.7 * a, 2, 4.1, 0.59, 0.18, false);
}

export function mill(m: Model) {
  const { fixed: s, moving } = m;
  trim(s, teal, 4.86);
  s.drum(wood, -1.7, 7.3, 0, 3.9, 5.85, 2.17, 12);
  s.drum(ink, -1.7, 10.69, 0, 3.04, 1.2, 2.1, 12);
  s.drum(teal, -1.7, 11.85, 0, 2.1, 1.2, 0.28, 12);
  s.ball(gold, -1.7, 12.57, 0, 0.32);
  s.rod(dark, [-1.7, 10.35, 0.6], [-1.7, 10.35, 4.78], 0.38);
  m.pivot = [-1.7, 10.35, 4.79];
  m.motion = 'sails';
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4 + 0.63;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const point = (r: number, t: number): [number, number] => [r * dx - t * dy, r * dy + t * dx];
    moving.block(dark, ...point(2.56, 0), 0, 5.54, 0.19, 0.23, a);
    moving.block(cream, ...point(3.54, 0.61), 0, 3.4, 1.03, 0.12, a);
    moving.block(brass, ...point(3.54, 1.12), 0.09, 3.58, 0.114, 0.18, a);
    for (let j = 0; j <= 5; j++) moving.block(wood, ...point(1.84 + j * 0.68, 0.59), 0.1, 0.078, 1.15, 0.13, a);
  }
  moving.ball(red, 0, 0, 0.07, 0.6, 0.6, 0.37);
  moving.ball(gold, 0, 0, 0.46, 0.24);
}

export function clock(m: Model) {
  const { fixed: s, moving } = m;
  const x = -3.68;
  s.block(brass, x, 6, 0, 3.82, 10, 4);
  s.block(ink, x, 9.49, 2.33, 4.1, 4, 3.85);
  for (const side of [-1, 1]) s.block(gold, x + side * 1.93, 8.47, 4.2, 0.16, 5.74, 0.25);
  for (const y of [7.5, 11.47]) s.block(gold, x, y, 2.35, 4.5, 0.32, 4.25);
  s.ball(cream, x, 9.47, 4.29, 1.78, 1.78, 0.14);
  s.ring(brass, x, 9.47, 4.44, 1.77, 0.15, false);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    s.block(ink, x + Math.cos(a) * 1.44, 9.47 + Math.sin(a) * 1.44, 4.48, i % 3 ? 0.2 : 0.41, 0.1, 0.09, a);
  }
  m.pivot = [x, 9.47, 4.55];
  m.motion = 'hands';
  moving.rod(ink, [0, 0, 0], [0, 1.31, 0], 0.085, 0.04);
  moving.rod(ink, [0, 0, 0], [-0.78, 0.47, 0], 0.104, 0.052);
  moving.ball(red, 0, 0, 0.05, 0.18);
  s.drum(teal, x, 12.13, 2.35, 2.94, 1.14, 1.24, 4);
  s.drum(ink, x, 13.71, 2.35, 1.26, 2.05, 0.08, 4);
  s.ball(gold, x, 14.81, 2.35, 0.19);
}

export function keep({ fixed: s }: Model) {
  for (const side of [-1, 1]) {
    const x = side * 4.44,
      z = 1.86;
    s.drum('#af6c56', x, 4.05, z, 1.6, 8.1, 1.54, 14);
    for (let i = 0; i < 6; i++) s.ring(i % 2 ? cream : brass, x, 0.62 + i * 1.36, z, 1.56, 0.105);
    for (const y of [2.64, 5.56]) {
      s.block(ink, x, y, z + 1.49, 0.47, 1.03, 0.15);
      s.ball(ink, x, y + 0.48, z + 1.49, 0.24, 0.26, 0.12);
    }
    s.drum(cream, x, 8.1, z, 1.6, 0.75, 1.94, 14);
    for (let i = 0; i < 12; i++)
      s.block(
        cream,
        x + 1.64 * Math.sin((i * tau) / 12),
        8.71,
        z + 1.64 * Math.cos((i * tau) / 12),
        0.53,
        0.65,
        0.55,
      );
    s.drum(red, x, 10.38, z, 1.88, 3.41, 0.09, 16);
    s.ring(gold, x, 8.83, z, 1.84, 0.08);
    flag(s, x, 12.1, z);
  }
  trim(s, brass, 4.98);
  for (let i = -2; i <= 2; i++) s.block(cream, i * 1.34, 8.28, 3.78, 0.83, 1.32, 0.56);
  s.block(cream, 0, 7.5, 3.84, 7, 0.44, 0.56);
}

export function mesa({ fixed: s }: Model) {
  const adobe = '#d9824a';
  for (const a of [-1, 1]) {
    const x = 4.4 * a;
    s.block(adobe, x, 2.4, -0.8, 2.7, 4.9, 6.6);
    s.block('#ffbf79', x, 5, -0.8, 2.93, 0.43, 6.83);
    s.block(adobe, x, 3.77, -2.4, 2, 7.55, 3.5);
    s.block(cream, x, 7.65, -2.4, 2.3, 0.29, 3.79);
    for (const y of [1.75, 3.54]) s.block(teal, x, y, 2.53, 0.84, 1.13, 0.17);
    for (let i = -1; i <= 1; i++) s.rod(wood, [x + i * 0.9, 4.48, 2.37], [x + i * 0.9, 4.48, 2.99], 0.16);
  }
  for (const x of [-4.46, -3.43]) s.rod(wood, [x, 0.02, 4.86], [x + 0.57, 8.64, 4.16], 0.09);
  for (let i = 0; i < 10; i++)
    s.block(gold, -3.92 + i * 0.055, 0.54 + i * 0.76, 4.85 - i * 0.064, 1.12, 0.156, 0.13);
  for (const x of [4.24, 5.87]) {
    const y = x === 4.24 ? 3.41 : 2.48;
    s.drum(teal, x, y / 2, 3.54, 0.35, y);
    s.ball(teal, x, y, 3.54, 0.35);
    s.curve(teal, 0.216, [
      [x, 1.2, 3.54],
      [x + 0.6, 1.63, 3.54],
      [x + 0.7, 2.1, 3.54],
    ]);
    s.ball(red, x, y + 0.36, 3.54, 0.26);
  }
}

export function lanterns({ fixed: s }: Model) {
  for (const y of [4.78, 8.66]) {
    const w = y === 4.78 ? 5.74 : 5.28;
    for (const side of [-1, 1]) {
      for (let i = -10; i <= 10; i++) {
        const x = (w * i) / 10,
          rise = 0.7 * Math.pow(i / 10, 6);
        s.rod(i % 2 ? teal : '#0a495b', [x, y + rise, 4.77 * side], [x, y + 1.85, 0], 0.33, 0.32);
      }
      s.curve(gold, 0.135, [
        [-w, y + 0.68, side * 4.88],
        [-w * 0.72, y, side * 4.88],
        [0, y, side * 4.88],
        [w * 0.72, y, side * 4.88],
        [w, y + 0.68, side * 4.88],
      ]);
    }
  }
  for (const x of [-4.62, -3.4, 3.4, 4.62]) {
    const z = 4.56;
    s.rod(wood, [x, 4.85, z], [x, 3.88, z], 0.04);
    s.ball(red, x, 3.47, z, 0.53, 0.67, 0.53);
    for (const y of [2.87, 4.06]) s.drum(gold, x, y, z, 0.29, 0.14);
    s.rod(gold, [x, 2.89, z], [x, 2.31, z], 0.055);
    s.ball('#ffac42', x, 3.47, z + 0.49, 0.13, 0.32, 0.08);
    if (Math.abs(x) > 4) s.drum(red, x, 2, 3.82, 0.16, 4.3);
  }
}
