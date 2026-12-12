import {
  BLUEPRINT_BY_TARGET_ID, BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, getBuildStep, type StageNumber,
  type BlueprintTarget, type BrickKind, type PlacedBrick,
} from '@gingerbread/domain';

const biscuit = ['classic_gingerbread', 'frosted_cocoa', 'golden_caramel', 'sugarplum_spice'];
const icing = ['snow_white', 'mint_frost', 'berry_glaze', 'starlight_gold'];
const candy = ['peppermint_red', 'mint_frost', 'berry_glaze', 'golden_caramel', 'frosted_cocoa'];

// Each digit counts courses above the eaves at one stud, read from the back toward the door.
function plan(id: string, name: string, style: string, detail: string,
  dough: number, sugar: number, door: number, profile: string) {
  const rows = profile.split(' ').flatMap(run => {
    const [heights, repeat] = run.split('*');
    return Array<string>(Number(repeat ?? 1)).fill(heights!);
  });
  return { id, name, style, detail, wall: biscuit[dough]!, trim: icing[sugar]!, door: candy[door]!, rows };
}

export const cottage = plan('cottage', 'Hearth Cottage', 'Gingerbread cottage',
  'Meet at the heart window and light the first house together.', 0, 0, 0, '');

export const housePlans = [
  cottage,
  plan('beacon', "Peppermint Point", "Keeper's lighthouse",
    'Turn the striped tower into a beacon for lost ships.', 0, 0, 0, '12333321*8'),
  plan('mill', "Honeywheel Mill", "Dutch windmill",
    'Catch the wind in four canvas sails.', 1, 1, 1, '13322331*8'),
  plan('mushroom', "Toadstool Hollow", "Mushroom cottage",
    'Grow a spotted cap wide enough to shelter the porch.', 2, 0, 0, '12343332*2 12333222*4 12343332*2'),
  plan('hive', "Bumble Lodge", "Beehive house",
    'Stack honey rings and wake a little striped visitor.', 0, 3, 4, '22222222 23322332 34433443 23322332 22222222 23322332 34433443 23333332'),
  plan('hoian', "Lantern Row", "Hoi An shophouse",
    'Hang silk lanterns beneath two sweeping tile roofs.', 2, 3, 0, '22222222 33333333 44444444 33333333 22222222 33333333 44444444 22222222'),
  plan('express', "Midnight Express", "Steam engine house",
    'Fit the giant wheels and the funnel for the night train.', 1, 0, 0, '23322332*5 22222222 23322332 24433442'),
  plan('stars', "Starcatcher", "Hilltop observatory",
    'Set a brass telescope under the midnight dome.', 1, 1, 4, '12233221*5 12344321 23344332 23455432'),
  plan('clock', "Five to Midnight", "Clock tower",
    'Fit a pair of golden hands to the village clock.', 0, 3, 4, '12233221*5 12344321 22355322 23466432'),
  plan('oak', "Chestnut Hideout", "Treehouse",
    'Wrap the living room in branches and hang a swing.', 1, 1, 4, '22222222 33333333*4 12333321 12344321*2'),
  plan('boat', "Marzipan Bay", "Sailing houseboat",
    'Raise the striped sail over a curved wooden hull.', 0, 0, 1, '22222222 33333333*3 22222222*2 23344332 33455433'),
  plan('tea', "Tea for Two", "Porcelain teapot",
    'Fit a curling handle opposite the spout.', 3, 2, 2, '33333333 44444444 33333333 22222222*2 22222332 22223443 22223332'),
  plan('cake', "Birthday House", "Layer cake bakery",
    'Light the candles on a tower of frosted sponge.', 3, 0, 2, '44443333*2 33333333*2 33332222*2 22222222*2'),
  plan('keep', "Cherry Crown", "Fairytale castle",
    'Pair up the turrets and fly the flags.', 1, 0, 0, '12233221*4 12233222 12333332 23443332 24554332'),
  plan('balloon', "Updraft Cabin", "Balloon house",
    'Tie a striped balloon above a woven basket.', 2, 0, 4, '22222222 23333332*3 22222222 22222555 22222555 22222555'),
  plan('music', "The Listening Room", "Gramophone house",
    'Unfold a brass horn over a piano keyboard.', 3, 0, 4, '22222222 23333332 23444432*4 23333332 22333322'),
  plan('globe', "Snowfall House", "Snow globe",
    'Seal a tiny winter forest beneath the glass.', 1, 1, 1, '12233221*4 12344321*2 12355321 12466421'),
  plan('mesa', "Prickly Pear", "Pueblo Revival",
    'Raise sunlit terraces between the cacti.', 2, 3, 4, '22222222 22333322*3 22344322*2 23455432 23466432'),
  plan('bloom', "Sunflower House", "Victorian glasshouse",
    'Grow a sunflower through the arched glass roof.', 1, 1, 1, '32222223 23333332 33333333 44444444 33333333 23333332 22222222 32222223'),
  plan('dragon', "Dragon's Roost", "Nordic stave lodge",
    'Join carved dragons at the ends of the timber ridge.', 1, 0, 4, '12355321 12244221*6 12355321'),
  plan('moon', "Moonrise Palace", "Celestial palace",
    'Lift a golden crescent above the midnight domes.', 3, 3, 2, '12233221*3 22333222 23332222 44432222 56632332 44423443'),
];
export type HousePlan = typeof cottage;

