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
  plan('chalet', 'Honeycomb Chalet', 'Swiss chalet',
    'Lay a broad ridge above deep snowy eaves.', 1, 0, 0, '12333321*8'),
  plan('turf', 'Pistachio Hollow', 'Icelandic turf house',
    'Tuck two mossy ridges under the snow.', 0, 1, 1, '13322331*8'),
  plan('saltbox', 'Maple Saltbox', 'New England saltbox',
    'Build a long slope on one side of the ridge.', 2, 0, 4, '12343332*2 12333222*4 12343332*2'),
  plan('trulli', 'Sugarcone Court', 'Trulli of Puglia',
    'Crown the little stone cones with sugar caps.', 2, 0, 1, '22222222 23322332 34433443 23322332 22222222 23322332 34433443 23333332'),
  plan('hoian', 'Lantern Row', 'Hoi An shophouse',
    'Set two tiled roofs behind a honey facade.', 2, 2, 0, '22222222 33333333 44444444 33333333 22222222 33333333 44444444 22222222'),
  plan('bryggen', 'Lingonberry Wharf', 'Bergen waterfront',
    'Raise twin gables over a berry red wharf house.', 0, 2, 0, '23322332*5 22222222 23322332 24433442'),
  plan('canal', 'Cinnamon Steps', 'Dutch canal house',
    'Stack the front like a staircase beside the canal.', 1, 0, 1, '12233221*5 12344321 23344332 23455432'),
  plan('bell', 'Bluebell House', 'Amsterdam bell gable',
    'Shape a narrow neck and round the crown like a bell.', 3, 0, 2, '12233221*5 12344321 22355322 23466432'),
  plan('craftsman', 'Hazelnut Lodge', 'Craftsman bungalow',
    'Fit a small front gable into the broad roof.', 0, 1, 4, '22222222 33333333*4 12333321 12344321*2'),
  plan('mission', 'Orange Blossom', 'Mission Revival',
    'Curve the parapet above the front windows.', 2, 3, 3, '22222222 33333333*3 22222222*2 23344332 33455433'),
  plan('villa', 'Apricot Terrace', 'Spanish Colonial Revival',
    'Step down from a tile ridge to a sunny terrace.', 2, 2, 1, '33333333 44444444 33333333 22222222*2 22222332 22223443 22223332'),
  plan('mesa', 'Sunset Mesa', 'Pueblo Revival',
    'Set back the upper rooms to leave a terrace.', 2, 3, 4, '44443333*2 33333333*2 33332222*2 22222222*2'),
  plan('tudor', 'Mulberry Hall', 'Tudor Revival',
    'Frame an off-center gable in dark cocoa.', 1, 0, 2, '12233221*4 12233222 12333332 23443332 24554332'),
  plan('italianate', 'Lemon Bell Villa', 'Italianate villa',
    'Build a square lookout above a low roof.', 2, 1, 1, '22222222 23333332*3 22222222 22222555 22222555 22222555'),
  plan('mansard', 'Macaron Maison', 'Second Empire',
    'Set dormers beneath a flat-topped roof.', 3, 2, 2, '22222222 23333332 23444432*4 23333332 22333322'),
  plan('gothic', 'Blackberry Spire', 'Gothic Revival',
    'Draw a pointed peak above the heart window.', 1, 2, 4, '12233221*4 12344321*2 12355321 12466421'),
  plan('deco', 'Starlight House', 'Art Deco',
    'Line up gold bands under the stepped crown.', 3, 3, 1, '22222222 22333322*3 22344322*2 23455432 23466432'),
  plan('hanok', 'Moon Gate', 'Korean hanok',
    'Turn up the corners of a moonlit roof.', 1, 0, 0, '32222223 23333332 33333333 44444444 33333333 23333332 22222222 32222223'),
  plan('gassho', 'Snowfold Farm', 'Gassho farmhouse',
    'Bring two steep sides together above the hearth.', 0, 3, 4, '12355321 12244221*6 12355321'),
  plan('queen', 'Wild Cherry House', 'Queen Anne',
    'Finish the corner turret beside a smaller gable.', 3, 0, 0, '12233221*3 22333222 23332222 44432222 56632332 44423443'),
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

function design(p: HousePlan) {
  const top = crown(p.rows);
  let index = 0;
  return CANONICAL_BLUEPRINT.map(t => {
    const { x, y, z } = t.grid;
    const kind = t.brickKind;
    if (t.stage === 3 && y >= 5 && kind !== 'rooftop_gumdrop') {
      if (y === 5 || y === 6) {
        const end = x === 4 || x === 10 || x === 5;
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
  let title = step.title;
  if (piece?.layer === 'roof' && piece.grid.y >= 5 && piece.brickKind !== 'rooftop_gumdrop'
      && !piece.brickKind.startsWith('heart_')) {
    title = piece.grid.y >= 7 ? p.style : piece.grid.y === 5 ? 'The attic' : 'Roof trim';
  }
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
