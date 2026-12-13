import { Parts, brass, cream, dark, gold, ink, red, snow, teal, wood, type Point } from './plans/parts';

const berry = '#a32037', iron = '#223044', maple = '#bb6732', butter = '#ffdc84';

export function track(bend: boolean, lit: boolean) {
  const p = new Parts();
  const rail = lit ? '#ffb526' : iron;
  const edge = lit ? '#fff498' : '#73859b';
  const point = (t: number, offset: number, y: number): Point => {
    if (!bend) return [-offset, y, t - .5];
    const radius = .5 + offset, a = t * Math.PI / 2;
    return [.5 - radius * Math.cos(a), y, -.5 + radius * Math.sin(a)];
  };
  const count = bend ? 5 : 6;
  for (let i = 0; i < count; i++) {
    const t = (i + .5) / count;
    p.rod(lit ? '#a64919' : wood, point(t, -.233, .042), point(t, .233, .042), .046);
  }
  for (const side of [-.128, .128]) {
    for (const [color, y, r] of [[rail, .091, .036], [edge, .113, .017]] as const) {
      if (bend) p.curve(color, r, Array.from({ length: 7 }, (_, i) => point(i / 6, side, y)));
      else p.rod(color, point(0, side, y), point(1, side, y), r);
    }
  }
  return p.finish()!;
}

export function turntable() {
  const p = new Parts();
  p.block('#874024', 0, -.109, 0, .97, .17, .97);
  p.block('#e69c50', 0, -.071, 0, .965, .092, .965);
  p.block('#fff3cf', 0, -.031, 0, .952, .064, .952);
  p.drum('#ebbe84', 0, .002, 0, .45, .008, .45, 32);
  p.drum('#fff8e6', 0, .01, 0, .43, .013, .43, 32);
  return p.finish()!;
}

export function engine() {
  const p = new Parts();
  p.block(iron, 0, .176, 0, .8, .085, .35);
  p.block(berry, 0, .212, 0, .84, .062, .388);
  p.block(gold, 0, .25, 0, .8, .028, .39);
  p.rod(teal, [-.13, .39, 0], [.343, .39, 0], .146);
  for (const x of [.004, .296]) p.rod(brass, [x, .39, 0], [x + .033, .39, 0], .152);
  p.rod(iron, [.34, .39, 0], [.38, .39, 0], .153);
  p.rod(gold, [.382, .39, 0], [.404, .39, 0], .087);
  p.ball(butter, .403, .39, 0, .04, .068, .068);
  p.drum(iron, .226, .61, 0, .061, .22, .078);
  p.drum(berry, .226, .714, 0, .078, .06, .116);
  p.drum(gold, .226, .752, 0, .121, .026, .121);
  p.drum(dark, .226, .766, 0, .082, .01);
  p.ball(gold, .035, .55, 0, .066, .092, .066);
  p.block(red, -.23, .467, 0, .32, .423, .361);
  p.block(ink, -.23, .711, 0, .438, .096, .478);
  p.block(red, -.23, .76, 0, .432, .064, .462);
  p.block(gold, -.23, .798, 0, .27, .021, .303);
  p.block(berry, -.23, .81, 0, .24, .018, .27);
  for (const side of [-1, 1]) {
    p.block(butter, -.23, .535, side * .183, .211, .17, .025);
    p.block(brass, -.23, .535, side * .202, .016, .185, .016);
    p.block(butter, -.068, .568, side * .094, .023, .106, .084);
  }
  return p.finish()!;
}

export function wheel() {
  const p = new Parts();
  for (const s of [-1, 1]) {
    p.rod(iron, [0, 0, s * .106], [0, 0, s * .18], .106);
    p.rod(red, [0, 0, s * .181], [0, 0, s * .192], .077);
    p.ball(gold, .036, 0, s * .198, .024);
  }
  return p.finish()!;
}

export function parcel(color = red) {
  const p = new Parts();
  p.block(color, 0, .122, 0, .298, .244, .28);
  p.block(color, 0, .24, 0, .32, .064, .3);
  p.block(gold, 0, .14, 0, .057, .276, .312);
  p.block(gold, 0, .14, 0, .326, .276, .06);
  for (const side of [-1, 1]) p.ball(butter, side * .056, .309, 0, .071, .033, .035, side * .5);
  return p.finish()!;
}

function fir(p: Parts, x: number, z: number, h: number) {
  p.drum(wood, x, -.11 + h * .16, z, .069, h * .34);
  for (let i = 0; i < 3; i++) {
    const r = (.322 - i * .051) * h;
    const y = -.11 + (.35 + i * .225) * h;
    p.drum(i % 2 ? '#167679' : '#0c515b', x, y, z, r, h * .448, r * .08, 9);
    p.drum('#ecf7ff', x, y + h * .086, z, r * .91, h * .404, .014, 9);
  }
}