type Span = { x: number; y: number; z: number; width: number };

function split(course: Span[]) {
  // Split a long beam before a short brick, keeping the two builders on the same course.
  const beam = course.findIndex(s => s.width === 4);
  const index = beam < 0 ? course.findIndex(s => s.width === 2) : beam;
  if (index < 0) throw new Error('The roof has no more studs to divide.');
  const span = course[index]!;
  const width = span.width / 2;
  course.splice(index, 1, { ...span, width }, { ...span, x: span.x + width, width });
}

function crown(rows: string[]) {
  const courses: Span[][] = [];
  for (let y = 7; y <= 10; y++) {
    const course: Span[] = [];
    rows.forEach((row, z) => {
      for (let x = 0; x < 8;) {
        let run = 0;
        while (Number(row[x + run]) >= y - 4) run++;
        if (!run) { x++; continue; }
        const width = run >= 4 ? 4 : run >= 2 ? 2 : 1;
        course.push({ x: x + 4, z: z + 4, y, width });
        x += width;
      }
    });
    if (course.length % 2) split(course);
    courses.push(course);
  }
  // The room has fifteen paired pages between the heart and the gumdrops.
  let remaining = 30 - courses.reduce((n, row) => n + row.length, 0);
  for (const row of courses) {
    const studs = row.reduce((n, s) => n + s.width, 0);
    while (remaining > 0 && studs - row.length >= 2) {
      split(row);
      split(row);
      remaining -= 2;
    }
  }
  if (remaining) throw new Error('Roof does not fit the book.');
  return courses.flat();
}

function piece(t: BlueprintTarget, kind: BrickKind, color: string, span?: Span): BlueprintTarget {
  const definition = BRICK_CATALOG_BY_KIND[kind];
  return {
    ...t, brickKind: kind, category: definition.category, rotationSymmetry: definition.rotationSymmetry,
    defaultColorVariant: color, requiredRotation: span ? 0 : t.requiredRotation,
    grid: span ? { x: span.x, y: span.y, z: span.z } : t.grid,
  };
}

// A letter lays two parallel planks in a two by two square. Uppercase runs toward the door.
// Read the left half from back to front. The other builder mirrors it on the right.
const parquet: Record<string, [string, string]> = {
  beacon: ['Beacon stripes', 'ccGGccGG'],
  mill: ['Spinning grain', 'CgGcCgGc'],
  mushroom: ['Toadstool spots', 'GttGGttG'],
  hive: ['Honey rings', 'ggGtGtgg'],
  hoian: ['Lantern tiles', 'tCCgtCCg'],
  express: ['Railway sleepers', 'CcCcCcCc'],
  stars: ['The night sky', 'cSSgcGSs'],
  clock: ['The clock face', 'gCCtcTgg'],
  oak: ['Tree rings', 'ccCtCgtt'],
  boat: ['Deck planks', 'TCtcTCtc'],
  tea: ['Tea leaves', 'SgGsGsSg'],
  cake: ['Sponge layers', 'ssggssgg'],
  keep: ['The courtyard', 'ctTgTgct'],
  balloon: ['Basket weave', 'TggTTggT'],
  music: ['Piano keys', 'CgGgCgGg'],
  globe: ['Ice crystals', 'csSGsGcs'],
  mesa: ['Sandstone tiles', 'gtTGgtTG'],
  bloom: ['Garden beds', 'TcggTcgg'],
  dragon: ['Dragon scales', 'cTtCcTtC'],
  moon: ['Moonlight', 'sSCgCgss'],
};

