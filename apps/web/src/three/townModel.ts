import { Parts, cream, snow, red, gold, teal, ink, wood, mint, tau } from './plans/parts';

// Start on either side of the tree. Leave room at the front for the animals.
export const lots: [number, number][] = [
  [-4.8, 1.7], [4.8, 1.7], [-3.2, -5], [3.2, -5], [-10, 1.6], [10, 1.6],
  [-9, -5.2], [9, -5.2], [0, -11.4], [-6, -11], [6, -11], [-3, 8.4],
  [3, 8.4], [-9, 8], [9, 8], [-15.5, 1.7], [15.5, 1.7], [-14.8, -5.5],
  [14.8, -5.5], [-14.5, 7.9], [14.5, 7.9],
];

function pine(p: Parts, x: number, z: number, s: number, festive = false) {
  p.drum(wood, x, .49 * s, z, .25 * s, s, .19 * s, 8);
  for (let i = 0; i < 3; i++) {
    const y = (1.56 + 1.06 * i) * s;
    const r = (1.55 - .31 * i) * s;
    p.drum(i === 1 ? '#166055' : '#064646', x, y, z, r, 1.95 * s, .03, 12);
    p.drum(snow, x, y + .32 * s, z, .83 * r, 1.59 * s, .03, 12);
    if (festive) {
      for (let j = 0; j < 14; j++) {
        const a = tau * j / 14;
        p.ball([red, gold, '#359aa1'][j % 3]!, x + r * .88 * Math.cos(a),
          y - (.74 + .07 * Math.cos(a * 4)) * s, z + r * .88 * Math.sin(a), .16 * s);
      }
    }
  }
  if (festive) {
    p.panel(gold, z, .22, Array.from({ length: 10 }, (_, j) => {
      const a = tau * j / 10;
      const r = (j % 2 ? .225 : .51) * s;
      return [x + Math.sin(a) * r, 4.935 * s + Math.cos(a) * r];
    }));
    for (const side of [-1, 1]) {
      p.block(side > 0 ? red : teal, side * .91, .454, z + 1.73, .97, .91, .99);
      p.block(gold, side * .91, .454, z + 1.73, .18, .95, 1.03);
      p.block(gold, side * .91, .454, z + 1.73, 1.01, .14, 1.04);
    }
  }
}

