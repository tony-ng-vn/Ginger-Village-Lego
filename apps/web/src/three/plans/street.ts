import {
  blue, brass, cream, dark, gold, ink, leaf, mint, pink, plum, red, sky, teal, wood, type Parts,
} from './parts';

// Keep the center path and the heart above it clear for the two builders.
export function streetFront(s: Parts, id: string, eaves: boolean) {
  for (const side of [-1, 1]) {
    const x = side * 2;
    const post = (color: string, offset: number, width: number) =>
      s.block(color, side * offset, 2, 4.06, width, 4, .39);
    const sill = (color: string, width = 2.45) => s.block(color, x, 1.82, 4.26, width, .29, .56);
    const awning = (color: string, stripes: number) => {
      for (let i = 0; i < stripes; i++) {
        const dx = 3.1 / stripes;
        const center = x + (i + .5) * dx - 1.55;
        const shade = i % 2 ? cream : color;
        s.block(shade, center, 4.05, 4.47, dx + .015, .18, 1.52, 0, .39);
        s.ball(shade, center, 3.78, 5.14, dx / 2, .31, .13);
      }
    };
    const arch = (color: string, height: number) => {
      s.curve(color, .17, [[x - 1, 1.89, 4.16], [x - .92, 3.48, 4.16],
        [x, height, 4.16], [x + .92, 3.48, 4.16], [x + 1, 1.89, 4.16]]);
    };
    switch (id) {
      case 'beacon':
        sill(teal);
        s.ring(ink, x, 2.95, 4.19, .96, .18, false);
        s.ring(cream, x, 2.95, 4.35, .82, .065, false);
        if (eaves) s.block(red, x, 4.01, 4.2, 2.55, .26, .78);
        break;
      case 'mill':
        post(teal, 3.87, .38);
        sill(cream);
        for (const a of [-1, 1]) s.block(teal, x + 1.26 * a, 2.93, 4.18, .53, 1.92, .16);
        s.block(wood, x, .9, 4.12, 3.03, .2, .24, .53 * side);
        if (eaves) s.block(wood, x, 4.02, 4.25, 4.43, .42, .63);
        break;
      case 'mushroom':
        arch(wood, 4.14);
        for (let i = 0; i < 4; i++) {
          s.ball(i % 2 ? leaf : mint, x + i * .59 - .96, .67, 4.23, .42, .71, .32, .29 * side);
        }
        if (eaves) awning(red, 5);
        break;
      case 'hive':
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          s.block(gold, x + .97 * Math.sin(a), 2.97 + .97 * Math.cos(a), 4.21, 1.29, .21, .32, -a);
        }
        if (eaves) for (const i of [-1, 0, 1]) s.ball('#ff9511', x + .89 * i, 4.31, 4.12, .44, .54, .36);
        break;
      case 'hoian':
        post(red, 3.4, .37);
        sill(dark, 2.78);
        for (let i = -2; i <= 2; i++) s.block(red, x + i * .36, 2.97, 4.25, .084, 1.98, .15);
        if (eaves) s.block(teal, x, 4, 4.21, 4.32, .2, .78);
        break;
      case 'express':
        sill(ink, 3.19);
        s.block(red, x, 1.21, 4.22, 3.4, .63, .26);
        s.block(gold, x, 1.23, 4.38, 2.98, .14, .19);
        if (eaves) s.block(ink, x, 4.14, 4.32, 4.8, .42, .73);
        break;
      case 'stars':
        post(ink, 3.76, .6);
        s.ring(gold, x, 2.89, 4.18, 1.14, .17, false);
        s.ring(ink, x, 2.89, 4.15, .95, .11, false);
        if (eaves) s.ball(gold, x, 4.25, 4.18, .33);
        break;
      case 'clock':
        post(brass, 3.61, .74);
        arch(teal, 4.11);
        for (const y of [.51, 1.41, 2.31, 3.21]) s.block(gold, side * 3.61, y, 4.22, .92, .18, .38);
        if (eaves) s.block(ink, x, 4.38, 4.18, 4.05, .28, .48);
        break;
      case 'oak':
        s.rod(wood, [side * 4.3, .01, 4.02], [side * 3.34, 4.01, 4.17], .81, .28);
        s.rod(wood, [side * 4, 1.02, 4.13], [side * 2.14, 1.98, 4.09], .35, .16);
        sill(wood, 2.98);
        if (eaves) for (let i = 0; i < 4; i++) {
          s.ball(i % 2 ? leaf : '#7a9d25', x + i * .86 - 1, 4.01, 4.21, .69, .47, .64);
        }
        break;
      case 'boat':
        s.ring(teal, x, 2.88, 4.21, 1.08, .29, false);
        s.ring(gold, x, 2.88, 4.47, .96, .09, false);
        if (eaves) s.rod(wood, [0, 4.24, 4.41], [side * 5.5, 4.24, 4.41], .14);
        break;
      case 'tea':
        arch('#1a9893', 3.96);
        s.ball('#1a9893', x, 1.21, 4.24, 1.01, .56, .42);
        s.ring(gold, x + side * 1.01, 1.23, 4.27, .34, .1, false);
        if (eaves) awning(mint, 7);
        break;
      case 'cake':
        sill(pink);
        for (let i = 0; i < 4; i++) {
          const dx = x + i * .65 - .99;
          s.ball(cream, dx, 1.4, 4.26, .38);
          s.ball(red, dx, 1.65, 4.44, .21);
        }
        if (eaves) awning(pink, 5);
        break;
      case 'keep':
        post('#b46955', 3.64, .91);
        arch(cream, 4.17);
        s.panel(red, 4.29, .12, [[x - .53, 1.79], [x + .53, 1.79], [x + .53, .76], [x, .3], [x - .53, .76]]);
        s.ball(gold, x, 1.13, 4.46, .25);
        if (eaves) for (let i = 0; i < 3; i++) s.block(cream, x + i - 1, 4.14, 4.19, .58, .63, .45);
        break;
      case 'balloon':
        for (let i = 0; i < 4; i++) s.block(i % 2 ? wood : brass, x, .34 + i * .42, 4.11, 3.5, .36, .23);
        for (const dx of [-1, 0, 1]) s.block(gold, x + dx, .93, 4.25, .13, 1.83, .12);
        if (eaves) awning(teal, 5);
        break;
      case 'music':
        s.block(dark, x, 1.03, 4.1, 2.99, 1.81, .28);
        s.ring(brass, x, 1.05, 4.31, .63, .16, false);
        s.ball(ink, x, 1.05, 4.36, .51, .51, .14);
        s.ball(gold, x, 1.05, 4.5, .21);
        if (eaves) s.block(gold, x, 4.04, 4.12, 3.88, .17, .69);
        break;
      case 'globe':
        post(blue, 3.56, .7);
        sill(sky, 2.64);
        for (let i = 0; i < 5; i++) {
          const h = .66 + .37 * Math.cos(i * 1.55);
          s.drum(sky, x + (i - 2) * .48, 1.81 - h / 2, 4.27, .01, h, .24, 6);
        }
        if (eaves) s.ball(cream, x, 4.31, 4.23, 2.08, .32, .36);
        break;
      case 'mesa':
        post('#ce6b39', 3.53, .74);
        sill(teal, 2.22);
        for (const dx of [-1, 1]) s.block(teal, x + dx, 2.91, 4.09, .27, 2.26, .32);
        if (eaves) for (const dx of [-1, 0, 1]) s.rod(wood, [x + dx, 4.22, 3.95], [x + dx, 4.22, 4.8], .22);
        break;
      case 'bloom':
        arch(teal, 4.24);
        sill(cream);
        for (let i = 0; i < 5; i++) {
          const dx = x + i * .54 - 1.16;
          s.ball(leaf, dx, 1.36, 4.32, .42, .36, .36);
          s.ball(i % 2 ? pink : gold, dx, 1.58, 4.56, .22);
        }
        if (eaves) s.block(teal, x, 4.51, 4.27, 4.86, .23, .8);
        break;
      case 'dragon':
        post(dark, 3.92, .46);
        for (const sign of [-1, 1]) s.block(wood, x, 1.14, 4.06, 2.48, .38, .39, sign * .54);
        s.block(red, x, 2.83, 4.23, .19, 2.27, .22);
        if (eaves) s.block(wood, x, 4.13, 4.34, 4.21, .5, .79);
        break;
      case 'moon':
        post(plum, 3.81, .52);
        arch(gold, 4.36);
        sill(ink);
        s.block(blue, x, 1.11, 4.1, 1.13, 1.13, .19, .785);
        s.block(gold, x, 1.11, 4.22, .58, .58, .23, .785);
        if (eaves) s.ball(gold, x, 4.43, 4.23, .21, .43, .25);
        break;
    }
  }
}