function lodge(p: Parts, x: number, z: number, coat: string) {
  p.block(wood, x, .178, z, .82, .58, .72);
  p.block(maple, x, .376, z, .85, .22, .738);
  p.panel(coat, z - .36, .72, [[x - .43, .43], [x + .43, .43], [x, .932]]);
  p.block(berry, x, .11, z + .373, .204, .42, .055);
  p.ball(gold, x + .052, .113, z + .413, .023);
  p.ball(butter, x, .54, z + .39, .102, .106, .018);
  for (const s of [-1, 1]) {
    p.block(coat, x + s * .265, .67, z, .836, .119, .982, -s * .81);
    p.block(snow, x + s * .265, .736, z, .813, .09, 1, -s * .81);
    p.block(cream, x + s * .26, .177, z + .382, .2, .255, .039);
    p.block('#ffac39', x + s * .26, .177, z + .41, .164, .219, .024);
    p.block(wood, x + s * .26, .177, z + .427, .02, .225, .016);
    p.block(wood, x + s * .26, .177, z + .427, .171, .02, .016);
    for (let j = 0; j < 5; j++) p.ball(snow, x + s * (.12 * j), 1.01 - j * .123, z + .5, .073);
  }
  p.block(berry, x + .26, .847, z - .18, .164, .496, .166);
  p.block(snow, x + .26, 1.08, z - .18, .216, .081, .215);
}

export function landscape(cells: ReadonlyMap<number, number>, level: number) {
  const p = new Parts();
  p.block('#6f321d', 2, -.44, 1.53, 7.17, .48, 6.41);
  p.block('#c87532', 2, -.399, 1.53, 7.23, .163, 6.47);
  p.block(butter, 2, -.362, 1.53, 7.247, .043, 6.492);
  p.block('#c1daed', 2, -.197, 1.53, 7.26, .191, 6.5);
  p.block('#e9f4ff', 2, -.108, 1.52, 7.232, .054, 6.46);
  for (let i = 0; i < 25; i++) {
    if (cells.has(i)) {
      p.block('#81462c', i % 5, -.069, Math.floor(i / 5), 1, .065, 1);
      continue;
    }
    const x = i % 5, z = Math.floor(i / 5);
    if ((i * 17 + level * 3) % 7 < 2) {
      p.ball('#9adce3', x, -.063, z, .446, .024, .371);
      p.ball(snow, x - .07, -.034, z + .071, .201, .012, .018);
      p.ball(snow, x + .12, -.034, z + .135, .097, .012, .016);
    } else {
      fir(p, x + .083, z - .022, .616 + .08 * (i % 3));
      p.ball(snow, x - .19, -.043, z + .105, .232, .109, .18);
    }
  }
  for (const [x, z, height] of [
    [-1.13, -.97, 1.49], [-.56, -1.12, 1], [.19, -.94, 1.32], [1.94, -1.19, 1.27],
    [2.46, -.918, .71], [3.99, -1.19, 1.48], [4.52, -1.03, 1.1], [5.17, -1.08, 1.5],
    [-1.07, .13, .97], [-1.22, 1.83, 1.24], [-.83, 2.07, .831],
    [5.16, 2.13, 1.037], [4.81, 2.48, .692], [5.05, 4.15, .903], [-1, 4.09, .79],
  ] as const) fir(p, x, z, height);
  lodge(p, 1.04, -1.08, teal);
  lodge(p, 3.22, -1.08, berry);
  lodge(p, -1.04, 1, berry);
  lodge(p, 5, 3.308, teal);
  for (let i = 0; i < 36; i++) {
    const x = i * .197 - 1.455;
    p.ball(i % 2 === 0 ? cream : red, x, -.387, 4.77, .072);
    p.ball(snow, x, -.096, 4.702, .126, .071, .129);
  }
  for (const [x, z] of [[-1, 3], [5, 1]] as const) {
    p.block(maple, x, -.064, z, .999, .13, .709);
    for (const dz of [-.305, .305]) p.block(butter, x, .004, z + dz, 1, .017, .041);
    const post = x < 0 ? x - .373 : x + .373;
    p.drum(iron, post, .25, z - .34, .029, .63);
    p.drum(brass, post, .536, z - .34, .117, .043);
    p.drum(butter, post, .641, z - .34, .067, .188, .096, 6);
    p.drum(iron, post, .799, z - .34, .153, .141, .018, 6);
    p.ball(snow, post, .85, z - .34, .074);
  }
  return p.finish()!;
}