function floorPiece(plan: HousePlan, t: BlueprintTarget, i: number) {
  const square = Math.floor(i / 4);
  const grain = parquet[plan.id]![1][square]!;
  const lengthwise = grain === grain.toUpperCase();
  const color = biscuit['tcgs'.indexOf(grain.toLowerCase())]!;
  const offset = Math.floor(i / 2) % 2;
  const left = 4 + (square % 2) * 2 + (lengthwise ? offset : 0);
  const x = t.kit === 'A' ? left : (lengthwise ? 15 : 14) - left;
  const z = 4 + Math.floor(square / 2) * 2 + (lengthwise ? 0 : offset);
  return { ...t, defaultColorVariant: color, requiredRotation: lengthwise ? 90 : 0,
    grid: { x, y: 0, z } } satisfies BlueprintTarget;
}

function design(p: HousePlan) {
  const top = crown(p.rows);
  let index = 0;
  return CANONICAL_BLUEPRINT.map((t, i) => {
    const { x, y, z } = t.grid;
    const kind = t.brickKind;
    if (t.stage === 1 && y === 0) return floorPiece(p, t, i);
    if (t.stage === 3 && y >= 5 && kind !== 'rooftop_gumdrop') {
      if (y === 5 || y === 6) {
        const end = x === 4 || x === 10 || x === 5;
        if (kind.startsWith('heart_')) return t;
        if (!end) return piece(t, kind, p.wall);
        const left = x < 7;
        const row = p.rows[z - 4]!;
        const narrow = y === 6 && row[left ? 0 : 7] === '1';
        const span = { x: left ? (narrow ? 5 : 4) : 10, y, z, width: narrow ? 1 : 2 };
        if (z === 11 && y === 5) return piece(t, 'sugar_pane', 'cozy_amber', span);
        return piece(t, narrow ? 'icing_square' : 'icing_brick', p.trim, span);
      }
      const span = top[index++]!;
      if (span.width === 4) return piece(t, 'roof_beam', p.wall, span);
      const exposed = Number(p.rows[span.z - 4]![span.x - 4]) === span.y - 4;
      if (exposed) return piece(t, span.width === 2 ? 'icing_brick' : 'icing_square', p.trim, span);
      return piece(t, span.width === 2 ? 'butter_brick' : 'biscuit_square', p.wall, span);
    }
    if (kind === 'snowy_pine_tree') return piece(t, kind,
      p.wall === 'sugarplum_spice' ? 'sugarplum_pine' : p.trim === 'snow_white' ? 'frosted_spruce' : 'holly_green');
    if (kind === 'peppermint_candy_cane' || kind === 'candy_mailbox' || kind === 'pixel_snowman'
        || kind === 'rooftop_gumdrop') return piece(t, kind, p.door);
    if (kind === 'door_latch' || kind === 'door_panel' || kind === 'candy_square') return piece(t, kind, p.door);
    if (kind === 'icing_square' || kind === 'icing_brick') return piece(t, kind, p.trim);
    if (kind === 'butter_brick' && y > 0) return piece(t, kind, p.wall);
    if (kind === 'light_strip') return piece(t, kind, p.trim === 'mint_frost' ? 'mint_berry_twinkle' : 'warm_starlight');
    return t;
  });
}

const books = new Map<HousePlan, readonly BlueprintTarget[]>([[cottage, CANONICAL_BLUEPRINT]]);
export function planBook(p: HousePlan) {
  if (!books.has(p)) books.set(p, design(p));
  return books.get(p)!;
}

const slots = new Map(CANONICAL_BLUEPRINT.map((t, i) => [t.targetId, i]));

function planTarget(p: HousePlan, target: BlueprintTarget) {
  const i = slots.get(target.targetId);
  return i === undefined ? target : planBook(p)[i]!;
}

