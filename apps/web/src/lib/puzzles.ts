import type { BlueprintTarget, BrickKind } from '@gingerbread/domain';
import { districtFor, districts } from './album';
import { planBook, type HousePlan } from './housePlans';

export const clueSignal = 'Try this piece';

const riddles: Partial<Record<BrickKind, string>> = {
  festive_rug: 'Warm our toes.',
  hearth_fireplace: 'Hang stockings here.',
  mini_christmas_tree: 'Where do gifts go?',
  cozy_armchair: 'A seat for one.',
  interior_candlestick: 'A flame on a wick.',
  cocoa_table: 'Set two mugs here.',
  door_panel: 'Knock before you enter.',
  butter_brick: 'Two studs of biscuit.',
  door_latch: 'Turn me to get in.',
  sugar_pane: 'Let daylight in.',
  door_wreath: 'Hang a ring of leaves.',
  rooftop_gumdrop: 'A sweet for the roof.',
  peppermint_candy_cane: 'A striped hook.',
  snowy_pine_tree: 'A tree for the yard.',
  pixel_snowman: 'A friend made of snow.',
  yard_lantern: 'A light by the path.',
  snow_bench: 'A seat for two.',
  candy_mailbox: 'Where do letters go?',
};

export function puzzleSize(plan: HousePlan, page: number) {
  const district = districtFor(plan);
  const size = district.choices;
  if (size === 1) return 0;
  if ([17, 45, 111].includes(page)) return size;
  if (size >= 3 && [19, 36, 107].includes(page)) return size;
  if (size === 4 && [18, 109, 112].includes(page)) return size;
  if (district === districts.at(-1) && [22, 31, 110].includes(page)) return size;
  return 0;
}

export function piecePuzzle(plan: HousePlan, page: number, piece: BlueprintTarget) {
  const size = puzzleSize(plan, page);
  const clue = riddles[piece.brickKind];
  if (!size || !clue) return null;
  const pool = new Map<BrickKind, BlueprintTarget>();
  for (const t of planBook(plan)) {
    if (riddles[t.brickKind] && t.brickKind !== piece.brickKind) pool.set(t.brickKind, t);
  }
  // The same seat sees the same choices after a reconnect or a partner's placement.
  const options = [...pool.values()];
  let seed = page * 73 + districts.indexOf(districtFor(plan)) * 29 + (piece.kit === 'A' ? 17 : 51);
  for (let i = options.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [options[i], options[j]] = [options[j]!, options[i]!];
  }
  const choices = options.slice(0, size - 1);
  choices.splice((seed >>> 8) % size, 0, piece);
  return { choices, clue, picture: size === 2 };
}
