import { makeTarget } from './target.js';
import type { BlueprintTarget, BrickKind, RotationDeg, StageNumber } from './types.js';

type Part = [kind: BrickKind, x: number, y: number, z: number, rotation?: RotationDeg, color?: string];
type Page = { title: string; targets: BlueprintTarget[] };

function buildBook() {
  const pages: Page[] = [];
  function pair(stage: StageNumber, title: string, a: Part, b: Part) {
    const targets = [a, b].map(([kind, x, y, z, rotation, color], index) => {
      const kit = index === 0 ? 'A' : 'B';
      // A save names a part by its position, independent of page order.
      return makeTarget(`piece_${x}_${y}_${z}`, stage, kit, kind, { x, y, z }, rotation, {
        layer: stage === 2 ? 'walls' : stage === 3 ? 'roof' : undefined,
        defaultColorVariant: color,
      });
    });
    pages.push({ title, targets });
  }

  // Lay the parquet in mirrored pairs, alternating grain every two studs.
  for (let z = 4; z < 12; z += 2) {
    for (const x of [4, 6]) {
      const across = (x + z) % 4 === 0;
      for (const offset of [0, 1]) {
        const row = across ? z + offset : z;
        const col = across ? x : x + offset;
        const rotation = across ? 0 : 90;
        const color = across ? 'classic_gingerbread' : 'golden_caramel';
        pair(1, ['The first floor', 'Under the hearth', 'The sitting room', 'The threshold'][(z - 4) / 2]!,
          ['butter_brick', col, 0, row, rotation, color],
          ['butter_brick', (across ? 14 : 15) - col, 0, row, rotation, color]);
      }
    }
  }
  pair(1, 'By the fire', ['festive_rug', 7, 1, 7], ['hearth_fireplace', 7, 1, 5]);
  pair(1, 'A quiet corner', ['mini_christmas_tree', 5, 1, 5], ['cozy_armchair', 5, 1, 8, 90]);
  pair(1, 'Cocoa for two', ['interior_candlestick', 10, 1, 5], ['cocoa_table', 10, 1, 7]);

  for (const y of [1, 2, 3]) {
    const corner = y === 2 ? 'candy_square' : 'icing_square';
    pair(2, 'Peppermint posts', [corner, 4, y, 4], [corner, 11, y, 4]);
    pair(2, 'The back wall', ['butter_brick', 5, y, 4], ['butter_brick', 9, y, 4]);
    const door = y === 2 ? 'door_latch' : 'door_panel';
    const back: Part = ['butter_brick', 7, y, 4, 0, 'frosted_cocoa'];
    const front: Part = [door, 7, y, 11];
    pair(2, 'The front door', y === 2 ? back : front, y === 2 ? front : back);
    for (const z of [5, 7, 9]) {
      const glass = z === 7 && y > 1;
      const kind = glass ? 'sugar_pane' : 'butter_brick';
      pair(2, glass ? 'Sugar glass' : 'The side walls', [kind, 4, y, z, 270], [kind, 11, y, z, 90]);
    }
    pair(2, 'Peppermint posts', [corner, 4, y, 11], [corner, 11, y, 11]);
    const pane = y === 1 ? 'butter_brick' : 'sugar_pane';
    pair(2, y === 1 ? 'Window seats' : 'Front windows', [pane, 5, y, 11], [pane, 9, y, 11]);
    if (y === 1) pair(2, 'Frost the ledges', ['candy_window_sill', 5, 1, 12], ['candy_window_sill', 9, 1, 12]);
  }
  pair(2, 'A little greenery', ['door_wreath', 7, 3, 12], ['door_wreath', 7, 3, 3, 180]);

  // Each half-rafter rests on the front or back wall before the roof is closed.
  for (let x = 5; x <= 10; x++) {
    pair(3, 'The rafters', ['roof_beam', x, 4, 4, 90, 'frosted_cocoa'],
      ['roof_beam', x, 4, 8, 90, 'frosted_cocoa']);
  }
  for (let z = 4; z < 12; z++) {
    pair(3, 'Snowy eaves', ['icing_brick', 3, 4, z], ['icing_brick', 11, 4, z]);
  }
  for (let z = 4; z < 12; z++) {
    const end = z === 4 || z === 11;
    pair(3, 'Gingerbread gables', ['butter_brick', 6, 5, z], ['butter_brick', 8, 5, z]);
    const trim = end ? 'icing_brick' : 'butter_brick';
    pair(3, 'The first slopes', [trim, 4, 5, z], [trim, 10, 5, z]);
  }
  for (let z = 4; z < 12; z++) {
    const trim = z === 4 || z === 11 ? 'icing_square' : 'biscuit_square';
    pair(3, 'The upper slopes', [trim, 5, 6, z], [trim, 10, 6, z]);
    if (z === 11) {
      pair(3, 'Two halves', ['heart_left', 6, 6, z], ['heart_right', 8, 6, z]);
    } else {
      pair(3, 'Under the ridge', ['butter_brick', 6, 6, z], ['butter_brick', 8, 6, z]);
    }
  }
  for (let z = 4; z < 12; z++) {
    const ridge = z === 4 || z === 11 ? 'icing_brick' : 'butter_brick';
    pair(3, 'The roof peak', [ridge, 6, 7, z], [ridge, 8, 7, z]);
  }
  for (let z = 4; z < 12; z += 2) {
    pair(3, 'Pipe the icing', ['icing_brick', 7, 8, z, 90], ['icing_brick', 8, 8, z, 90]);
  }
  for (const y of [7, 8, 9]) {
    const flue = y === 9 ? 'icing_square' : 'candy_square';
    pair(3, 'The chimney', [flue, 10, y, 5], [flue, 10, y, 6]);
  }
  pair(3, 'Gumdrops', ['rooftop_gumdrop', 3, 5, 10, 0, 'berry_glaze'],
    ['rooftop_gumdrop', 12, 5, 10, 0, 'mint_frost']);

  pair(4, 'The garden', ['gumdrop_garden_border', 3, 0, 14], ['gumdrop_garden_border', 10, 0, 14]);
  pair(4, 'Candy canes', ['peppermint_candy_cane', 6, 0, 13], ['peppermint_candy_cane', 9, 0, 13, 180]);
  pair(4, 'A snowy grove', ['snowy_pine_tree', 1, 0, 5], ['snowy_pine_tree', 13, 0, 5]);
  pair(4, 'A snowy friend', ['pixel_snowman', 1, 0, 11], ['yard_lantern', 13, 0, 9]);
  pair(4, 'The mailbox', ['snow_bench', 4, 0, 2, 180], ['candy_mailbox', 13, 0, 12]);
  for (const x of [5, 9, 7]) {
    pair(4, x === 7 ? 'Lights on' : 'String the lights', ['light_strip', x, 4, 12], ['light_strip', x, 4, 3, 180]);
  }
  return pages;
}

export const BUILD_STEPS = buildBook();