// An empty room travels by invitation. Each saved brick then identifies the plan,
// including in an old tab, a replay and the public village, without a private link.
export function planStamp(p: HousePlan) {
  return p === cottage ? '' : 'house-' + p.id + '-';
}

export function planForRoom(bricks: readonly PlacedBrick[], invited?: string | null) {
  const first = bricks.find(b => b.targetId);
  const id = first ? /^house-([a-z]+)-/.exec(first.brickId)?.[1] : invited;
  return housePlans.find(p => p.id === id) ?? cottage;
}

export function planStep(p: HousePlan, bricks: readonly PlacedBrick[], stage: StageNumber) {
  const step = getBuildStep(bricks, stage);
  if (!step || p === cottage) return step;
  const A = step.A && planTarget(p, step.A);
  const B = step.B && planTarget(p, step.B);
  const piece = A ?? B;
  let title = step.number <= 16 ? parquet[p.id]![0] : step.title;
  if (step.number === 45) title = 'The house front';
  if (step.number === 59) title = 'Over the door';
  if (piece?.layer === 'roof' && piece.grid.y >= 5 && piece.brickKind !== 'rooftop_gumdrop'
      && !piece.brickKind.startsWith('heart_')) {
    title = piece.grid.y >= 7 ? p.style : piece.grid.y === 5 ? 'The attic' : 'Roof trim';
  }
  if (piece?.brickKind === 'rooftop_gumdrop') title = 'Two magic drops';
  return { ...step, A, B, title };
}

// One stored slot per hand per page keeps existing rooms and the shared clock compatible.
// The published snapshot and both players interpret that slot with the same book.
export function roomPlacement(p: HousePlan, piece: BlueprintTarget, id: string) {
  const target = BLUEPRINT_BY_TARGET_ID[piece.targetId] ?? piece;
  return {
    brickId: planStamp(p) + id, targetId: target.targetId,
    brickKind: target.brickKind, grid: target.grid, rotation: target.requiredRotation,
    colorVariant: target.defaultColorVariant, layer: target.layer,
  };
}

// Rotate the palette so the original default means the new plan's default in either direction.
function convertColor(color: string, from: BlueprintTarget, to: BlueprintTarget) {
  const source = BRICK_CATALOG_BY_KIND[from.brickKind].colorVariants;
  const dest = BRICK_CATALOG_BY_KIND[to.brickKind].colorVariants;
  const offset = source.findIndex(c => c.key === color) - source.findIndex(c => c.key === from.defaultColorVariant);
  const index = dest.findIndex(c => c.key === to.defaultColorVariant);
  const size = Math.min(source.length, dest.length);
  return dest[(index + offset + size) % size]!.key;
}

export function roomColor(p: HousePlan, id: string | null, color: string) {
  const i = id ? slots.get(id) : undefined;
  if (i === undefined || p === cottage) return color;
  return convertColor(color, planBook(p)[i]!, CANONICAL_BLUEPRINT[i]!);
}

export function displayBricks(p: HousePlan, bricks: readonly PlacedBrick[]): readonly PlacedBrick[] {
  if (p === cottage) return bricks;
  const book = planBook(p);
  return bricks.map(b => {
    const i = b.targetId ? slots.get(b.targetId) : undefined;
    if (i === undefined) return b;
    const t = book[i]!;
    return { ...b, brickKind: t.brickKind, grid: t.grid, rotation: t.requiredRotation,
      colorVariant: convertColor(b.colorVariant, CANONICAL_BLUEPRINT[i]!, t) };
  });
}

// Pages 45, 59 and 107 close the walls, the eaves and the roof respectively.
const sharedPages = [45, 59, 107].map(page =>
  CANONICAL_BLUEPRINT.slice(page * 2 - 2, page * 2).map(t => t.targetId));

export function landmarkStage(bricks: readonly Pick<PlacedBrick, 'brickId' | 'targetId'>[],
  moving: Readonly<Record<string, unknown>> = {}) {
  const seated = new Set(bricks.filter(b => !moving[b.brickId]).map(b => b.targetId));
  const next = sharedPages.findIndex(page => !page.every(target => seated.has(target)));
  return next === -1 ? sharedPages.length : next;
}