export function townModel(radius: number, occupied: readonly number[], train: boolean, gifts: readonly boolean[]) {
  const p = new Parts();
  p.drum('#9c492b', 0, -1.15, 0, radius - .16, 1.5, radius, 80);
  p.drum('#de8239', 0, -1.36, 0, radius, .14, radius, 80);
  p.drum('#e2edff', 0, -.32, 0, radius + .06, .64, radius, 80);
  const count = Math.ceil(radius * 4);
  for (let i = 0; i < count; i++) {
    const a = tau * i / count;
    const x = Math.cos(a) * (radius - .34);
    const z = Math.sin(a) * (radius - .34);
    p.ball('#e2edff', x, -.35, z, .94, .49 + .1 * Math.sin(a * 10), .94);
    if (i % 2 === 0) p.ball(i % 4 ? red : mint, x * 1.02, -.964, z * 1.02, .184);
  }
  if (train) {
    p.ring(wood, 0, .07, 0, radius - 1.24, .066);
    p.ring(wood, 0, .07, 0, radius - .72, .066);
  }
  pine(p, 0, .5, 1.34, true);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = .112 + i * .212;
      const forest = radius - (train ? 3.53 : 2.04);
      const x = side * forest * Math.sin(a);
      const z = -forest * Math.cos(a);
      if (occupied.some(n => Math.hypot(x - lots[n]![0], z - lots[n]![1]) < 2.98)) continue;
      pine(p, x, z, .54 + .23 * (i % 3));
    }
    const x = side * 2.07;
    p.drum(ink, x, 1.15, 4.1, .09, 2.3, .067, 8);
    p.drum(ink, x, .16, 4.1, .26, .32, .18, 8);
    p.drum('#ffca61', x, 2.34, 4.1, .256, .58, .306, 6);
    p.drum(ink, x, 2.79, 4.1, .467, .34, .052, 6);
    p.ball(snow, x, 2.938, 4.1, .15);
  }
  // Each delivery adds a wrapped parcel to the front edge of the snow globe.
  gifts.forEach((delivered, i) => {
    if (!delivered) return;
    const a = (i - (gifts.length - 1) / 2) * 1.32 / radius;
    const x = (radius - .2) * Math.sin(a), z = (radius - .2) * Math.cos(a);
    const wrap = [red, teal, '#c0527a', '#6c56ab'][i % 4]!;
    p.block(wrap, x, .42, z, .77, .72, .69);
    p.block(gold, x, .42, z, .142, .742, .729);
    p.block(gold, x, .42, z, .8, .742, .142);
    for (const side of [-1, 1]) p.ball(gold, x + side * .15, .866, z, .186, .083, .1, side * .51);
  });
  if (!occupied.includes(1)) {
    // The frozen pond becomes the lighthouse site when the first book closes.
    p.ball('#accae1', 4.93, 0, 1.54, 2.26, .106, 1.77);
    p.ball('#7cd2ed', 4.93, .072, 1.54, 2.05, .083, 1.5);
    p.ball(snow, 4.45, .163, 1.97, .82, .012, .058);
    p.ball(snow, 4.1, .164, 1.68, .42, .012, .049);
  }
  if (!occupied.includes(11) && radius > 12) {
    p.ball('#8bcbeb', 0, .01, 8.46, 3.52, .16, 1.61);
    for (const x of [-1.7, 1.66]) p.ball(snow, x, .16, 8.4, .82, .026, .071);
  }
  if (!occupied.includes(11)) {
    const sx = occupied.includes(1) ? -radius * .47 : 5.6;
    const sz = occupied.includes(1) ? radius * .545 : 2.66;
    p.ball(snow, sx, .61, sz, .697);
    p.ball(snow, sx, 1.56, sz, .53);
    p.ring(red, sx, 1.175, sz, .43, .117);
    p.drum(ink, sx, 2.04, sz, .58, .102);
    p.drum(ink, sx, 2.28, sz, .353, .46);
    p.drum(red, sx, 2.16, sz, .365, .128);
    p.rod('#f78929', [sx, 1.57, sz + .503], [sx - .24, 1.53, sz + .875], .117, .025);
    for (const side of [-1, 1]) {
      p.ball(ink, sx + side * .2, 1.731, sz + .47, .067);
      p.rod(wood, [sx + side * .54, .87, sz], [sx + side * 1.037, 1.44, sz], .048);
    }
  }
  for (const n of occupied) {
    const [x, z] = lots[n]!;
    p.drum('#b6cde6', x, .028, z, 2.36, .06, 2.36, 24);
    p.drum('#e1e6ef', x, .068, z, 2.16, .08, 2.16, 24);
    for (let i = 0; i < 6; i++) {
      const t = i / 6;
      p.drum('#dab18e', x * (1 - t), .04, z + 1.93 + .17 * Math.sin(t * Math.PI),
        .32, .048, .3, 7);
    }
  }
  return p.finish()!;
}

export function locomotive() {
  const p = new Parts();
  p.block(red, 0, .51, 0, 2.18, .39, .89);
  p.block(teal, .64, 1.04, 0, .82, 1.1, .8);
  p.block(red, .64, 1.61, 0, 1.03, .16, 1);
  p.drum(ink, -.7, 1.21, 0, .135, .56, .25);
  p.rod('#154a47', [-1.02, .88, 0], [.31, .88, 0], .36);
  for (const side of [-1, 1]) {
    p.block(gold, .62, 1.22, side * .41, .44, .45, .04);
    for (const x of [-.74, -.11, .64]) {
      p.rod(ink, [x, .348, side * .32], [x, .348, side * .53], .29);
      p.ball(gold, x, .348, side * .54, .105);
    }
  }
  return p.finish()!;
}
